const Database = require("better-sqlite3");
const path = require("path");

const dbPath = path.join(__dirname, "data", "partsync.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS factories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS purchase_requirements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    factory_id INTEGER NOT NULL,
    part_name TEXT NOT NULL,
    part_model TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit TEXT DEFAULT '台',
    delivery_date TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (factory_id) REFERENCES factories(id)
  );

  CREATE TABLE IF NOT EXISTS quotations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requirement_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total_price REAL NOT NULL,
    delivery_cycle TEXT,
    production_schedule TEXT,
    status TEXT DEFAULT 'pending',
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (requirement_id) REFERENCES purchase_requirements(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  );

  CREATE TABLE IF NOT EXISTS shipments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quotation_id INTEGER NOT NULL,
    requirement_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    batch_no TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    shipped_date TEXT,
    expected_arrival_date TEXT,
    actual_arrival_date TEXT,
    status TEXT DEFAULT 'shipped',
    tracking_no TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (quotation_id) REFERENCES quotations(id),
    FOREIGN KEY (requirement_id) REFERENCES purchase_requirements(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  );

  CREATE TABLE IF NOT EXISTS quality_inspections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shipment_id INTEGER NOT NULL,
    requirement_id INTEGER NOT NULL,
    inspector TEXT,
    inspect_date TEXT,
    qualified_quantity INTEGER DEFAULT 0,
    unqualified_quantity INTEGER DEFAULT 0,
    result TEXT DEFAULT 'pending',
    defect_details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (shipment_id) REFERENCES shipments(id),
    FOREIGN KEY (requirement_id) REFERENCES purchase_requirements(id)
  );

  CREATE TABLE IF NOT EXISTS supplier_evaluations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requirement_id INTEGER NOT NULL,
    quotation_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    factory_id INTEGER NOT NULL,
    delivery_score INTEGER DEFAULT 0,
    quality_score INTEGER DEFAULT 0,
    response_score INTEGER DEFAULT 0,
    overall_score REAL DEFAULT 0,
    comment TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (requirement_id) REFERENCES purchase_requirements(id),
    FOREIGN KEY (quotation_id) REFERENCES quotations(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (factory_id) REFERENCES factories(id),
    UNIQUE(requirement_id, supplier_id)
  );

  CREATE INDEX IF NOT EXISTS idx_eval_supplier ON supplier_evaluations(supplier_id);
  CREATE INDEX IF NOT EXISTS idx_eval_req ON supplier_evaluations(requirement_id);

  CREATE INDEX IF NOT EXISTS idx_req_status ON purchase_requirements(status);
  CREATE INDEX IF NOT EXISTS idx_quo_req ON quotations(requirement_id);
  CREATE INDEX IF NOT EXISTS idx_ship_req ON shipments(requirement_id);
  CREATE INDEX IF NOT EXISTS idx_qi_ship ON quality_inspections(shipment_id);

  CREATE TABLE IF NOT EXISTS settlements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requirement_id INTEGER NOT NULL,
    quotation_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    factory_id INTEGER NOT NULL,
    settlement_no TEXT NOT NULL UNIQUE,
    qualified_quantity INTEGER DEFAULT 0,
    unit_price REAL DEFAULT 0,
    total_amount REAL DEFAULT 0,
    status TEXT DEFAULT 'pending',
    factory_remark TEXT,
    supplier_remark TEXT,
    dispute_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (requirement_id) REFERENCES purchase_requirements(id),
    FOREIGN KEY (quotation_id) REFERENCES quotations(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (factory_id) REFERENCES factories(id)
  );

  CREATE TABLE IF NOT EXISTS settlement_flows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    settlement_id INTEGER NOT NULL,
    action_type TEXT NOT NULL,
    operator TEXT NOT NULL,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (settlement_id) REFERENCES settlements(id)
  );

  CREATE TABLE IF NOT EXISTS settlement_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    settlement_id INTEGER NOT NULL,
    invoice_no TEXT,
    invoice_date TEXT,
    invoice_amount REAL DEFAULT 0,
    invoice_status TEXT DEFAULT 'unissued',
    payment_date TEXT,
    payment_amount REAL DEFAULT 0,
    payment_status TEXT DEFAULT 'unpaid',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (settlement_id) REFERENCES settlements(id)
  );

  CREATE INDEX IF NOT EXISTS idx_settlement_supplier ON settlements(supplier_id);
  CREATE INDEX IF NOT EXISTS idx_settlement_factory ON settlements(factory_id);
  CREATE INDEX IF NOT EXISTS idx_settlement_status ON settlements(status);
  CREATE INDEX IF NOT EXISTS idx_settlement_flow ON settlement_flows(settlement_id);
  CREATE INDEX IF NOT EXISTS idx_settlement_invoice ON settlement_invoices(settlement_id);
`);

function upgradeDatabase() {
  const columns = db.prepare("PRAGMA table_info(suppliers)").all();
  const colNames = columns.map((c) => c.name);

  if (!colNames.includes("credit_score")) {
    db.prepare(
      "ALTER TABLE suppliers ADD COLUMN credit_score REAL DEFAULT 0",
    ).run();
  }
  if (!colNames.includes("evaluation_count")) {
    db.prepare(
      "ALTER TABLE suppliers ADD COLUMN evaluation_count INTEGER DEFAULT 0",
    ).run();
  }
  if (!colNames.includes("avg_delivery_score")) {
    db.prepare(
      "ALTER TABLE suppliers ADD COLUMN avg_delivery_score REAL DEFAULT 0",
    ).run();
  }
  if (!colNames.includes("avg_quality_score")) {
    db.prepare(
      "ALTER TABLE suppliers ADD COLUMN avg_quality_score REAL DEFAULT 0",
    ).run();
  }
  if (!colNames.includes("avg_response_score")) {
    db.prepare(
      "ALTER TABLE suppliers ADD COLUMN avg_response_score REAL DEFAULT 0",
    ).run();
  }
}

upgradeDatabase();

function initSeedData() {
  const supplierCount = db
    .prepare("SELECT COUNT(*) as cnt FROM suppliers")
    .get().cnt;
  if (supplierCount > 0) return;

  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (name, contact) VALUES (?, ?)
  `);

  const suppliers = [
    ["苏州精工减速器有限公司", "张经理 13800138001"],
    ["上海伺服电机科技", "李经理 13900139002"],
    ["深圳传感技术有限公司", "王经理 13700137003"],
    ["北京芯智微电子", "赵经理 13600136004"],
  ];

  suppliers.forEach(([name, contact]) => {
    insertSupplier.run(name, contact);
  });

  const insertFactory = db.prepare(`
    INSERT INTO factories (name, contact) VALUES (?, ?)
  `);

  const factories = [["南京整机制造总厂", "采购部 025-88888888"]];

  factories.forEach(([name, contact]) => {
    insertFactory.run(name, contact);
  });

  const insertRequirement = db.prepare(`
    INSERT INTO purchase_requirements 
    (factory_id, part_name, part_model, category, quantity, unit, delivery_date, status, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const requirements = [
    [
      1,
      "行星减速器",
      "PLF90-L1-10",
      "减速器",
      50,
      "台",
      "2026-08-15",
      "pending",
      "高精度行星减速器，用于机械臂关节",
    ],
    [
      1,
      "伺服电机",
      "MS-130ST-M10025",
      "伺服电机",
      30,
      "台",
      "2026-07-30",
      "accepted",
      "1.5kW 伺服电机，带编码器",
    ],
    [
      1,
      "压力传感器",
      "PT124G-210",
      "传感器",
      100,
      "个",
      "2026-09-01",
      "producing",
      "高温熔体压力传感器，量程0-30MPa",
    ],
    [
      1,
      "PLC控制芯片",
      "STM32F407ZGT6",
      "芯片",
      200,
      "片",
      "2026-08-01",
      "partial",
      "ARM Cortex-M4 内核微控制器",
    ],
  ];

  const reqIds = [];
  requirements.forEach((req) => {
    const result = insertRequirement.run(...req);
    reqIds.push(result.lastInsertRowid);
  });

  const insertQuotation = db.prepare(`
    INSERT INTO quotations 
    (requirement_id, supplier_id, unit_price, total_price, delivery_cycle, production_schedule, status, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const quotations = [
    [
      reqIds[0],
      1,
      1280.0,
      64000.0,
      "30天",
      "第1-10天备料，第11-25天生产，第26-30天质检发货",
      "pending",
      "可提供17%增值税发票",
    ],
    [
      reqIds[1],
      2,
      3500.0,
      105000.0,
      "25天",
      "第1-5天备料，第6-20天组装，第21-25天调试发货",
      "accepted",
      "已确认订单，正在排产",
    ],
    [
      reqIds[2],
      3,
      180.0,
      18000.0,
      "45天",
      "第1-15天晶圆制造，第16-30天封装测试，第31-45天成品发货",
      "accepted",
      "耐高温型，精度±0.5%",
    ],
    [
      reqIds[3],
      4,
      45.0,
      9000.0,
      "20天",
      "第1-10天晶圆加工，第11-15天封装，第16-20天测试发货",
      "accepted",
      "原装正品，质量保证",
    ],
  ];

  const quoIds = [];
  quotations.forEach((q) => {
    const result = insertQuotation.run(...q);
    quoIds.push(result.lastInsertRowid);
  });

  const insertShipment = db.prepare(`
    INSERT INTO shipments 
    (quotation_id, requirement_id, supplier_id, batch_no, quantity, shipped_date, expected_arrival_date, actual_arrival_date, status, tracking_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const shipments = [
    [
      quoIds[3],
      reqIds[3],
      4,
      "BATCH-20260601-001",
      80,
      "2026-06-10",
      "2026-06-13",
      "2026-06-12",
      "delivered",
      "SF1234567890",
    ],
    [
      quoIds[3],
      reqIds[3],
      4,
      "BATCH-20260608-002",
      60,
      "2026-06-15",
      "2026-06-18",
      null,
      "transit",
      "SF1234567891",
    ],
  ];

  shipments.forEach((s) => {
    insertShipment.run(...s);
  });

  const insertInspection = db.prepare(`
    INSERT INTO quality_inspections 
    (shipment_id, requirement_id, inspector, inspect_date, qualified_quantity, unqualified_quantity, result, defect_details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const inspections = [
    [
      1,
      reqIds[3],
      "质检员-王工",
      "2026-06-13",
      78,
      2,
      "qualified",
      "2片外观轻微划痕，不影响功能",
    ],
  ];

  inspections.forEach((i) => {
    insertInspection.run(...i);
  });

  const insertEvaluation = db.prepare(`
    INSERT INTO supplier_evaluations 
    (requirement_id, quotation_id, supplier_id, factory_id, delivery_score, quality_score, response_score, overall_score, comment)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const evaluations = [
    [
      reqIds[3],
      quoIds[3],
      4,
      1,
      5,
      4,
      5,
      4.7,
      "芯片质量稳定，交期略提前，报价响应快，整体满意",
    ],
  ];

  evaluations.forEach((e) => {
    insertEvaluation.run(...e);
  });

  const insertSettlement = db.prepare(`
    INSERT INTO settlements 
    (requirement_id, quotation_id, supplier_id, factory_id, settlement_no, 
     qualified_quantity, unit_price, total_amount, status, 
     factory_remark, supplier_remark, dispute_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSettlementFlow = db.prepare(`
    INSERT INTO settlement_flows (settlement_id, action_type, operator, remark)
    VALUES (?, ?, ?, ?)
  `);

  const insertSettlementInvoice = db.prepare(`
    INSERT INTO settlement_invoices 
    (settlement_id, invoice_no, invoice_date, invoice_amount, invoice_status,
     payment_date, payment_amount, payment_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const settlements = [
    [
      reqIds[3],
      quoIds[3],
      4,
      1,
      "DZ-20260615-0001",
      78,
      45.0,
      3510.0,
      "supplier_confirmed",
      null,
      "数量核对无误，等待开票",
      null,
    ],
    [
      reqIds[1],
      quoIds[1],
      2,
      1,
      "DZ-20260610-0002",
      30,
      3500.0,
      105000.0,
      "both_confirmed",
      "已确认对账，已收到发票",
      "已确认对账",
      null,
    ],
    [
      reqIds[2],
      quoIds[2],
      3,
      1,
      "DZ-20260612-0003",
      50,
      180.0,
      9000.0,
      "disputed",
      null,
      null,
      "质检合格数量与我方发货数量不符，待核实",
    ],
    [
      reqIds[1],
      quoIds[1],
      2,
      1,
      "DZ-20260520-0004",
      25,
      3500.0,
      87500.0,
      "payment_partial",
      "已付50%，尾款待付",
      "已收到部分款项",
      null,
    ],
  ];

  const settlementIds = [];
  settlements.forEach((s) => {
    const result = insertSettlement.run(...s);
    settlementIds.push(result.lastInsertRowid);
  });

  const flows = [
    [settlementIds[0], "create", "factory", "系统自动生成对账单"],
    [settlementIds[0], "factory_confirm", "factory", "整机厂核对无误，已确认"],
    [
      settlementIds[0],
      "supplier_confirm",
      "supplier",
      "供应商核对无误，已确认",
    ],
    [settlementIds[1], "create", "factory", "系统自动生成对账单"],
    [settlementIds[1], "factory_confirm", "factory", "整机厂确认对账"],
    [settlementIds[1], "supplier_confirm", "supplier", "供应商确认对账"],
    [settlementIds[1], "invoice", "supplier", "已开具增值税专用发票"],
    [settlementIds[2], "create", "factory", "系统自动生成对账单"],
    [settlementIds[2], "factory_confirm", "factory", "整机厂确认对账"],
    [settlementIds[2], "dispute", "supplier", "供应商发起异议"],
    [settlementIds[3], "create", "factory", "系统自动生成对账单"],
    [settlementIds[3], "factory_confirm", "factory", "整机厂确认对账"],
    [settlementIds[3], "supplier_confirm", "supplier", "供应商确认对账"],
    [settlementIds[3], "invoice", "supplier", "已开具发票"],
    [settlementIds[3], "payment", "factory", "已支付50%货款"],
  ];

  flows.forEach((f) => insertSettlementFlow.run(...f));

  const invoices = [
    [
      settlementIds[1],
      "FP-20260612-0001",
      "2026-06-12",
      105000.0,
      "issued",
      "2026-06-15",
      105000.0,
      "paid",
    ],
    [
      settlementIds[3],
      "FP-20260525-0002",
      "2026-05-25",
      87500.0,
      "issued",
      "2026-06-01",
      43750.0,
      "partial",
    ],
  ];

  invoices.forEach((i) => insertSettlementInvoice.run(...i));

  console.log("初始数据填充完成");
}

function recalculateSupplierCredit(supplierId) {
  const evaluations = db
    .prepare(
      `
    SELECT * FROM supplier_evaluations WHERE supplier_id = ?
  `,
    )
    .all(supplierId);

  if (evaluations.length === 0) {
    db.prepare(
      `
      UPDATE suppliers 
      SET credit_score = 0, evaluation_count = 0,
          avg_delivery_score = 0, avg_quality_score = 0, avg_response_score = 0
      WHERE id = ?
    `,
    ).run(supplierId);
    return;
  }

  const totalDelivery = evaluations.reduce(
    (sum, e) => sum + e.delivery_score,
    0,
  );
  const totalQuality = evaluations.reduce((sum, e) => sum + e.quality_score, 0);
  const totalResponse = evaluations.reduce(
    (sum, e) => sum + e.response_score,
    0,
  );

  const avgDelivery = totalDelivery / evaluations.length;
  const avgQuality = totalQuality / evaluations.length;
  const avgResponse = totalResponse / evaluations.length;

  const creditScore = (
    avgDelivery * 0.35 +
    avgQuality * 0.4 +
    avgResponse * 0.25
  ).toFixed(2);

  db.prepare(
    `
    UPDATE suppliers 
    SET credit_score = ?, evaluation_count = ?,
        avg_delivery_score = ?, avg_quality_score = ?, avg_response_score = ?
    WHERE id = ?
  `,
  ).run(
    creditScore,
    evaluations.length,
    avgDelivery.toFixed(2),
    avgQuality.toFixed(2),
    avgResponse.toFixed(2),
    supplierId,
  );

  return creditScore;
}

function recalculateAllSupplierCredits() {
  const suppliers = db.prepare("SELECT id FROM suppliers").all();
  suppliers.forEach((s) => recalculateSupplierCredit(s.id));
}

initSeedData();
recalculateAllSupplierCredits();

module.exports = {
  db,
  recalculateSupplierCredit,
  recalculateAllSupplierCredits,
};

const express = require("express");
const cors = require("cors");
const { db, recalculateSupplierCredit } = require("./db");

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

const STATUS_MAP = {
  pending: "等响应",
  accepted: "已接单",
  producing: "排产中",
  partial: "部分到货",
  completed: "全部完成",
};

const CATEGORY_MAP = {
  减速器: "减速器",
  伺服电机: "伺服电机",
  传感器: "传感器",
  芯片: "芯片",
};

function getStatusLabel(status) {
  return STATUS_MAP[status] || status;
}

app.get("/api/factories", (req, res) => {
  const factories = db.prepare("SELECT * FROM factories ORDER BY id").all();
  res.json(factories);
});

const CREDIT_THRESHOLD = 3.0;

app.get("/api/suppliers", (req, res) => {
  const suppliers = db
    .prepare(
      `
    SELECT s.*, 
      CASE 
        WHEN s.evaluation_count = 0 THEN 'unrated'
        WHEN s.credit_score >= ? THEN 'good'
        ELSE 'restricted'
      END as credit_level
    FROM suppliers s 
    ORDER BY s.credit_score DESC, s.id ASC
  `,
    )
    .all(CREDIT_THRESHOLD);
  res.json(suppliers);
});

app.get("/api/suppliers/ranking", (req, res) => {
  const { limit = 10 } = req.query;
  const suppliers = db
    .prepare(
      `
    SELECT s.*,
      CASE 
        WHEN s.evaluation_count = 0 THEN 'unrated'
        WHEN s.credit_score >= ? THEN 'good'
        ELSE 'restricted'
      END as credit_level,
      ROW_NUMBER() OVER (ORDER BY s.credit_score DESC, s.evaluation_count DESC) as rank
    FROM suppliers s
    WHERE s.evaluation_count > 0
    ORDER BY s.credit_score DESC, s.evaluation_count DESC
    LIMIT ?
  `,
    )
    .all(CREDIT_THRESHOLD, parseInt(limit));
  res.json(suppliers);
});

app.get("/api/suppliers/:id/evaluations", (req, res) => {
  const { id } = req.params;
  const { page = 1, pageSize = 10 } = req.query;

  const offset = (page - 1) * pageSize;

  const evaluations = db
    .prepare(
      `
    SELECT se.*, pr.part_name, pr.part_model, f.name as factory_name
    FROM supplier_evaluations se
    LEFT JOIN purchase_requirements pr ON se.requirement_id = pr.id
    LEFT JOIN factories f ON se.factory_id = f.id
    WHERE se.supplier_id = ?
    ORDER BY se.id DESC
    LIMIT ? OFFSET ?
  `,
    )
    .all(id, parseInt(pageSize), offset);

  const total = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM supplier_evaluations WHERE supplier_id = ?",
    )
    .get(id).cnt;

  res.json({
    list: evaluations,
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize),
  });
});

app.get("/api/suppliers/:id", (req, res) => {
  const { id } = req.params;
  const supplier = db
    .prepare(
      `
    SELECT s.*,
      CASE 
        WHEN s.evaluation_count = 0 THEN 'unrated'
        WHEN s.credit_score >= ? THEN 'good'
        ELSE 'restricted'
      END as credit_level
    FROM suppliers s
    WHERE s.id = ?
  `,
    )
    .get(CREDIT_THRESHOLD, id);

  if (!supplier) {
    return res.status(404).json({ error: "供应商不存在" });
  }

  res.json(supplier);
});

app.get("/api/requirements", (req, res) => {
  const { status, category, factory_id } = req.query;

  let sql = `
    SELECT pr.*, f.name as factory_name,
      (SELECT COUNT(*) FROM quotations q WHERE q.requirement_id = pr.id) as quotation_count,
      (SELECT COALESCE(SUM(s.quantity), 0) FROM shipments s WHERE s.requirement_id = pr.id) as shipped_quantity,
      (SELECT COALESCE(SUM(s.quantity), 0) FROM shipments s WHERE s.requirement_id = pr.id AND s.status = 'delivered') as delivered_quantity,
      (SELECT COALESCE(SUM(qi.qualified_quantity), 0) 
       FROM quality_inspections qi 
       JOIN shipments s ON qi.shipment_id = s.id 
       WHERE s.requirement_id = pr.id) as qualified_quantity
    FROM purchase_requirements pr
    LEFT JOIN factories f ON pr.factory_id = f.id
    WHERE 1=1
  `;

  const params = [];

  if (status) {
    sql += " AND pr.status = ?";
    params.push(status);
  }
  if (category) {
    sql += " AND pr.category = ?";
    params.push(category);
  }
  if (factory_id) {
    sql += " AND pr.factory_id = ?";
    params.push(factory_id);
  }

  sql += " ORDER BY pr.id DESC";

  const requirements = db.prepare(sql).all(...params);

  const result = requirements.map((r) => ({
    ...r,
    status_label: getStatusLabel(r.status),
  }));

  res.json(result);
});

app.get("/api/requirements/:id", (req, res) => {
  const { id } = req.params;

  const requirement = db
    .prepare(
      `
    SELECT pr.*, f.name as factory_name
    FROM purchase_requirements pr
    LEFT JOIN factories f ON pr.factory_id = f.id
    WHERE pr.id = ?
  `,
    )
    .get(id);

  if (!requirement) {
    return res.status(404).json({ error: "需求不存在" });
  }

  const quotations = db
    .prepare(
      `
    SELECT q.*, s.name as supplier_name, s.credit_score, s.evaluation_count,
      CASE 
        WHEN s.evaluation_count = 0 THEN 'unrated'
        WHEN s.credit_score >= ? THEN 'good'
        ELSE 'restricted'
      END as credit_level
    FROM quotations q
    LEFT JOIN suppliers s ON q.supplier_id = s.id
    WHERE q.requirement_id = ?
    ORDER BY q.id DESC
  `,
    )
    .all(CREDIT_THRESHOLD, id);

  const shipments = db
    .prepare(
      `
    SELECT s.*, sup.name as supplier_name,
      (SELECT COUNT(*) FROM quality_inspections qi WHERE qi.shipment_id = s.id) as inspection_count,
      (SELECT COALESCE(SUM(qi.qualified_quantity), 0) FROM quality_inspections qi WHERE qi.shipment_id = s.id) as qualified_qty,
      (SELECT COALESCE(SUM(qi.unqualified_quantity), 0) FROM quality_inspections qi WHERE qi.shipment_id = s.id) as unqualified_qty
    FROM shipments s
    LEFT JOIN suppliers sup ON s.supplier_id = sup.id
    WHERE s.requirement_id = ?
    ORDER BY s.id DESC
  `,
    )
    .all(id);

  const inspections = db
    .prepare(
      `
    SELECT qi.*, s.batch_no, s.quantity as shipment_quantity, sup.name as supplier_name
    FROM quality_inspections qi
    JOIN shipments s ON qi.shipment_id = s.id
    LEFT JOIN suppliers sup ON s.supplier_id = sup.id
    WHERE qi.requirement_id = ?
    ORDER BY qi.id DESC
  `,
    )
    .all(id);

  const shippedQuantity = shipments.reduce((sum, s) => sum + s.quantity, 0);
  const deliveredQuantity = shipments
    .filter((s) => s.status === "delivered")
    .reduce((sum, s) => sum + s.quantity, 0);
  const qualifiedQuantity = inspections.reduce(
    (sum, i) => sum + i.qualified_quantity,
    0,
  );

  const evaluations = db
    .prepare(
      `
    SELECT se.*, s.name as supplier_name, s.credit_score, s.evaluation_count
    FROM supplier_evaluations se
    LEFT JOIN suppliers s ON se.supplier_id = s.id
    WHERE se.requirement_id = ?
    ORDER BY se.id DESC
  `,
    )
    .all(id);

  res.json({
    requirement: {
      ...requirement,
      status_label: getStatusLabel(requirement.status),
    },
    quotations,
    shipments,
    inspections,
    evaluations,
    summary: {
      total_quantity: requirement.quantity,
      shipped_quantity: shippedQuantity,
      delivered_quantity: deliveredQuantity,
      qualified_quantity: qualifiedQuantity,
      inspection_count: inspections.length,
      evaluation_count: evaluations.length,
    },
  });
});

app.post("/api/requirements", (req, res) => {
  const {
    factory_id,
    part_name,
    part_model,
    category,
    quantity,
    unit = "台",
    delivery_date,
    description = "",
  } = req.body;

  if (
    !factory_id ||
    !part_name ||
    !part_model ||
    !category ||
    !quantity ||
    !delivery_date
  ) {
    return res.status(400).json({ error: "缺少必填参数" });
  }

  const result = db
    .prepare(
      `
    INSERT INTO purchase_requirements 
    (factory_id, part_name, part_model, category, quantity, unit, delivery_date, status, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `,
    )
    .run(
      factory_id,
      part_name,
      part_model,
      category,
      quantity,
      unit,
      delivery_date,
      description,
    );

  const newRequirement = db
    .prepare("SELECT * FROM purchase_requirements WHERE id = ?")
    .get(result.lastInsertRowid);

  res.status(201).json({
    ...newRequirement,
    status_label: getStatusLabel(newRequirement.status),
  });
});

app.get("/api/requirements/:id/quotations", (req, res) => {
  const { id } = req.params;

  const quotations = db
    .prepare(
      `
    SELECT q.*, s.name as supplier_name, s.credit_score, s.evaluation_count,
      CASE 
        WHEN s.evaluation_count = 0 THEN 'unrated'
        WHEN s.credit_score >= ? THEN 'good'
        ELSE 'restricted'
      END as credit_level
    FROM quotations q
    LEFT JOIN suppliers s ON q.supplier_id = s.id
    WHERE q.requirement_id = ?
    ORDER BY s.credit_score DESC, q.id DESC
  `,
    )
    .all(CREDIT_THRESHOLD, id);

  res.json(quotations);
});

app.post("/api/requirements/:id/quotations", (req, res) => {
  const { id } = req.params;
  const {
    supplier_id,
    unit_price,
    total_price,
    delivery_cycle = "",
    production_schedule = "",
    remark = "",
  } = req.body;

  if (!supplier_id || !unit_price || !total_price) {
    return res.status(400).json({ error: "缺少必填参数" });
  }

  const requirement = db
    .prepare("SELECT * FROM purchase_requirements WHERE id = ?")
    .get(id);
  if (!requirement) {
    return res.status(404).json({ error: "需求不存在" });
  }

  const result = db
    .prepare(
      `
    INSERT INTO quotations 
    (requirement_id, supplier_id, unit_price, total_price, delivery_cycle, production_schedule, status, remark)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
  `,
    )
    .run(
      id,
      supplier_id,
      unit_price,
      total_price,
      delivery_cycle,
      production_schedule,
      remark,
    );

  const newQuotation = db
    .prepare(
      `
    SELECT q.*, s.name as supplier_name
    FROM quotations q
    LEFT JOIN suppliers s ON q.supplier_id = s.id
    WHERE q.id = ?
  `,
    )
    .get(result.lastInsertRowid);

  res.status(201).json(newQuotation);
});

app.post("/api/quotations/:id/accept", (req, res) => {
  const { id } = req.params;

  const quotation = db.prepare("SELECT * FROM quotations WHERE id = ?").get(id);
  if (!quotation) {
    return res.status(404).json({ error: "报价不存在" });
  }

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE quotations SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(id);
    db.prepare(
      "UPDATE quotations SET status = 'rejected', updated_at = CURRENT_TIMESTAMP WHERE requirement_id = ? AND id != ?",
    ).run(quotation.requirement_id, id);
    db.prepare(
      "UPDATE purchase_requirements SET status = 'accepted', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(quotation.requirement_id);
  });

  tx();

  const updatedQuotation = db
    .prepare("SELECT * FROM quotations WHERE id = ?")
    .get(id);
  res.json(updatedQuotation);
});

app.post("/api/quotations/:id/start-production", (req, res) => {
  const { id } = req.params;

  const quotation = db.prepare("SELECT * FROM quotations WHERE id = ?").get(id);
  if (!quotation) {
    return res.status(404).json({ error: "报价不存在" });
  }

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE quotations SET status = 'producing', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(id);
    db.prepare(
      "UPDATE purchase_requirements SET status = 'producing', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(quotation.requirement_id);
  });

  tx();

  const updatedQuotation = db
    .prepare("SELECT * FROM quotations WHERE id = ?")
    .get(id);
  res.json(updatedQuotation);
});

app.get("/api/suppliers/:id/quotations", (req, res) => {
  const { id } = req.params;
  const { status } = req.query;

  let sql = `
    SELECT q.*, pr.part_name, pr.part_model, pr.category, pr.quantity as req_quantity, 
           pr.delivery_date, pr.status as req_status, f.name as factory_name
    FROM quotations q
    LEFT JOIN purchase_requirements pr ON q.requirement_id = pr.id
    LEFT JOIN factories f ON pr.factory_id = f.id
    WHERE q.supplier_id = ?
  `;

  const params = [id];

  if (status) {
    sql += " AND q.status = ?";
    params.push(status);
  }

  sql += " ORDER BY q.id DESC";

  const quotations = db.prepare(sql).all(...params);

  const result = quotations.map((q) => ({
    ...q,
    status_label:
      q.status === "pending"
        ? "待确认"
        : q.status === "accepted"
          ? "已接单"
          : q.status === "producing"
            ? "排产中"
            : q.status === "rejected"
              ? "已拒绝"
              : q.status,
    req_status_label: getStatusLabel(q.req_status),
  }));

  res.json(result);
});

app.get("/api/shipments", (req, res) => {
  const { requirement_id, supplier_id } = req.query;

  let sql = `
    SELECT s.*, pr.part_name, pr.part_model, pr.category,
           sup.name as supplier_name, f.name as factory_name,
           (SELECT COUNT(*) FROM quality_inspections qi WHERE qi.shipment_id = s.id) as inspection_count,
           (SELECT COALESCE(SUM(qi.qualified_quantity), 0) FROM quality_inspections qi WHERE qi.shipment_id = s.id) as qualified_qty
    FROM shipments s
    LEFT JOIN purchase_requirements pr ON s.requirement_id = pr.id
    LEFT JOIN suppliers sup ON s.supplier_id = sup.id
    LEFT JOIN factories f ON pr.factory_id = f.id
    WHERE 1=1
  `;

  const params = [];

  if (requirement_id) {
    sql += " AND s.requirement_id = ?";
    params.push(requirement_id);
  }
  if (supplier_id) {
    sql += " AND s.supplier_id = ?";
    params.push(supplier_id);
  }

  sql += " ORDER BY s.id DESC";

  const shipments = db.prepare(sql).all(...params);
  res.json(shipments);
});

app.post("/api/shipments", (req, res) => {
  const {
    quotation_id,
    requirement_id,
    supplier_id,
    batch_no,
    quantity,
    shipped_date,
    expected_arrival_date,
    tracking_no = "",
  } = req.body;

  if (
    !quotation_id ||
    !requirement_id ||
    !supplier_id ||
    !batch_no ||
    !quantity
  ) {
    return res.status(400).json({ error: "缺少必填参数" });
  }

  const result = db
    .prepare(
      `
    INSERT INTO shipments 
    (quotation_id, requirement_id, supplier_id, batch_no, quantity, shipped_date, expected_arrival_date, status, tracking_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'shipped', ?)
  `,
    )
    .run(
      quotation_id,
      requirement_id,
      supplier_id,
      batch_no,
      quantity,
      shipped_date,
      expected_arrival_date,
      tracking_no,
    );

  const newShipment = db
    .prepare("SELECT * FROM shipments WHERE id = ?")
    .get(result.lastInsertRowid);

  const requirement = db
    .prepare("SELECT * FROM purchase_requirements WHERE id = ?")
    .get(requirement_id);
  const totalShipped = db
    .prepare(
      "SELECT COALESCE(SUM(quantity), 0) as total FROM shipments WHERE requirement_id = ?",
    )
    .get(requirement_id).total;

  if (totalShipped > 0 && totalShipped < requirement.quantity) {
    db.prepare(
      "UPDATE purchase_requirements SET status = 'partial', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(requirement_id);
  } else if (totalShipped >= requirement.quantity) {
    db.prepare(
      "UPDATE purchase_requirements SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(requirement_id);
  }

  res.status(201).json(newShipment);
});

app.post("/api/shipments/:id/receive", (req, res) => {
  const { id } = req.params;
  const { actual_arrival_date } = req.body;

  const shipment = db.prepare("SELECT * FROM shipments WHERE id = ?").get(id);
  if (!shipment) {
    return res.status(404).json({ error: "发货记录不存在" });
  }

  db.prepare(
    "UPDATE shipments SET status = 'delivered', actual_arrival_date = ? WHERE id = ?",
  ).run(actual_arrival_date || new Date().toISOString().split("T")[0], id);

  const requirement = db
    .prepare("SELECT * FROM purchase_requirements WHERE id = ?")
    .get(shipment.requirement_id);
  const totalDelivered = db
    .prepare(
      "SELECT COALESCE(SUM(quantity), 0) as total FROM shipments WHERE requirement_id = ? AND status = 'delivered'",
    )
    .get(shipment.requirement_id).total;

  if (totalDelivered > 0 && totalDelivered < requirement.quantity) {
    db.prepare(
      "UPDATE purchase_requirements SET status = 'partial', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(shipment.requirement_id);
  } else if (totalDelivered >= requirement.quantity) {
    db.prepare(
      "UPDATE purchase_requirements SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(shipment.requirement_id);
  }

  const updatedShipment = db
    .prepare("SELECT * FROM shipments WHERE id = ?")
    .get(id);
  res.json(updatedShipment);
});

app.get("/api/inspections", (req, res) => {
  const { requirement_id, shipment_id } = req.query;

  let sql = `
    SELECT qi.*, s.batch_no, s.quantity as shipment_quantity, s.status as shipment_status,
           pr.part_name, pr.part_model, pr.category,
           sup.name as supplier_name, f.name as factory_name
    FROM quality_inspections qi
    JOIN shipments s ON qi.shipment_id = s.id
    LEFT JOIN purchase_requirements pr ON qi.requirement_id = pr.id
    LEFT JOIN suppliers sup ON s.supplier_id = sup.id
    LEFT JOIN factories f ON pr.factory_id = f.id
    WHERE 1=1
  `;

  const params = [];

  if (requirement_id) {
    sql += " AND qi.requirement_id = ?";
    params.push(requirement_id);
  }
  if (shipment_id) {
    sql += " AND qi.shipment_id = ?";
    params.push(shipment_id);
  }

  sql += " ORDER BY qi.id DESC";

  const inspections = db.prepare(sql).all(...params);
  res.json(inspections);
});

app.post("/api/inspections", (req, res) => {
  const {
    shipment_id,
    requirement_id,
    inspector = "",
    inspect_date,
    qualified_quantity = 0,
    unqualified_quantity = 0,
    result = "pending",
    defect_details = "",
  } = req.body;

  if (!shipment_id || !requirement_id) {
    return res.status(400).json({ error: "缺少必填参数" });
  }

  const result2 = db
    .prepare(
      `
    INSERT INTO quality_inspections 
    (shipment_id, requirement_id, inspector, inspect_date, qualified_quantity, unqualified_quantity, result, defect_details)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      shipment_id,
      requirement_id,
      inspector,
      inspect_date,
      qualified_quantity,
      unqualified_quantity,
      result,
      defect_details,
    );

  const newInspection = db
    .prepare("SELECT * FROM quality_inspections WHERE id = ?")
    .get(result2.lastInsertRowid);

  const requirement = db
    .prepare("SELECT * FROM purchase_requirements WHERE id = ?")
    .get(requirement_id);
  const totalQualified = db
    .prepare(
      `
    SELECT COALESCE(SUM(qi.qualified_quantity), 0) as total
    FROM quality_inspections qi
    JOIN shipments s ON qi.shipment_id = s.id
    WHERE qi.requirement_id = ? AND qi.result = 'qualified'
  `,
    )
    .get(requirement_id).total;

  if (totalQualified >= requirement.quantity) {
    db.prepare(
      "UPDATE purchase_requirements SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(requirement_id);
  }

  res.status(201).json(newInspection);
});

app.get("/api/dashboard/factory", (req, res) => {
  const { factory_id = 1 } = req.query;

  const totalRequirements = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM purchase_requirements WHERE factory_id = ?",
    )
    .get(factory_id).cnt;

  const statusStats = db
    .prepare(
      `
    SELECT status, COUNT(*) as cnt
    FROM purchase_requirements
    WHERE factory_id = ?
    GROUP BY status
  `,
    )
    .all(factory_id);

  const categoryStats = db
    .prepare(
      `
    SELECT category, COUNT(*) as cnt, SUM(quantity) as total_qty
    FROM purchase_requirements
    WHERE factory_id = ?
    GROUP BY category
  `,
    )
    .all(factory_id);

  const totalShipments = db
    .prepare(
      `
    SELECT COALESCE(SUM(s.quantity), 0) as total
    FROM shipments s
    JOIN purchase_requirements pr ON s.requirement_id = pr.id
    WHERE pr.factory_id = ?
  `,
    )
    .get(factory_id).total;

  const totalQualified = db
    .prepare(
      `
    SELECT COALESCE(SUM(qi.qualified_quantity), 0) as total
    FROM quality_inspections qi
    JOIN shipments s ON qi.shipment_id = s.id
    JOIN purchase_requirements pr ON qi.requirement_id = pr.id
    WHERE pr.factory_id = ?
  `,
    )
    .get(factory_id).total;

  res.json({
    total_requirements: totalRequirements,
    status_stats: statusStats.map((s) => ({
      ...s,
      label: getStatusLabel(s.status),
    })),
    category_stats: categoryStats,
    total_shipments: totalShipments,
    total_qualified: totalQualified,
  });
});

app.get("/api/dashboard/supplier", (req, res) => {
  const { supplier_id = 1 } = req.query;

  const totalQuotations = db
    .prepare("SELECT COUNT(*) as cnt FROM quotations WHERE supplier_id = ?")
    .get(supplier_id).cnt;

  const statusStats = db
    .prepare(
      `
    SELECT status, COUNT(*) as cnt
    FROM quotations
    WHERE supplier_id = ?
    GROUP BY status
  `,
    )
    .all(supplier_id);

  const totalShipments = db
    .prepare(
      "SELECT COALESCE(SUM(quantity), 0) as total FROM shipments WHERE supplier_id = ?",
    )
    .get(supplier_id).total;

  const activeOrders = db
    .prepare(
      `
    SELECT COUNT(*) as cnt
    FROM quotations
    WHERE supplier_id = ? AND status IN ('accepted', 'producing')
  `,
    )
    .get(supplier_id).cnt;

  const recentShipments = db
    .prepare(
      `
    SELECT s.*, pr.part_name, pr.part_model
    FROM shipments s
    JOIN purchase_requirements pr ON s.requirement_id = pr.id
    WHERE s.supplier_id = ?
    ORDER BY s.id DESC
    LIMIT 5
  `,
    )
    .all(supplier_id);

  const categoryStats = db
    .prepare(
      `
    SELECT pr.category, COUNT(*) as cnt, SUM(s.quantity) as shipped_qty
    FROM shipments s
    JOIN purchase_requirements pr ON s.requirement_id = pr.id
    WHERE s.supplier_id = ?
    GROUP BY pr.category
  `,
    )
    .all(supplier_id);

  res.json({
    total_quotations: totalQuotations,
    status_stats: statusStats,
    total_shipments: totalShipments,
    active_orders: activeOrders,
    recent_shipments: recentShipments,
    category_stats: categoryStats,
  });
});

app.post("/api/evaluations", (req, res) => {
  const {
    requirement_id,
    quotation_id,
    supplier_id,
    factory_id = 1,
    delivery_score,
    quality_score,
    response_score,
    comment = "",
  } = req.body;

  if (
    !requirement_id ||
    !quotation_id ||
    !supplier_id ||
    delivery_score === undefined ||
    quality_score === undefined ||
    response_score === undefined
  ) {
    return res.status(400).json({ error: "缺少必填参数" });
  }

  if (
    delivery_score < 1 ||
    delivery_score > 5 ||
    quality_score < 1 ||
    quality_score > 5 ||
    response_score < 1 ||
    response_score > 5
  ) {
    return res.status(400).json({ error: "评分必须在1-5之间" });
  }

  const requirement = db
    .prepare("SELECT * FROM purchase_requirements WHERE id = ?")
    .get(requirement_id);
  if (!requirement) {
    return res.status(404).json({ error: "需求不存在" });
  }

  const existing = db
    .prepare(
      "SELECT * FROM supplier_evaluations WHERE requirement_id = ? AND supplier_id = ?",
    )
    .get(requirement_id, supplier_id);

  const overall_score = (
    delivery_score * 0.35 +
    quality_score * 0.4 +
    response_score * 0.25
  ).toFixed(2);

  const tx = db.transaction(() => {
    if (existing) {
      db.prepare(
        `
        UPDATE supplier_evaluations 
        SET delivery_score = ?, quality_score = ?, response_score = ?, 
            overall_score = ?, comment = ?, created_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `,
      ).run(
        delivery_score,
        quality_score,
        response_score,
        overall_score,
        comment,
        existing.id,
      );
    } else {
      db.prepare(
        `
        INSERT INTO supplier_evaluations 
        (requirement_id, quotation_id, supplier_id, factory_id, 
         delivery_score, quality_score, response_score, overall_score, comment)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      ).run(
        requirement_id,
        quotation_id,
        supplier_id,
        factory_id,
        delivery_score,
        quality_score,
        response_score,
        overall_score,
        comment,
      );
    }

    recalculateSupplierCredit(supplier_id);
  });

  tx();

  const evaluation = db
    .prepare(
      "SELECT * FROM supplier_evaluations WHERE requirement_id = ? AND supplier_id = ?",
    )
    .get(requirement_id, supplier_id);

  res.status(201).json(evaluation);
});

app.get("/api/evaluations", (req, res) => {
  const { requirement_id, supplier_id, factory_id } = req.query;

  let sql = `
    SELECT se.*, pr.part_name, pr.part_model, 
           s.name as supplier_name, f.name as factory_name
    FROM supplier_evaluations se
    LEFT JOIN purchase_requirements pr ON se.requirement_id = pr.id
    LEFT JOIN suppliers s ON se.supplier_id = s.id
    LEFT JOIN factories f ON se.factory_id = f.id
    WHERE 1=1
  `;

  const params = [];

  if (requirement_id) {
    sql += " AND se.requirement_id = ?";
    params.push(requirement_id);
  }
  if (supplier_id) {
    sql += " AND se.supplier_id = ?";
    params.push(supplier_id);
  }
  if (factory_id) {
    sql += " AND se.factory_id = ?";
    params.push(factory_id);
  }

  sql += " ORDER BY se.id DESC";

  const evaluations = db.prepare(sql).all(...params);
  res.json(evaluations);
});

app.get("/api/requirements/:id/evaluation", (req, res) => {
  const { id } = req.params;

  const evaluations = db
    .prepare(
      `
    SELECT se.*, s.name as supplier_name, s.credit_score, s.evaluation_count
    FROM supplier_evaluations se
    LEFT JOIN suppliers s ON se.supplier_id = s.id
    WHERE se.requirement_id = ?
  `,
    )
    .all(id);

  res.json(evaluations);
});

const SETTLEMENT_STATUS_MAP = {
  pending: "待核对",
  factory_confirmed: "整机厂已确认",
  supplier_confirmed: "供应商已确认",
  both_confirmed: "对账完成",
  disputed: "异议挂起",
  invoiced: "已开票",
  payment_partial: "部分回款",
  payment_done: "已结清",
};

function getSettlementStatusLabel(status) {
  return SETTLEMENT_STATUS_MAP[status] || status;
}

const FLOW_ACTION_MAP = {
  create: "生成对账单",
  factory_confirm: "整机厂确认对账",
  supplier_confirm: "供应商确认对账",
  dispute: "发起异议",
  resolve_dispute: "解决异议",
  invoice: "开票登记",
  payment: "回款登记",
};

function getFlowActionLabel(action) {
  return FLOW_ACTION_MAP[action] || action;
}

app.get("/api/settlements/ready", (req, res) => {
  const { factory_id } = req.query;
  let factoryFilter = "";
  const params = [];
  if (factory_id) {
    factoryFilter = " AND pr.factory_id = ?";
    params.push(factory_id);
  }

  const sql = `
    SELECT 
      pr.id as requirement_id,
      pr.factory_id,
      pr.part_name,
      pr.part_model,
      pr.category,
      pr.quantity as req_quantity,
      pr.unit,
      f.name as factory_name,
      q.id as quotation_id,
      q.supplier_id,
      q.unit_price,
      q.total_price as quotation_total,
      s.name as supplier_name,
      COALESCE(SUM(qi.qualified_quantity), 0) as qualified_quantity,
      (COALESCE(SUM(qi.qualified_quantity), 0) * q.unit_price) as settlement_amount
    FROM purchase_requirements pr
    JOIN quotations q ON q.requirement_id = pr.id AND q.status = 'accepted'
    JOIN suppliers s ON q.supplier_id = s.id
    JOIN factories f ON pr.factory_id = f.id
    JOIN shipments sh ON sh.quotation_id = q.id
    JOIN quality_inspections qi ON qi.shipment_id = sh.id AND qi.result = 'qualified'
    WHERE pr.status IN ('completed', 'partial')
      AND NOT EXISTS (
        SELECT 1 FROM settlements st 
        WHERE st.requirement_id = pr.id AND st.quotation_id = q.id
      )
      ${factoryFilter}
    GROUP BY pr.id, q.id
    HAVING qualified_quantity > 0
    ORDER BY pr.id DESC
  `;

  const readyList = db.prepare(sql).all(...params);
  res.json(readyList);
});

app.get("/api/settlements", (req, res) => {
  const { factory_id, supplier_id, status, requirement_id } = req.query;

  let sql = `
    SELECT st.*, 
      pr.part_name, pr.part_model, pr.category, pr.quantity as req_quantity, pr.unit,
      f.name as factory_name,
      s.name as supplier_name,
      COALESCE((SELECT SUM(si.invoice_amount) FROM settlement_invoices si WHERE si.settlement_id = st.id), 0) as invoiced_amount,
      COALESCE((SELECT SUM(si.payment_amount) FROM settlement_invoices si WHERE si.settlement_id = st.id), 0) as paid_amount
    FROM settlements st
    LEFT JOIN purchase_requirements pr ON st.requirement_id = pr.id
    LEFT JOIN factories f ON st.factory_id = f.id
    LEFT JOIN suppliers s ON st.supplier_id = s.id
    WHERE 1=1
  `;

  const params = [];

  if (factory_id) {
    sql += " AND st.factory_id = ?";
    params.push(factory_id);
  }
  if (supplier_id) {
    sql += " AND st.supplier_id = ?";
    params.push(supplier_id);
  }
  if (status) {
    sql += " AND st.status = ?";
    params.push(status);
  }
  if (requirement_id) {
    sql += " AND st.requirement_id = ?";
    params.push(requirement_id);
  }

  sql += " ORDER BY st.id DESC";

  const settlements = db.prepare(sql).all(...params);

  const result = settlements.map((s) => ({
    ...s,
    status_label: getSettlementStatusLabel(s.status),
    unpaid_amount: Math.max(0, s.total_amount - s.paid_amount),
  }));

  res.json(result);
});

app.get("/api/settlements/:id", (req, res) => {
  const { id } = req.params;

  const settlement = db
    .prepare(
      `
    SELECT st.*, 
      pr.part_name, pr.part_model, pr.category, pr.quantity as req_quantity, pr.unit, pr.delivery_date,
      f.name as factory_name,
      s.name as supplier_name, s.contact as supplier_contact
    FROM settlements st
    LEFT JOIN purchase_requirements pr ON st.requirement_id = pr.id
    LEFT JOIN factories f ON st.factory_id = f.id
    LEFT JOIN suppliers s ON st.supplier_id = s.id
    WHERE st.id = ?
  `,
    )
    .get(id);

  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  const flows = db
    .prepare(
      `
    SELECT * FROM settlement_flows 
    WHERE settlement_id = ? 
    ORDER BY id ASC
  `,
    )
    .all(id)
    .map((f) => ({
      ...f,
      action_label: getFlowActionLabel(f.action_type),
      operator_label: f.operator === "factory" ? "整机厂" : "供应商",
    }));

  const invoices = db
    .prepare(
      `
    SELECT * FROM settlement_invoices 
    WHERE settlement_id = ? 
    ORDER BY id DESC
  `,
    )
    .all(id);

  const quotation = db
    .prepare(
      `
    SELECT q.*,
      (SELECT COALESCE(SUM(sh.quantity), 0) FROM shipments sh WHERE sh.quotation_id = q.id) as shipped_qty,
      (SELECT COALESCE(SUM(qi.qualified_quantity), 0) 
       FROM quality_inspections qi 
       JOIN shipments sh ON qi.shipment_id = sh.id 
       WHERE sh.quotation_id = q.id AND qi.result = 'qualified') as total_qualified_qty
    FROM quotations q WHERE q.id = ?
  `,
    )
    .get(settlement.quotation_id);

  const totalInvoiced = invoices.reduce((sum, i) => sum + i.invoice_amount, 0);
  const totalPaid = invoices.reduce((sum, i) => sum + i.payment_amount, 0);

  res.json({
    settlement: {
      ...settlement,
      status_label: getSettlementStatusLabel(settlement.status),
    },
    flows,
    invoices,
    quotation,
    summary: {
      total_amount: settlement.total_amount,
      invoiced_amount: totalInvoiced,
      paid_amount: totalPaid,
      unpaid_amount: Math.max(0, settlement.total_amount - totalPaid),
      uninvoiced_amount: Math.max(0, settlement.total_amount - totalInvoiced),
    },
  });
});

app.post("/api/settlements/generate", (req, res) => {
  const { requirement_id, quotation_id } = req.body;

  if (!requirement_id || !quotation_id) {
    return res.status(400).json({ error: "缺少必填参数" });
  }

  const existing = db
    .prepare(
      "SELECT * FROM settlements WHERE requirement_id = ? AND quotation_id = ?",
    )
    .get(requirement_id, quotation_id);

  if (existing) {
    return res.status(400).json({ error: "该需求和报价已存在对账单" });
  }

  const detail = db
    .prepare(
      `
    SELECT 
      pr.factory_id,
      q.supplier_id,
      q.unit_price,
      COALESCE(SUM(qi.qualified_quantity), 0) as qualified_quantity
    FROM quotations q
    JOIN purchase_requirements pr ON q.requirement_id = pr.id
    JOIN shipments sh ON sh.quotation_id = q.id
    LEFT JOIN quality_inspections qi ON qi.shipment_id = sh.id AND qi.result = 'qualified'
    WHERE q.requirement_id = ? AND q.id = ?
    GROUP BY q.id
  `,
    )
    .get(requirement_id, quotation_id);

  if (!detail || detail.qualified_quantity <= 0) {
    return res
      .status(400)
      .json({ error: "暂无可结算的质检合格数量，无法生成对账单" });
  }

  const today = new Date().toISOString().split("T")[0].replace(/-/g, "");
  const countRow = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM settlements WHERE DATE(created_at) = DATE('now')",
    )
    .get();
  const seqNo = String(countRow.cnt + 1).padStart(4, "0");
  const settlementNo = `DZ-${today}-${seqNo}`;

  const totalAmount = Number(
    (detail.qualified_quantity * detail.unit_price).toFixed(2),
  );

  const tx = db.transaction(() => {
    const result = db
      .prepare(
        `
      INSERT INTO settlements 
      (requirement_id, quotation_id, supplier_id, factory_id, settlement_no,
       qualified_quantity, unit_price, total_amount, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `,
      )
      .run(
        requirement_id,
        quotation_id,
        detail.supplier_id,
        detail.factory_id,
        settlementNo,
        detail.qualified_quantity,
        detail.unit_price,
        totalAmount,
      );

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'create', 'factory', '系统根据质检合格数量自动生成对账单')",
    ).run(result.lastInsertRowid);

    return result.lastInsertRowid;
  });

  const newId = tx();

  const newSettlement = db
    .prepare(
      `
    SELECT st.*, pr.part_name, s.name as supplier_name, f.name as factory_name
    FROM settlements st
    LEFT JOIN purchase_requirements pr ON st.requirement_id = pr.id
    LEFT JOIN suppliers s ON st.supplier_id = s.id
    LEFT JOIN factories f ON st.factory_id = f.id
    WHERE st.id = ?
  `,
    )
    .get(newId);

  res.status(201).json({
    ...newSettlement,
    status_label: getSettlementStatusLabel(newSettlement.status),
  });
});

app.post("/api/settlements/:id/factory-confirm", (req, res) => {
  const { id } = req.params;
  const { remark = "" } = req.body;

  const settlement = db
    .prepare("SELECT * FROM settlements WHERE id = ?")
    .get(id);
  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  if (!["pending", "supplier_confirmed"].includes(settlement.status)) {
    return res.status(400).json({ error: "当前状态不允许整机厂确认" });
  }

  const tx = db.transaction(() => {
    let newStatus = "factory_confirmed";
    if (settlement.status === "supplier_confirmed") {
      newStatus = "both_confirmed";
    }
    db.prepare(
      "UPDATE settlements SET status = ?, factory_remark = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(newStatus, remark, id);

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'factory_confirm', 'factory', ?)",
    ).run(id, remark || "整机厂已确认对账无误");

    return newStatus;
  });

  const newStatus = tx();

  const updated = db.prepare("SELECT * FROM settlements WHERE id = ?").get(id);
  res.json({
    ...updated,
    status_label: getSettlementStatusLabel(updated.status),
  });
});

app.post("/api/settlements/:id/supplier-confirm", (req, res) => {
  const { id } = req.params;
  const { remark = "" } = req.body;

  const settlement = db
    .prepare("SELECT * FROM settlements WHERE id = ?")
    .get(id);
  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  if (!["pending", "factory_confirmed"].includes(settlement.status)) {
    return res.status(400).json({ error: "当前状态不允许供应商确认" });
  }

  const tx = db.transaction(() => {
    let newStatus = "supplier_confirmed";
    if (settlement.status === "factory_confirmed") {
      newStatus = "both_confirmed";
    }
    db.prepare(
      "UPDATE settlements SET status = ?, supplier_remark = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(newStatus, remark, id);

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'supplier_confirm', 'supplier', ?)",
    ).run(id, remark || "供应商已确认对账无误");

    return newStatus;
  });

  tx();

  const updated = db.prepare("SELECT * FROM settlements WHERE id = ?").get(id);
  res.json({
    ...updated,
    status_label: getSettlementStatusLabel(updated.status),
  });
});

app.post("/api/settlements/:id/dispute", (req, res) => {
  const { id } = req.params;
  const { reason = "", operator = "supplier" } = req.body;

  const settlement = db
    .prepare("SELECT * FROM settlements WHERE id = ?")
    .get(id);
  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  if (settlement.status === "disputed") {
    return res.status(400).json({ error: "对账单已处于异议状态" });
  }

  if (settlement.status === "payment_done") {
    return res.status(400).json({ error: "已结清的对账单不能发起异议" });
  }

  if (!reason || reason.trim().length < 5) {
    return res.status(400).json({ error: "请填写异议原因（至少5个字）" });
  }

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE settlements SET status = 'disputed', dispute_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(reason, id);

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'dispute', ?, ?)",
    ).run(id, operator, `发起异议：${reason}`);
  });

  tx();

  const updated = db.prepare("SELECT * FROM settlements WHERE id = ?").get(id);
  res.json({
    ...updated,
    status_label: getSettlementStatusLabel(updated.status),
  });
});

app.post("/api/settlements/:id/resolve-dispute", (req, res) => {
  const { id } = req.params;
  const { remark = "", operator = "factory" } = req.body;

  const settlement = db
    .prepare("SELECT * FROM settlements WHERE id = ?")
    .get(id);
  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  if (settlement.status !== "disputed") {
    return res.status(400).json({ error: "对账单不处于异议状态" });
  }

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE settlements SET status = 'pending', dispute_reason = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).run(id);

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'resolve_dispute', ?, ?)",
    ).run(id, operator, remark || "异议已解决，重新进入核对流程");
  });

  tx();

  const updated = db.prepare("SELECT * FROM settlements WHERE id = ?").get(id);
  res.json({
    ...updated,
    status_label: getSettlementStatusLabel(updated.status),
  });
});

app.post("/api/settlements/:id/invoice", (req, res) => {
  const { id } = req.params;
  const { invoice_no, invoice_date, invoice_amount, remark = "" } = req.body;

  const settlement = db
    .prepare("SELECT * FROM settlements WHERE id = ?")
    .get(id);
  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  if (
    !["both_confirmed", "invoiced", "payment_partial", "payment_done"].includes(
      settlement.status,
    )
  ) {
    return res.status(400).json({ error: "对账完成后才能开票" });
  }

  if (!invoice_no || !invoice_amount) {
    return res.status(400).json({ error: "请填写发票号和开票金额" });
  }

  const tx = db.transaction(() => {
    db.prepare(
      `
      INSERT INTO settlement_invoices 
      (settlement_id, invoice_no, invoice_date, invoice_amount, invoice_status)
      VALUES (?, ?, ?, ?, 'issued')
    `,
    ).run(
      id,
      invoice_no,
      invoice_date || new Date().toISOString().split("T")[0],
      invoice_amount,
    );

    const totalInvoiced = db
      .prepare(
        "SELECT COALESCE(SUM(invoice_amount), 0) as total FROM settlement_invoices WHERE settlement_id = ?",
      )
      .get(id).total;

    let newStatus = settlement.status;
    if (settlement.status === "both_confirmed") {
      newStatus = "invoiced";
    }

    if (newStatus !== settlement.status) {
      db.prepare(
        "UPDATE settlements SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).run(newStatus, id);
    }

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'invoice', 'supplier', ?)",
    ).run(
      id,
      remark || `开票登记：发票号${invoice_no}，金额¥${invoice_amount}`,
    );
  });

  tx();

  const updated = db.prepare("SELECT * FROM settlements WHERE id = ?").get(id);
  res.json({
    ...updated,
    status_label: getSettlementStatusLabel(updated.status),
  });
});

app.post("/api/settlements/:id/payment", (req, res) => {
  const { id } = req.params;
  const { payment_date, payment_amount, remark = "", invoice_id } = req.body;

  const settlement = db
    .prepare("SELECT * FROM settlements WHERE id = ?")
    .get(id);
  if (!settlement) {
    return res.status(404).json({ error: "对账单不存在" });
  }

  if (
    !["invoiced", "payment_partial", "payment_done"].includes(settlement.status)
  ) {
    return res.status(400).json({ error: "开票后才能登记回款" });
  }

  if (!payment_amount) {
    return res.status(400).json({ error: "请填写回款金额" });
  }

  const tx = db.transaction(() => {
    if (invoice_id) {
      const inv = db
        .prepare("SELECT * FROM settlement_invoices WHERE id = ?")
        .get(invoice_id);
      if (inv && inv.settlement_id === Number(id)) {
        const newPaid = Number(
          (inv.payment_amount + Number(payment_amount)).toFixed(2),
        );
        let pStatus = "partial";
        if (newPaid >= inv.invoice_amount) {
          pStatus = "paid";
        }
        db.prepare(
          "UPDATE settlement_invoices SET payment_date = ?, payment_amount = ?, payment_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        ).run(
          payment_date || new Date().toISOString().split("T")[0],
          newPaid,
          pStatus,
          invoice_id,
        );
      }
    } else {
      db.prepare(
        `
        INSERT INTO settlement_invoices 
        (settlement_id, payment_date, payment_amount, payment_status)
        VALUES (?, ?, ?, 'partial')
      `,
      ).run(
        id,
        payment_date || new Date().toISOString().split("T")[0],
        payment_amount,
      );
    }

    const totalPaid = db
      .prepare(
        "SELECT COALESCE(SUM(payment_amount), 0) as total FROM settlement_invoices WHERE settlement_id = ?",
      )
      .get(id).total;

    let newStatus = settlement.status;
    if (totalPaid >= settlement.total_amount) {
      newStatus = "payment_done";
    } else if (totalPaid > 0) {
      newStatus = "payment_partial";
    }

    if (newStatus !== settlement.status) {
      db.prepare(
        "UPDATE settlements SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).run(newStatus, id);
    }

    db.prepare(
      "INSERT INTO settlement_flows (settlement_id, action_type, operator, remark) VALUES (?, 'payment', 'factory', ?)",
    ).run(id, remark || `回款登记：金额¥${payment_amount}`);
  });

  tx();

  const updated = db.prepare("SELECT * FROM settlements WHERE id = ?").get(id);
  res.json({
    ...updated,
    status_label: getSettlementStatusLabel(updated.status),
  });
});

app.get("/api/settlements/stats/supplier-monthly", (req, res) => {
  const { supplier_id, factory_id, year, month } = req.query;

  let whereSql = "WHERE 1=1";
  const params = [];

  if (supplier_id) {
    whereSql += " AND st.supplier_id = ?";
    params.push(supplier_id);
  }
  if (factory_id) {
    whereSql += " AND st.factory_id = ?";
    params.push(factory_id);
  }
  if (year && month) {
    whereSql +=
      " AND strftime('%Y', st.created_at) = ? AND strftime('%m', st.created_at) = ?";
    params.push(year, String(month).padStart(2, "0"));
  } else if (year) {
    whereSql += " AND strftime('%Y', st.created_at) = ?";
    params.push(year);
  }

  const bySupplierMonth = db
    .prepare(
      `
    SELECT 
      st.supplier_id,
      s.name as supplier_name,
      strftime('%Y', st.created_at) as year,
      strftime('%m', st.created_at) as month,
      COUNT(*) as settlement_count,
      SUM(st.total_amount) as total_settlement,
      COALESCE(SUM(si.payment_amount), 0) as total_paid,
      SUM(st.total_amount) - COALESCE(SUM(si.payment_amount), 0) as total_unpaid
    FROM settlements st
    LEFT JOIN suppliers s ON st.supplier_id = s.id
    LEFT JOIN settlement_invoices si ON si.settlement_id = st.id
    ${whereSql}
    GROUP BY st.supplier_id, strftime('%Y-%m', st.created_at)
    ORDER BY year DESC, month DESC, st.supplier_id ASC
  `,
    )
    .all(...params);

  const totals = db
    .prepare(
      `
    SELECT 
      COUNT(DISTINCT st.id) as total_count,
      SUM(st.total_amount) as total_settlement,
      COALESCE(SUM(DISTINCT 
        (SELECT COALESCE(SUM(payment_amount), 0) FROM settlement_invoices WHERE settlement_id = st.id)
      ), 0) as total_paid
    FROM settlements st
    ${whereSql}
  `,
    )
    .get(...params);

  res.json({
    list: bySupplierMonth.map((row) => ({
      ...row,
      period: `${row.year}年${row.month}月`,
      total_unpaid: Math.max(0, row.total_unpaid),
      pay_progress:
        row.total_settlement > 0
          ? Math.min(
              100,
              Number(
                ((row.total_paid / row.total_settlement) * 100).toFixed(1),
              ),
            )
          : 0,
    })),
    totals: {
      ...totals,
      total_unpaid: Math.max(0, totals.total_settlement - totals.total_paid),
      pay_progress:
        totals.total_settlement > 0
          ? Math.min(
              100,
              Number(
                ((totals.total_paid / totals.total_settlement) * 100).toFixed(
                  1,
                ),
              ),
            )
          : 0,
    },
  });
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});

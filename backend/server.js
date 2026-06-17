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

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});

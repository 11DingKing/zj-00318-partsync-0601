import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api";

function SupplierSettlementDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [supplierId, setSupplierId] = useState(1);
  const [suppliers, setSuppliers] = useState([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmForm, setConfirmForm] = useState({ remark: "" });
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeForm, setDisputeForm] = useState({ reason: "" });
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    invoice_no: "",
    invoice_date: "",
    invoice_amount: "",
    remark: "",
  });

  useEffect(() => {
    loadSuppliers();
  }, []);

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadSuppliers = async () => {
    try {
      const data = await api.getSuppliers();
      setSuppliers(data);
    } catch (e) {
      console.error("加载供应商列表失败", e);
    }
  };

  const loadDetail = async () => {
    setLoading(true);
    try {
      const detail = await api.getSettlementDetail(id);
      setData(detail);
    } catch (e) {
      console.error("加载详情失败", e);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.supplierConfirmSettlement(id, confirmForm.remark);
      setShowConfirmModal(false);
      setConfirmForm({ remark: "" });
      loadDetail();
      alert("确认成功");
    } catch (e) {
      alert("操作失败");
    }
  };

  const handleDisputeSubmit = async (e) => {
    e.preventDefault();
    if (!disputeForm.reason || disputeForm.reason.trim().length < 5) {
      alert("异议原因至少5个字");
      return;
    }
    try {
      await api.disputeSettlement(id, disputeForm.reason, "supplier");
      setShowDisputeModal(false);
      setDisputeForm({ reason: "" });
      loadDetail();
      alert("异议已提交");
    } catch (e) {
      alert("操作失败");
    }
  };

  const handleInvoiceSubmit = async (e) => {
    e.preventDefault();
    if (!invoiceForm.invoice_no || !invoiceForm.invoice_amount) {
      alert("请填写发票号和开票金额");
      return;
    }
    try {
      await api.invoiceSettlement(id, {
        invoice_no: invoiceForm.invoice_no,
        invoice_date: invoiceForm.invoice_date,
        invoice_amount: parseFloat(invoiceForm.invoice_amount),
        remark: invoiceForm.remark,
      });
      setShowInvoiceModal(false);
      setInvoiceForm({
        invoice_no: "",
        invoice_date: "",
        invoice_amount: "",
        remark: "",
      });
      loadDetail();
      alert("开票登记成功");
    } catch (e) {
      alert("操作失败");
    }
  };

  const openInvoiceModal = () => {
    setInvoiceForm({
      invoice_no: `FP-${new Date().toISOString().split("T")[0].replace(/-/g, "")}-${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`,
      invoice_date: new Date().toISOString().split("T")[0],
      invoice_amount: data.summary.unpaid_amount || data.summary.total_amount,
      remark: "",
    });
    setShowInvoiceModal(true);
  };

  const getStatusTagClass = (status) => {
    const map = {
      pending: "pending",
      factory_confirmed: "accepted",
      supplier_confirmed: "accepted",
      both_confirmed: "qualified",
      disputed: "unqualified",
      invoiced: "producing",
      payment_partial: "partial",
      payment_done: "qualified",
    };
    return map[status] || "pending";
  };

  if (loading) {
    return <div className="card">加载中...</div>;
  }

  if (!data) {
    return <div className="card">对账单不存在</div>;
  }

  const { settlement, flows, invoices, quotation, summary } = data;

  const statusSteps = [
    { key: "pending", label: "生成", desc: "系统生成对账单" },
    { key: "factory_confirmed", label: "整机厂确认", desc: "整机厂确认对账" },
    { key: "supplier_confirmed", label: "供应商确认", desc: "供应商确认对账" },
    { key: "both_confirmed", label: "对账完成", desc: "双方确认完成" },
    { key: "invoiced", label: "已开票", desc: "已开具发票" },
    { key: "payment_partial", label: "回款中", desc: "部分款项已到账" },
    { key: "payment_done", label: "已结清", desc: "全部款项已结清" },
  ];

  const statusOrder = [
    "pending",
    "factory_confirmed",
    "supplier_confirmed",
    "both_confirmed",
    "invoiced",
    "payment_partial",
    "payment_done",
  ];

  const currentStatusIndex = statusOrder.indexOf(settlement.status);
  const isDisputed = settlement.status === "disputed";

  const getStepColor = (index, stepKey) => {
    if (isDisputed) {
      return { bg: "#dc2626", text: "white" };
    }
    const stepStatusIndex = statusOrder.indexOf(stepKey);
    const isCompleted = currentStatusIndex >= stepStatusIndex && currentStatusIndex !== -1;
    const factoryConfirmOnly = settlement.status === "factory_confirmed" && stepKey === "supplier_confirmed";
    const supplierConfirmOnly = settlement.status === "supplier_confirmed" && stepKey === "factory_confirmed";
    if (stepKey === "payment_partial") {
      if (settlement.status === "payment_partial" || settlement.status === "payment_done") {
        return { bg: "#2563eb", text: "white" };
      }
    }
    if (isCompleted || factoryConfirmOnly || supplierConfirmOnly) {
      return { bg: "#2563eb", text: "white" };
    }
    return { bg: "#e5e7eb", text: "#9ca3af" };
  };

  const getInvoiceStatusLabel = (status) => {
    const map = {
      unissued: "未开票",
      issued: "已开票",
    };
    return map[status] || status;
  };

  const getPaymentStatusLabel = (status) => {
    const map = {
      unpaid: "未回款",
      partial: "部分回款",
      paid: "已结清",
    };
    return map[status] || status;
  };

  const getPaymentStatusClass = (status) => {
    const map = {
      unpaid: "pending",
      partial: "partial",
      paid: "qualified",
    };
    return map[status] || "pending";
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "20px",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <button className="btn btn-default btn-sm" onClick={() => navigate(-1)}>
            ← 返回
          </button>
          <h2 className="page-title" style={{ margin: 0 }}>
            对账单 {settlement.settlement_no}
          </h2>
          <span className={`status-tag status-${getStatusTagClass(settlement.status)}`}>
            {settlement.status_label}
          </span>
        </div>
        <div className="supplier-selector">
          <label>当前供应商：</label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(parseInt(e.target.value))}
          >
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card" style={{ marginBottom: "20px" }}>
        <div className="card-title">结算进度</div>
        <div style={{ display: "flex", justifyContent: "space-between", position: "relative" }}>
          {statusSteps.map((step, index) => {
            const colors = getStepColor(index, step.key);
            const isDisputedStep = isDisputed;
            return (
              <div key={step.key} style={{ textAlign: "center", flex: 1, position: "relative", zIndex: 1 }}>
                <div
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "50%",
                    background: colors.bg,
                    color: colors.text,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 8px",
                    fontWeight: 600,
                    boxShadow: isDisputedStep ? "0 0 0 3px rgba(220, 38, 38, 0.2)" : "none",
                  }}
                >
                  {index + 1}
                </div>
                <div style={{ fontSize: "14px", fontWeight: 500, color: isDisputedStep ? "#dc2626" : "inherit" }}>
                  {step.label}
                </div>
                <div style={{ fontSize: "12px", color: "#9ca3af" }}>
                  {step.desc}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="stats-grid"
        style={{ gridTemplateColumns: "repeat(4, 1fr)", marginBottom: "20px" }}
      >
        <div className="stat-card blue">
          <div className="label">应结金额</div>
          <div className="value">¥{summary.total_amount.toFixed(2)}</div>
        </div>
        <div className="stat-card orange">
          <div className="label">已开票</div>
          <div className="value">¥{summary.invoiced_amount.toFixed(2)}</div>
        </div>
        <div className="stat-card green">
          <div className="label">已回款</div>
          <div className="value">¥{summary.paid_amount.toFixed(2)}</div>
        </div>
        <div className="stat-card" style={{ background: "#fef2f2" }}>
          <div className="label" style={{ color: "#dc2626" }}>未结金额</div>
          <div className="value" style={{ color: "#dc2626" }}>¥{summary.unpaid_amount.toFixed(2)}</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: "20px" }}>
        <div className="card-title">基本信息</div>
        <div className="detail-grid">
          <div className="detail-item">
            <div className="label">关联需求</div>
            <div className="value">
              #{settlement.requirement_id} - {settlement.part_name}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">零部件信息</div>
            <div className="value">
              {settlement.part_model} / {settlement.category}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">整机厂</div>
            <div className="value">{settlement.factory_name}</div>
          </div>
          <div className="detail-item">
            <div className="label">供应商</div>
            <div className="value">
              {settlement.supplier_name}
              {settlement.supplier_contact && (
                <span style={{ color: "#6b7280", fontSize: "13px", marginLeft: "8px" }}>
                  {settlement.supplier_contact}
                </span>
              )}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">报价单号</div>
            <div className="value">#{settlement.quotation_id}</div>
          </div>
          <div className="detail-item">
            <div className="label">质检合格数量</div>
            <div className="value">
              {settlement.qualified_quantity} {settlement.unit}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">单价</div>
            <div className="value">¥{settlement.unit_price.toFixed(2)}</div>
          </div>
          <div className="detail-item">
            <div className="label">结算总金额</div>
            <div className="value" style={{ color: "#ea580c", fontWeight: 600 }}>
              ¥{settlement.total_amount.toFixed(2)}
            </div>
          </div>
        </div>

        {(settlement.factory_remark || settlement.supplier_remark) && (
          <>
            <div className="section-title">双方备注</div>
            <div className="detail-grid">
              {settlement.factory_remark && (
                <div className="detail-item">
                  <div className="label">整机厂备注</div>
                  <div className="value">{settlement.factory_remark}</div>
                </div>
              )}
              {settlement.supplier_remark && (
                <div className="detail-item">
                  <div className="label">供应商备注</div>
                  <div className="value">{settlement.supplier_remark}</div>
                </div>
              )}
            </div>
          </>
        )}

        {settlement.dispute_reason && (
          <>
            <div className="section-title" style={{ color: "#dc2626" }}>
              ⚠ 异议原因
            </div>
            <div
              style={{
                padding: "12px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "8px",
                color: "#991b1b",
                fontSize: "14px",
              }}
            >
              {settlement.dispute_reason}
            </div>
          </>
        )}
      </div>

      <div className="card" style={{ marginBottom: "20px" }}>
        <div className="card-title">流转记录</div>
        <div
          style={{
            position: "relative",
            paddingLeft: "24px",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "7px",
              top: "8px",
              bottom: "8px",
              width: "2px",
              background: "#e5e7eb",
            }}
          />
          {flows.map((flow, index) => {
            const isLast = index === flows.length - 1;
            const isDisputeFlow = flow.action_type === "dispute";
            return (
              <div
                key={flow.id}
                style={{
                  position: "relative",
                  paddingBottom: isLast ? "0" : "20px",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: "-21px",
                    top: "4px",
                    width: "16px",
                    height: "16px",
                    borderRadius: "50%",
                    background: isDisputeFlow ? "#dc2626" : "#2563eb",
                    border: "3px solid white",
                    boxShadow: `0 0 0 2px ${isDisputeFlow ? "#fecaca" : "#bfdbfe"}`,
                  }}
                />
                <div
                  style={{
                    padding: "12px",
                    background: isDisputeFlow ? "#fef2f2" : "#f9fafb",
                    borderRadius: "8px",
                    border: `1px solid ${isDisputeFlow ? "#fecaca" : "#e5e7eb"}`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "4px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: "14px",
                          color: isDisputeFlow ? "#dc2626" : "#111827",
                        }}
                      >
                        {flow.action_label}
                      </span>
                      <span className={`status-tag status-${flow.operator === "factory" ? "accepted" : "qualified"}`} style={{ fontSize: "11px" }}>
                        {flow.operator_label}
                      </span>
                    </div>
                    <span style={{ fontSize: "12px", color: "#6b7280" }}>
                      {flow.created_at}
                    </span>
                  </div>
                  {flow.remark && (
                    <div style={{ fontSize: "13px", color: "#4b5563", marginTop: "4px" }}>
                      {flow.remark}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card" style={{ marginBottom: "20px" }}>
        <div className="card-title">开票与回款记录</div>
        <table>
          <thead>
            <tr>
              <th>发票号</th>
              <th>开票日期</th>
              <th>开票金额</th>
              <th>回款日期</th>
              <th>回款金额</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td style={{ fontWeight: 500 }}>{inv.invoice_no || "-"}</td>
                <td>{inv.invoice_date || "-"}</td>
                <td style={{ color: "#ea580c", fontWeight: 500 }}>
                  {inv.invoice_amount > 0 ? `¥${inv.invoice_amount.toFixed(2)}` : "-"}
                </td>
                <td>{inv.payment_date || "-"}</td>
                <td style={{ color: "#16a34a", fontWeight: 500 }}>
                  {inv.payment_amount > 0 ? `¥${inv.payment_amount.toFixed(2)}` : "-"}
                </td>
                <td>
                  {inv.invoice_amount > 0 && (
                    <span className="status-tag status-accepted" style={{ marginRight: "4px" }}>
                      {getInvoiceStatusLabel(inv.invoice_status)}
                    </span>
                  )}
                  {inv.payment_amount > 0 && (
                    <span className={`status-tag status-${getPaymentStatusClass(inv.payment_status)}`}>
                      {getPaymentStatusLabel(inv.payment_status)}
                    </span>
                  )}
                  {inv.invoice_amount === 0 && inv.payment_amount === 0 && (
                    <span className="status-tag status-pending">无记录</span>
                  )}
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan="6" className="empty-state">
                  暂无开票回款记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="card-title">操作</div>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          {["pending", "factory_confirmed"].includes(settlement.status) && (
            <button
              className="btn btn-success"
              onClick={() => {
                setConfirmForm({ remark: "" });
                setShowConfirmModal(true);
              }}
            >
              确认对账
            </button>
          )}

          {settlement.status === "disputed" && (
            <button
              className="btn btn-default"
              disabled
              style={{ opacity: 0.5, cursor: "not-allowed" }}
            >
              发起异议
            </button>
          )}

          {settlement.status !== "disputed" && settlement.status !== "payment_done" && (
            <button
              className="btn btn-warning"
              onClick={() => {
                setDisputeForm({ reason: "" });
                setShowDisputeModal(true);
              }}
            >
              发起异议
            </button>
          )}

          {["both_confirmed", "invoiced", "payment_partial"].includes(settlement.status) && (
            <button
              className="btn btn-primary"
              onClick={openInvoiceModal}
            >
              登记开票
            </button>
          )}

          {settlement.status === "payment_done" && (
            <div
              style={{
                padding: "12px 16px",
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                borderRadius: "8px",
                color: "#166534",
                fontWeight: 500,
              }}
            >
              ✓ 本对账单已全部结清
            </div>
          )}
        </div>
      </div>

      {showConfirmModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowConfirmModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>确认对账 - {settlement.settlement_no}</h3>
              <button
                className="modal-close"
                onClick={() => setShowConfirmModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleConfirmSubmit}>
              <div
                style={{
                  marginBottom: "20px",
                  padding: "12px",
                  background: "#eff6ff",
                  borderRadius: "8px",
                }}
              >
                <div style={{ fontSize: "13px", color: "#1e40af", marginBottom: "4px" }}>
                  对账信息
                </div>
                <div style={{ fontSize: "13px", color: "#3b82f6" }}>
                  质检合格 {settlement.qualified_quantity} {settlement.unit} × ¥{settlement.unit_price.toFixed(2)} ={" "}
                  <span style={{ fontWeight: 600 }}>¥{settlement.total_amount.toFixed(2)}</span>
                </div>
              </div>
              <div className="form-group">
                <label>备注（可选）</label>
                <textarea
                  value={confirmForm.remark}
                  onChange={(e) =>
                    setConfirmForm({ ...confirmForm, remark: e.target.value })
                  }
                  placeholder="请输入备注信息..."
                  rows={3}
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowConfirmModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-success">
                  确认对账
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDisputeModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowDisputeModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>发起异议 - {settlement.settlement_no}</h3>
              <button
                className="modal-close"
                onClick={() => setShowDisputeModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleDisputeSubmit}>
              <div
                style={{
                  marginBottom: "20px",
                  padding: "12px",
                  background: "#fef2f2",
                  borderRadius: "8px",
                }}
              >
                <div style={{ fontSize: "13px", color: "#991b1b", marginBottom: "4px" }}>
                  注意
                </div>
                <div style={{ fontSize: "13px", color: "#dc2626" }}>
                  发起异议后，对账单将进入挂起状态，需双方协商解决后重新核对。
                </div>
              </div>
              <div className="form-group">
                <label>
                  异议原因 <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <textarea
                  value={disputeForm.reason}
                  onChange={(e) =>
                    setDisputeForm({ ...disputeForm, reason: e.target.value })
                  }
                  placeholder="请详细说明异议原因（至少5个字）..."
                  rows={4}
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowDisputeModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-warning">
                  提交异议
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showInvoiceModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowInvoiceModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>登记开票 - {settlement.settlement_no}</h3>
              <button
                className="modal-close"
                onClick={() => setShowInvoiceModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleInvoiceSubmit}>
              <div
                style={{
                  marginBottom: "20px",
                  padding: "12px",
                  background: "#eff6ff",
                  borderRadius: "8px",
                }}
              >
                <div style={{ fontSize: "13px", color: "#1e40af", marginBottom: "4px" }}>
                  开票信息
                </div>
                <div style={{ fontSize: "13px", color: "#3b82f6" }}>
                  应结金额：<span style={{ fontWeight: 600 }}>¥{summary.total_amount.toFixed(2)}</span>
                  {summary.invoiced_amount > 0 && (
                    <span style={{ marginLeft: "12px" }}>
                      已开票：¥{summary.invoiced_amount.toFixed(2)}
                    </span>
                  )}
                  {summary.uninvoiced_amount > 0 && (
                    <span style={{ marginLeft: "12px" }}>
                      待开票：<span style={{ fontWeight: 600 }}>¥{summary.uninvoiced_amount.toFixed(2)}</span>
                    </span>
                  )}
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>
                    发票号 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.invoice_no}
                    onChange={(e) =>
                      setInvoiceForm({ ...invoiceForm, invoice_no: e.target.value })
                    }
                    placeholder="请输入发票号"
                  />
                </div>
                <div className="form-group">
                  <label>开票日期</label>
                  <input
                    type="date"
                    value={invoiceForm.invoice_date}
                    onChange={(e) =>
                      setInvoiceForm({ ...invoiceForm, invoice_date: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="form-group">
                <label>
                  开票金额 <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={invoiceForm.invoice_amount}
                  onChange={(e) =>
                    setInvoiceForm({ ...invoiceForm, invoice_amount: e.target.value })
                  }
                  placeholder="请输入开票金额"
                />
              </div>
              <div className="form-group">
                <label>备注（可选）</label>
                <textarea
                  value={invoiceForm.remark}
                  onChange={(e) =>
                    setInvoiceForm({ ...invoiceForm, remark: e.target.value })
                  }
                  placeholder="请输入备注信息..."
                  rows={2}
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowInvoiceModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  提交开票
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SupplierSettlementDetail;

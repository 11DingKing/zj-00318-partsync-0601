import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api";

function FactorySettlementDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmForm, setConfirmForm] = useState({ remark: "" });

  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeForm, setDisputeForm] = useState({ reason: "" });

  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveForm, setResolveForm] = useState({ remark: "" });

  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    invoice_no: "",
    invoice_date: "",
    invoice_amount: "",
    remark: "",
  });

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    payment_date: "",
    payment_amount: "",
    invoice_id: "",
    remark: "",
  });

  useEffect(() => {
    loadDetail();
  }, [id]);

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

  const handleFactoryConfirm = async (e) => {
    e.preventDefault();
    try {
      await api.factoryConfirmSettlement(id, confirmForm.remark);
      setShowConfirmModal(false);
      setConfirmForm({ remark: "" });
      loadDetail();
    } catch (e) {
      alert("操作失败");
    }
  };

  const handleDispute = async (e) => {
    e.preventDefault();
    try {
      await api.disputeSettlement(id, disputeForm.reason, "factory");
      setShowDisputeModal(false);
      setDisputeForm({ reason: "" });
      loadDetail();
    } catch (e) {
      alert("操作失败");
    }
  };

  const handleResolve = async (e) => {
    e.preventDefault();
    try {
      await api.resolveDisputeSettlement(id, resolveForm.remark, "factory");
      setShowResolveModal(false);
      setResolveForm({ remark: "" });
      loadDetail();
    } catch (e) {
      alert("操作失败");
    }
  };

  const handleInvoice = async (e) => {
    e.preventDefault();
    try {
      await api.invoiceSettlement(id, {
        ...invoiceForm,
        invoice_amount: parseFloat(invoiceForm.invoice_amount),
      });
      setShowInvoiceModal(false);
      setInvoiceForm({
        invoice_no: "",
        invoice_date: "",
        invoice_amount: "",
        remark: "",
      });
      loadDetail();
    } catch (e) {
      alert("操作失败");
    }
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    try {
      await api.paymentSettlement(id, {
        ...paymentForm,
        payment_amount: parseFloat(paymentForm.payment_amount),
        invoice_id: paymentForm.invoice_id
          ? parseInt(paymentForm.invoice_id)
          : null,
      });
      setShowPaymentModal(false);
      setPaymentForm({
        payment_date: "",
        payment_amount: "",
        invoice_id: "",
        remark: "",
      });
      loadDetail();
    } catch (e) {
      alert("操作失败");
    }
  };

  const openDisputeModal = () => {
    setDisputeForm({ reason: "" });
    setShowDisputeModal(true);
  };

  const openConfirmModal = () => {
    setConfirmForm({ remark: "" });
    setShowConfirmModal(true);
  };

  const openResolveModal = () => {
    setResolveForm({ remark: "" });
    setShowResolveModal(true);
  };

  const openInvoiceModal = () => {
    setInvoiceForm({
      invoice_no: "",
      invoice_date: new Date().toISOString().split("T")[0],
      invoice_amount: "",
      remark: "",
    });
    setShowInvoiceModal(true);
  };

  const openPaymentModal = () => {
    setPaymentForm({
      payment_date: new Date().toISOString().split("T")[0],
      payment_amount: "",
      invoice_id: "",
      remark: "",
    });
    setShowPaymentModal(true);
  };

  if (loading) {
    return <div className="card">加载中...</div>;
  }

  if (!data) {
    return <div className="card">结算单不存在</div>;
  }

  const { settlement, flows, invoices, summary } = data;

  const statusSteps = [
    { key: "generated", label: "生成", desc: "已生成对账单" },
    { key: "pending", label: "整机厂确认", desc: "等待整机厂确认" },
    { key: "supplier_confirmed", label: "供应商确认", desc: "等待供应商确认" },
    { key: "both_confirmed", label: "对账完成", desc: "双方已确认对账" },
    { key: "invoiced", label: "已开票", desc: "已登记开票信息" },
    { key: "payment_partial", label: "回款中", desc: "部分款项已回款" },
    { key: "payment_done", label: "已结清", desc: "全部款项已结清" },
  ];

  const isDisputed = settlement.status === "disputed";

  let currentStepIndex = statusSteps.findIndex(
    (s) => s.key === settlement.status
  );
  if (currentStepIndex === -1) {
    currentStepIndex = 0;
  }

  const getInvoiceStatus = (inv) => {
    if (!inv.invoice_amount) return { text: "未开票", color: "pending" };
    if (!inv.payment_amount || inv.payment_amount < inv.invoice_amount) {
      const ratio = inv.payment_amount
        ? (inv.payment_amount / inv.invoice_amount) * 100
        : 0;
      if (ratio === 0) return { text: "待回款", color: "accepted" };
      return { text: `回款中 ${ratio.toFixed(0)}%`, color: "pending" };
    }
    return { text: "已结清", color: "qualified" };
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <button className="btn btn-default btn-sm" onClick={() => navigate(-1)}>
          ← 返回
        </button>
        <h2 className="page-title" style={{ margin: 0 }}>
          对账单 {settlement.settlement_no}
        </h2>
        <span className={`status-tag status-${settlement.status}`}>
          {settlement.status_label}
        </span>
      </div>

      <div className="card">
        <div className="card-title">结算进度</div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          {statusSteps.map((step, index) => {
            const isDone = index < currentStepIndex;
            const isCurrent = index === currentStepIndex;
            const stepActive = isDone || isCurrent;
            return (
              <div
                key={step.key}
                style={{
                  textAlign: "center",
                  flex: 1,
                  position: "relative",
                }}
              >
                <div
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "50%",
                    background: stepActive ? "#2563eb" : "#e5e7eb",
                    color: stepActive ? "white" : "#9ca3af",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 8px",
                    fontWeight: 600,
                  }}
                >
                  {index + 1}
                </div>
                <div style={{ fontSize: "14px", fontWeight: 500 }}>
                  {step.label}
                </div>
                <div style={{ fontSize: "12px", color: "#9ca3af" }}>
                  {step.desc}
                </div>
                {index < statusSteps.length - 1 && (
                  <div
                    style={{
                      position: "absolute",
                      top: "20px",
                      left: "calc(50% + 20px)",
                      right: "calc(-50% + 20px)",
                      height: "2px",
                      background:
                        index < currentStepIndex ? "#2563eb" : "#e5e7eb",
                      zIndex: 0,
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
        {isDisputed && (
          <div
            style={{
              marginTop: "16px",
              padding: "12px 16px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: "#ef4444",
                color: "white",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 600,
              }}
            >
              !
            </div>
            <div>
              <div style={{ fontWeight: 600, color: "#b91c1c" }}>存在异议</div>
              <div style={{ fontSize: "13px", color: "#dc2626" }}>
                异议原因：{settlement.dispute_reason || "未填写"}
              </div>
            </div>
          </div>
        )}
      </div>

      <div
        className="stats-grid"
        style={{
          gridTemplateColumns: "repeat(4, 1fr)",
          marginTop: "16px",
          marginBottom: "16px",
        }}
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
        <div
          className="stat-card"
          style={{ background: "#fef2f2" }}
        >
          <div className="label" style={{ color: "#dc2626" }}>
            未结金额
          </div>
          <div className="value" style={{ color: "#dc2626" }}>
            ¥{summary.unpaid_amount.toFixed(2)}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">基本信息</div>
        <div className="detail-grid">
          <div className="detail-item">
            <div className="label">关联需求</div>
            <div className="value">
              {settlement.requirement_id
                ? `#${settlement.requirement_id}`
                : "-"}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">供应商</div>
            <div className="value">{settlement.supplier_name || "-"}</div>
          </div>
          <div className="detail-item">
            <div className="label">零部件名称</div>
            <div className="value">{settlement.part_name || "-"}</div>
          </div>
          <div className="detail-item">
            <div className="label">型号规格</div>
            <div className="value">{settlement.part_model || "-"}</div>
          </div>
          <div className="detail-item">
            <div className="label">质检合格数量</div>
            <div className="value">
              {settlement.qualified_quantity ?? "-"}{" "}
              {settlement.unit || ""}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">单价</div>
            <div className="value">
              {settlement.unit_price != null
                ? `¥${settlement.unit_price.toFixed(2)}`
                : "-"}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">总金额</div>
            <div className="value">
              {settlement.total_amount != null
                ? `¥${settlement.total_amount.toFixed(2)}`
                : "-"}
            </div>
          </div>
          <div className="detail-item">
            <div className="label">对账周期</div>
            <div className="value">
              {settlement.period_start && settlement.period_end
                ? `${settlement.period_start} ~ ${settlement.period_end}`
                : "-"}
            </div>
          </div>
        </div>

        {settlement.factory_remark && (
          <div className="detail-item" style={{ marginTop: "12px" }}>
            <div className="label">整机厂备注</div>
            <div className="value">{settlement.factory_remark}</div>
          </div>
        )}
        {settlement.supplier_remark && (
          <div className="detail-item" style={{ marginTop: "12px" }}>
            <div className="label">供应商备注</div>
            <div className="value">{settlement.supplier_remark}</div>
          </div>
        )}
        {settlement.dispute_reason && (
          <div
            className="detail-item"
            style={{
              marginTop: "12px",
              padding: "12px",
              background: "#fef2f2",
              borderRadius: "8px",
            }}
          >
            <div className="label" style={{ color: "#dc2626" }}>
              异议原因
            </div>
            <div className="value" style={{ color: "#b91c1c" }}>
              {settlement.dispute_reason}
            </div>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: "16px" }}>
        <div className="card-title">流转记录</div>
        <div style={{ position: "relative", paddingLeft: "32px" }}>
          <div
            style={{
              position: "absolute",
              left: "11px",
              top: "8px",
              bottom: "8px",
              width: "2px",
              background: "#e5e7eb",
            }}
          />
          {flows && flows.length > 0 ? (
            flows.map((flow, index) => (
              <div
                key={flow.id || index}
                style={{
                  position: "relative",
                  paddingBottom: index < flows.length - 1 ? "20px" : "0",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: "-27px",
                    top: "2px",
                    width: "16px",
                    height: "16px",
                    borderRadius: "50%",
                    background: "#2563eb",
                    border: "3px solid white",
                    boxShadow: "0 0 0 2px #bfdbfe",
                  }}
                />
                <div
                  style={{
                    padding: "12px 16px",
                    background: "#f9fafb",
                    borderRadius: "8px",
                    border: "1px solid #e5e7eb",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "8px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span
                        style={{
                          fontWeight: 600,
                          color: "#1f2937",
                          fontSize: "14px",
                        }}
                      >
                        {flow.action_label}
                      </span>
                      <span
                        style={{
                          fontSize: "12px",
                          color: "#6b7280",
                          background: "white",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          border: "1px solid #e5e7eb",
                        }}
                      >
                        {flow.operator_label}
                      </span>
                    </div>
                    <span style={{ fontSize: "12px", color: "#9ca3af" }}>
                      {flow.created_at}
                    </span>
                  </div>
                  {flow.remark && (
                    <div
                      style={{
                        fontSize: "13px",
                        color: "#4b5563",
                        lineHeight: 1.6,
                      }}
                    >
                      {flow.remark}
                    </div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state">暂无流转记录</div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: "16px" }}>
        <div className="card-title">开票回款记录</div>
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
            {invoices && invoices.length > 0 ? (
              invoices.map((inv) => {
                const status = getInvoiceStatus(inv);
                return (
                  <tr key={inv.id}>
                    <td>{inv.invoice_no || "-"}</td>
                    <td>{inv.invoice_date || "-"}</td>
                    <td>
                      {inv.invoice_amount != null
                        ? `¥${inv.invoice_amount.toFixed(2)}`
                        : "-"}
                    </td>
                    <td>{inv.payment_date || "-"}</td>
                    <td>
                      {inv.payment_amount != null
                        ? `¥${inv.payment_amount.toFixed(2)}`
                        : "-"}
                    </td>
                    <td>
                      <span className={`status-tag status-${status.color}`}>
                        {status.text}
                      </span>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="6" className="empty-state">
                  暂无开票回款记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          marginTop: "20px",
          padding: "16px",
          background: "#f9fafb",
          borderRadius: "12px",
          border: "1px solid #e5e7eb",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            marginBottom: "12px",
            fontSize: "15px",
            color: "#1f2937",
          }}
        >
          操作
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {(settlement.status === "pending" ||
            settlement.status === "supplier_confirmed") && (
            <button
              className="btn btn-success"
              onClick={openConfirmModal}
            >
              整机厂确认
            </button>
          )}
          {settlement.status === "disputed" && (
            <button
              className="btn btn-warning"
              onClick={openResolveModal}
            >
              解决异议
            </button>
          )}
          {(settlement.status === "both_confirmed" ||
            settlement.status === "invoiced" ||
            settlement.status === "payment_partial") && (
            <button
              className="btn btn-primary"
              onClick={openInvoiceModal}
            >
              登记开票
            </button>
          )}
          {(settlement.status === "invoiced" ||
            settlement.status === "payment_partial") && (
            <button
              className="btn btn-success"
              onClick={openPaymentModal}
            >
              登记回款
            </button>
          )}
          {settlement.status !== "payment_done" &&
            settlement.status !== "disputed" && (
              <button
                className="btn btn-default"
                onClick={openDisputeModal}
                style={{
                  color: "#dc2626",
                  borderColor: "#fecaca",
                  background: "#fef2f2",
                }}
              >
                发起异议
              </button>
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
              <h3>整机厂确认对账</h3>
              <button
                className="modal-close"
                onClick={() => setShowConfirmModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleFactoryConfirm}>
              <div className="form-group">
                <label>备注</label>
                <textarea
                  value={confirmForm.remark}
                  onChange={(e) =>
                    setConfirmForm({ remark: e.target.value })
                  }
                  placeholder="请输入确认备注（可选）"
                  rows={4}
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
              <h3>发起异议</h3>
              <button
                className="modal-close"
                onClick={() => setShowDisputeModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleDispute}>
              <div className="form-group">
                <label>
                  异议原因 <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <textarea
                  value={disputeForm.reason}
                  onChange={(e) =>
                    setDisputeForm({ reason: e.target.value })
                  }
                  placeholder="请详细描述异议原因..."
                  rows={4}
                  required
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
                <button
                  type="submit"
                  className="btn"
                  style={{
                    background: "#ef4444",
                    color: "white",
                  }}
                >
                  确认发起异议
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showResolveModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowResolveModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>解决异议</h3>
              <button
                className="modal-close"
                onClick={() => setShowResolveModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleResolve}>
              <div className="form-group">
                <label>
                  解决说明 <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <textarea
                  value={resolveForm.remark}
                  onChange={(e) =>
                    setResolveForm({ remark: e.target.value })
                  }
                  placeholder="请描述异议解决情况..."
                  rows={4}
                  required
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowResolveModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-warning">
                  确认解决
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
              <h3>登记开票</h3>
              <button
                className="modal-close"
                onClick={() => setShowInvoiceModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleInvoice}>
              <div className="form-row">
                <div className="form-group">
                  <label>
                    发票号 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.invoice_no}
                    onChange={(e) =>
                      setInvoiceForm({
                        ...invoiceForm,
                        invoice_no: e.target.value,
                      })
                    }
                    placeholder="请输入发票号"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>
                    开票日期 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="date"
                    value={invoiceForm.invoice_date}
                    onChange={(e) =>
                      setInvoiceForm({
                        ...invoiceForm,
                        invoice_date: e.target.value,
                      })
                    }
                    required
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
                  min="0"
                  value={invoiceForm.invoice_amount}
                  onChange={(e) =>
                    setInvoiceForm({
                      ...invoiceForm,
                      invoice_amount: e.target.value,
                    })
                  }
                  placeholder="请输入开票金额"
                  required
                />
              </div>
              <div className="form-group">
                <label>备注</label>
                <textarea
                  value={invoiceForm.remark}
                  onChange={(e) =>
                    setInvoiceForm({ ...invoiceForm, remark: e.target.value })
                  }
                  placeholder="请输入备注（可选）"
                  rows={3}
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

      {showPaymentModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowPaymentModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>登记回款</h3>
              <button
                className="modal-close"
                onClick={() => setShowPaymentModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handlePayment}>
              <div className="form-row">
                <div className="form-group">
                  <label>
                    回款日期 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="date"
                    value={paymentForm.payment_date}
                    onChange={(e) =>
                      setPaymentForm({
                        ...paymentForm,
                        payment_date: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label>
                    回款金额 <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paymentForm.payment_amount}
                    onChange={(e) =>
                      setPaymentForm({
                        ...paymentForm,
                        payment_amount: e.target.value,
                      })
                    }
                    placeholder="请输入回款金额"
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>对应发票</label>
                <select
                  value={paymentForm.invoice_id}
                  onChange={(e) =>
                    setPaymentForm({
                      ...paymentForm,
                      invoice_id: e.target.value,
                    })
                  }
                >
                  <option value="">请选择对应发票（可选）</option>
                  {invoices &&
                    invoices.filter((i) => i.invoice_no).map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_no} - ¥
                        {(inv.invoice_amount || 0).toFixed(2)}
                        {inv.payment_amount < inv.invoice_amount
                          ? ` (待回款 ¥${(inv.invoice_amount - (inv.payment_amount || 0)).toFixed(2)})`
                          : " (已结清)"}
                      </option>
                    ))}
                </select>
              </div>
              <div className="form-group">
                <label>备注</label>
                <textarea
                  value={paymentForm.remark}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, remark: e.target.value })
                  }
                  placeholder="请输入备注（可选）"
                  rows={3}
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowPaymentModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-success">
                  提交回款
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default FactorySettlementDetail;

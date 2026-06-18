import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

function FactorySettlements() {
  const navigate = useNavigate();
  const [settlements, setSettlements] = useState([]);
  const [stats, setStats] = useState(null);
  const [monthlyStats, setMonthlyStats] = useState([]);
  const [readySettlements, setReadySettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [suppliers, setSuppliers] = useState([]);

  const statusMap = {
    pending: { label: "待对账", color: "gray" },
    factory_confirmed: { label: "厂方已确认", color: "blue" },
    supplier_confirmed: { label: "供方已确认", color: "blue" },
    both_confirmed: { label: "双方已确认", color: "purple" },
    disputed: { label: "有异议", color: "red" },
    invoiced: { label: "已开票", color: "orange" },
    payment_partial: { label: "部分回款", color: "green" },
    payment_done: { label: "已结清", color: "darkgreen" },
  };

  useEffect(() => {
    loadAllData();
  }, [statusFilter, supplierFilter]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [settlementsData, statsData, monthlyData, suppliersData] =
        await Promise.all([
          api.getSettlements({
            factory_id: 1,
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(supplierFilter ? { supplier_id: supplierFilter } : {}),
          }),
          api.getSettlementStats({ factory_id: 1 }),
          api.getSettlementStats({ factory_id: 1 }),
          api.getSuppliers(),
        ]);
      setSettlements(settlementsData || []);
      setSuppliers(suppliersData || []);
      setMonthlyStats((monthlyData && monthlyData.list) || []);
      const list = settlementsData || [];
      const totals = (statsData && statsData.totals) || {};
      setStats({
        total_amount:
          totals.total_settlement !== undefined
            ? totals.total_settlement
            : list.reduce((sum, s) => sum + (s.total_amount || 0), 0),
        paid_amount:
          totals.total_paid !== undefined
            ? totals.total_paid
            : list.reduce((sum, s) => sum + (s.paid_amount || 0), 0),
        unpaid_amount:
          totals.total_unpaid !== undefined
            ? totals.total_unpaid
            : list.reduce((sum, s) => sum + (s.unpaid_amount || 0), 0),
        disputed_count: list.filter((s) => s.status === "disputed").length,
      });
    } catch (e) {
      console.error("加载数据失败", e);
      setStats({
        total_amount: 0,
        paid_amount: 0,
        unpaid_amount: 0,
        disputed_count: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  const openGenerateModal = async () => {
    try {
      const data = await api.getReadySettlements(1);
      setReadySettlements(data || []);
      setShowGenerateModal(true);
    } catch (e) {
      console.error("加载可生成对账列表失败", e);
      alert("加载失败");
    }
  };

  const handleGenerate = async (item) => {
    if (!confirm(`确定要生成对账单吗？`)) return;
    try {
      await api.generateSettlement({
        factory_id: 1,
        requirement_id: item.requirement_id,
        quotation_id: item.quotation_id,
        supplier_id: item.supplier_id,
      });
      alert("对账单生成成功！");
      loadAllData();
      setReadySettlements((prev) =>
        prev.filter(
          (r) =>
            !(
              r.requirement_id === item.requirement_id &&
              r.quotation_id === item.quotation_id
            ),
        ),
      );
    } catch (e) {
      console.error("生成对账单失败", e);
      alert("生成失败");
    }
  };

  const getStatusTagClass = (status) => {
    const colorMap = {
      pending: "pending",
      factory_confirmed: "accepted",
      supplier_confirmed: "accepted",
      both_confirmed: "qualified",
      disputed: "unqualified",
      invoiced: "pending",
      payment_partial: "qualified",
      payment_done: "completed",
    };
    return `status-tag status-${colorMap[status] || "pending"}`;
  };

  const getStatusColorStyle = (status) => {
    const colorStyleMap = {
      pending: {
        background: "#f3f4f6",
        color: "#6b7280",
        borderColor: "#d1d5db",
      },
      factory_confirmed: {
        background: "#dbeafe",
        color: "#1d4ed8",
        borderColor: "#93c5fd",
      },
      supplier_confirmed: {
        background: "#dbeafe",
        color: "#1d4ed8",
        borderColor: "#93c5fd",
      },
      both_confirmed: {
        background: "#f3e8ff",
        color: "#7e22ce",
        borderColor: "#c4b5fd",
      },
      disputed: {
        background: "#fee2e2",
        color: "#dc2626",
        borderColor: "#fca5a5",
      },
      invoiced: {
        background: "#ffedd5",
        color: "#ea580c",
        borderColor: "#fdba74",
      },
      payment_partial: {
        background: "#dcfce7",
        color: "#16a34a",
        borderColor: "#86efac",
      },
      payment_done: {
        background: "#15803d",
        color: "#ffffff",
        borderColor: "#15803d",
      },
    };
    return colorStyleMap[status] || colorStyleMap.pending;
  };

  if (loading) {
    return <div className="card">加载中...</div>;
  }

  return (
    <div>
      <h2 className="page-title">对账结算管理</h2>

      <div className="stats-grid">
        <div className="stat-card blue">
          <div className="label">应结金额</div>
          <div className="value">¥{(stats?.total_amount || 0).toFixed(2)}</div>
        </div>
        <div className="stat-card green">
          <div className="label">已结金额</div>
          <div className="value">¥{(stats?.paid_amount || 0).toFixed(2)}</div>
        </div>
        <div className="stat-card orange">
          <div className="label">未结金额</div>
          <div className="value">¥{(stats?.unpaid_amount || 0).toFixed(2)}</div>
        </div>
        <div className="stat-card purple">
          <div className="label">异议单数</div>
          <div className="value">{stats?.disputed_count || 0}</div>
        </div>
      </div>

      <div
        className="card"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <label style={{ fontSize: "13px", color: "#6b7280" }}>状态：</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: "6px 10px",
              border: "1px solid #d1d5db",
              borderRadius: "6px",
              fontSize: "13px",
            }}
          >
            <option value="">全部状态</option>
            {Object.entries(statusMap).map(([key, val]) => (
              <option key={key} value={key}>
                {val.label}
              </option>
            ))}
          </select>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <label style={{ fontSize: "13px", color: "#6b7280" }}>供应商：</label>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            style={{
              padding: "6px 10px",
              border: "1px solid #d1d5db",
              borderRadius: "6px",
              fontSize: "13px",
            }}
          >
            <option value="">全部供应商</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }} />
        <button
          className="btn btn-default btn-sm"
          onClick={() => loadAllData()}
        >
          🔄 刷新
        </button>
        <button className="btn btn-primary" onClick={openGenerateModal}>
          + 生成对账单
        </button>
      </div>

      <div className="card">
        <div className="card-title">对账单列表</div>
        <table>
          <thead>
            <tr>
              <th>对账单号</th>
              <th>零部件</th>
              <th>供应商</th>
              <th>合格数量</th>
              <th>单价</th>
              <th>结算金额</th>
              <th>状态</th>
              <th>已开票</th>
              <th>已回款</th>
              <th>未结</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {settlements.map((s) => {
              const unpaid = (s.amount || 0) - (s.paid_amount || 0);
              return (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>
                    #{s.settlement_no || s.id}
                  </td>
                  <td>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>
                        {s.part_name || "-"}
                      </span>
                      <span style={{ fontSize: "12px", color: "#6b7280" }}>
                        {s.part_model || ""}
                      </span>
                    </div>
                  </td>
                  <td>{s.supplier_name || "-"}</td>
                  <td>{s.qualified_quantity || s.quantity || 0}</td>
                  <td>¥{(s.unit_price || 0).toFixed(2)}</td>
                  <td style={{ fontWeight: 600, color: "#2563eb" }}>
                    ¥{(s.amount || 0).toFixed(2)}
                  </td>
                  <td>
                    <span
                      className={getStatusTagClass(s.status)}
                      style={getStatusColorStyle(s.status)}
                    >
                      {statusMap[s.status]?.label || s.status}
                    </span>
                  </td>
                  <td>
                    {s.invoiced_amount !== undefined &&
                    s.invoiced_amount !== null
                      ? `¥${s.invoiced_amount.toFixed(2)}`
                      : s.is_invoiced
                        ? "是"
                        : "-"}
                  </td>
                  <td style={{ color: "#16a34a" }}>
                    ¥{(s.paid_amount || 0).toFixed(2)}
                  </td>
                  <td style={{ color: unpaid > 0 ? "#dc2626" : "#6b7280" }}>
                    ¥{unpaid.toFixed(2)}
                  </td>
                  <td>{s.created_at || "-"}</td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/factory/settlements/${s.id}`)}
                    >
                      查看
                    </button>
                  </td>
                </tr>
              );
            })}
            {settlements.length === 0 && (
              <tr>
                <td colSpan="12" className="empty-state">
                  暂无对账单
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="card-title">月度汇总（按供应商）</div>
        <table>
          <thead>
            <tr>
              <th>供应商</th>
              <th>月份</th>
              <th>单据数</th>
              <th>应结金额</th>
              <th>已结金额</th>
              <th>未结金额</th>
            </tr>
          </thead>
          <tbody>
            {monthlyStats.map((item, idx) => (
              <tr key={`${item.supplier_id}-${item.month}-${idx}`}>
                <td style={{ fontWeight: 500 }}>{item.supplier_name || "-"}</td>
                <td>{item.month || "-"}</td>
                <td>{item.count || item.document_count || 0}</td>
                <td style={{ fontWeight: 600 }}>
                  ¥{(item.total_amount || 0).toFixed(2)}
                </td>
                <td style={{ color: "#16a34a" }}>
                  ¥{(item.paid_amount || 0).toFixed(2)}
                </td>
                <td
                  style={{
                    color:
                      (item.unpaid_amount || 0) > 0 ? "#dc2626" : "#6b7280",
                  }}
                >
                  ¥{(item.unpaid_amount || 0).toFixed(2)}
                </td>
              </tr>
            ))}
            {monthlyStats.length === 0 && (
              <tr>
                <td colSpan="6" className="empty-state">
                  暂无汇总数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showGenerateModal && (
        <div
          className="modal-overlay"
          onClick={() => setShowGenerateModal(false)}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "900px", width: "90%" }}
          >
            <div className="modal-header">
              <h3>生成对账单 - 可对账需求列表</h3>
              <button
                className="modal-close"
                onClick={() => setShowGenerateModal(false)}
              >
                ×
              </button>
            </div>
            <div style={{ maxHeight: "60vh", overflowY: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>需求ID</th>
                    <th>零部件</th>
                    <th>供应商</th>
                    <th>合格数量</th>
                    <th>单价</th>
                    <th>可结算金额</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {readySettlements.map((item) => (
                    <tr key={`${item.requirement_id}-${item.quotation_id}`}>
                      <td>#{item.requirement_id}</td>
                      <td>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                          }}
                        >
                          <span style={{ fontWeight: 500 }}>
                            {item.part_name || "-"}
                          </span>
                          <span style={{ fontSize: "12px", color: "#6b7280" }}>
                            {item.part_model || ""}
                          </span>
                        </div>
                      </td>
                      <td>{item.supplier_name || "-"}</td>
                      <td>{item.qualified_quantity || 0}</td>
                      <td>¥{(item.unit_price || 0).toFixed(2)}</td>
                      <td style={{ fontWeight: 600, color: "#2563eb" }}>
                        ¥
                        {(item.settle_amount || item.total_amount || 0).toFixed(
                          2,
                        )}
                      </td>
                      <td>
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => handleGenerate(item)}
                        >
                          生成对账
                        </button>
                      </td>
                    </tr>
                  ))}
                  {readySettlements.length === 0 && (
                    <tr>
                      <td colSpan="7" className="empty-state">
                        暂无可生成对账单的需求
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-default"
                onClick={() => setShowGenerateModal(false)}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FactorySettlements;

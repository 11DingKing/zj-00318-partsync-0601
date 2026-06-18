import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

function SupplierSettlements() {
  const navigate = useNavigate();
  const [supplierId, setSupplierId] = useState(1);
  const [suppliers, setSuppliers] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [monthlyStats, setMonthlyStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchKeyword, setSearchKeyword] = useState("");

  useEffect(() => {
    loadSuppliers();
  }, []);

  useEffect(() => {
    if (supplierId) {
      loadSettlements();
      loadMonthlyStats();
    }
  }, [supplierId, statusFilter]);

  const loadSuppliers = async () => {
    try {
      const data = await api.getSuppliers();
      setSuppliers(data);
    } catch (e) {
      console.error("加载供应商列表失败", e);
    }
  };

  const loadSettlements = async () => {
    setLoading(true);
    try {
      const params = { supplier_id: supplierId };
      if (statusFilter) params.status = statusFilter;
      const data = await api.getSettlements(params);
      setSettlements(data);
    } catch (e) {
      console.error("加载对账单列表失败", e);
    } finally {
      setLoading(false);
    }
  };

  const loadMonthlyStats = async () => {
    try {
      const data = await api.getSettlementStats({ supplier_id: supplierId });
      setMonthlyStats((data && data.list) || []);
    } catch (e) {
      console.error("加载月度统计失败", e);
    }
  };

  const handleSearch = () => {
    loadSettlements();
  };

  const handleRefresh = () => {
    loadSettlements();
    loadMonthlyStats();
  };

  const handleConfirmSettlement = async (id) => {
    if (!confirm("确定要确认对账吗？")) return;
    try {
      await api.supplierConfirmSettlement(id);
      alert("确认对账成功");
      loadSettlements();
      loadMonthlyStats();
    } catch (e) {
      alert("操作失败");
    }
  };

  const getStatusColor = (status) => {
    const map = {
      pending: "pending",
      factory_confirmed: "accepted",
      supplier_confirmed: "accepted",
      both_confirmed: "producing",
      disputed: "unqualified",
      invoiced: "pending",
      payment_partial: "qualified",
      payment_done: "qualified",
    };
    return map[status] || "pending";
  };

  const getStatusBgColor = (status) => {
    const map = {
      pending: "#6b7280",
      factory_confirmed: "#3b82f6",
      supplier_confirmed: "#3b82f6",
      both_confirmed: "#8b5cf6",
      disputed: "#ef4444",
      invoiced: "#f97316",
      payment_partial: "#22c55e",
      payment_done: "#15803d",
    };
    return map[status] || "#6b7280";
  };

  const getStatusLabel = (status) => {
    const map = {
      pending: "待确认",
      factory_confirmed: "整机厂已确认",
      supplier_confirmed: "供应商已确认",
      both_confirmed: "双方已确认",
      disputed: "有异议",
      invoiced: "已开票",
      payment_partial: "部分回款",
      payment_done: "回款完成",
    };
    return map[status] || status;
  };

  const totalSettleable = settlements.reduce((sum, s) => sum + (s.total_amount || 0), 0);
  const totalPaid = settlements.reduce((sum, s) => sum + (s.paid_amount || 0), 0);
  const totalUnpaid = totalSettleable - totalPaid;
  const disputedCount = settlements.filter((s) => s.status === "disputed").length;

  const filteredSettlements = searchKeyword
    ? settlements.filter(
        (s) =>
          (s.settlement_no || "").toLowerCase().includes(searchKeyword.toLowerCase()) ||
          (s.part_name || "").toLowerCase().includes(searchKeyword.toLowerCase()) ||
          (s.factory_name || "").toLowerCase().includes(searchKeyword.toLowerCase())
      )
    : settlements;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "20px",
        }}
      >
        <h2 className="page-title" style={{ margin: 0 }}>
          对账结算
        </h2>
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

      <div className="stats-grid">
        <div className="stat-card blue">
          <div className="label">应结金额</div>
          <div className="value">¥{totalSettleable.toFixed(2)}</div>
        </div>
        <div className="stat-card green">
          <div className="label">已结金额</div>
          <div className="value">¥{totalPaid.toFixed(2)}</div>
        </div>
        <div className="stat-card orange">
          <div className="label">未结金额</div>
          <div className="value">¥{totalUnpaid.toFixed(2)}</div>
        </div>
        <div className="stat-card purple">
          <div className="label">异议单数</div>
          <div className="value">{disputedCount}</div>
        </div>
      </div>

      <div className="filter-bar">
        <span style={{ fontSize: "14px", color: "#6b7280" }}>筛选：</span>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">全部状态</option>
          <option value="pending">待确认</option>
          <option value="factory_confirmed">整机厂已确认</option>
          <option value="supplier_confirmed">供应商已确认</option>
          <option value="both_confirmed">双方已确认</option>
          <option value="disputed">有异议</option>
          <option value="invoiced">已开票</option>
          <option value="payment_partial">部分回款</option>
          <option value="payment_done">回款完成</option>
        </select>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginLeft: "auto" }}>
          <input
            type="text"
            placeholder="搜索对账单号/零部件/整机厂"
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            style={{
              padding: "6px 10px",
              border: "1px solid #d1d5db",
              borderRadius: "6px",
              fontSize: "13px",
              width: "220px",
            }}
          />
          <button className="btn btn-default btn-sm" onClick={handleSearch}>
            搜索
          </button>
          <button className="btn btn-default btn-sm" onClick={handleRefresh}>
            刷新
          </button>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div>加载中...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>对账单号</th>
                <th>零部件名称+型号</th>
                <th>整机厂名</th>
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
              {filteredSettlements.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.settlement_no}</td>
                  <td>
                    <div>{s.part_name}</div>
                    <div style={{ fontSize: "12px", color: "#6b7280" }}>
                      {s.part_model}
                    </div>
                  </td>
                  <td>{s.factory_name}</td>
                  <td>{s.qualified_quantity || 0}</td>
                  <td>¥{(s.unit_price || 0).toFixed(2)}</td>
                  <td style={{ fontWeight: 600, color: "#ea580c" }}>
                    ¥{(s.total_amount || 0).toFixed(2)}
                  </td>
                  <td>
                    <span
                      className="status-tag"
                      style={{
                        backgroundColor: `${getStatusBgColor(s.status)}20`,
                        color: getStatusBgColor(s.status),
                        border: `1px solid ${getStatusBgColor(s.status)}40`,
                      }}
                    >
                      {getStatusLabel(s.status)}
                    </span>
                  </td>
                  <td>
                    {s.invoiced_amount > 0 ? (
                      <span style={{ color: "#2563eb", fontWeight: 500 }}>
                        ¥{(s.invoiced_amount || 0).toFixed(2)}
                      </span>
                    ) : (
                      <span style={{ color: "#9ca3af" }}>-</span>
                    )}
                  </td>
                  <td>
                    {s.paid_amount > 0 ? (
                      <span style={{ color: "#22c55e", fontWeight: 500 }}>
                        ¥{(s.paid_amount || 0).toFixed(2)}
                      </span>
                    ) : (
                      <span style={{ color: "#9ca3af" }}>-</span>
                    )}
                  </td>
                  <td>
                    {((s.total_amount || 0) - (s.paid_amount || 0)) > 0 ? (
                      <span style={{ color: "#f97316", fontWeight: 500 }}>
                        ¥{((s.total_amount || 0) - (s.paid_amount || 0)).toFixed(2)}
                      </span>
                    ) : (
                      <span style={{ color: "#22c55e" }}>¥0.00</span>
                    )}
                  </td>
                  <td style={{ fontSize: "12px", color: "#6b7280" }}>
                    {s.created_at?.split("T")[0]}
                  </td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/supplier/settlements/${s.id}`)}
                    >
                      查看
                    </button>
                    {(s.status === "pending" || s.status === "factory_confirmed") && (
                      <button
                        className="btn btn-success btn-sm"
                        style={{ marginLeft: "8px" }}
                        onClick={() => handleConfirmSettlement(s.id)}
                      >
                        确认对账
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredSettlements.length === 0 && (
                <tr>
                  <td colSpan="12" className="empty-state">
                    暂无对账单
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div className="card-title">月度结算统计</div>
        <table>
          <thead>
            <tr>
              <th>月份</th>
              <th>单数</th>
              <th>应结金额</th>
              <th>已结金额</th>
              <th>未结金额</th>
              <th>回款进度</th>
            </tr>
          </thead>
          <tbody>
            {monthlyStats.map((m, idx) => {
              const progress = m.total_settlement > 0
                ? Math.min(100, Math.round((m.total_paid / m.total_settlement) * 100))
                : 0;
              return (
                <tr key={idx}>
                  <td style={{ fontWeight: 600 }}>{m.month}</td>
                  <td>{m.count} 单</td>
                  <td>¥{(m.total_settlement || 0).toFixed(2)}</td>
                  <td style={{ color: "#22c55e", fontWeight: 500 }}>
                    ¥{(m.total_paid || 0).toFixed(2)}
                  </td>
                  <td style={{ color: "#f97316", fontWeight: 500 }}>
                    ¥{((m.total_settlement || 0) - (m.total_paid || 0)).toFixed(2)}
                  </td>
                  <td style={{ minWidth: "180px" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          height: "8px",
                          backgroundColor: "#e5e7eb",
                          borderRadius: "4px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${progress}%`,
                            height: "100%",
                            backgroundColor:
                              progress === 100
                                ? "#22c55e"
                                : progress >= 60
                                ? "#3b82f6"
                                : progress >= 30
                                ? "#f59e0b"
                                : "#ef4444",
                            borderRadius: "4px",
                            transition: "width 0.3s",
                          }}
                        />
                      </div>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          minWidth: "40px",
                          color:
                            progress === 100
                              ? "#22c55e"
                              : progress >= 60
                              ? "#3b82f6"
                              : progress >= 30
                              ? "#f59e0b"
                              : "#ef4444",
                        }}
                      >
                        {progress}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {monthlyStats.length === 0 && (
              <tr>
                <td colSpan="6" className="empty-state">
                  暂无月度统计数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default SupplierSettlements;

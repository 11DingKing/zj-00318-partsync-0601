import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

function SupplierDashboard() {
  const navigate = useNavigate();
  const [supplierId, setSupplierId] = useState(1);
  const [suppliers, setSuppliers] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSuppliers();
  }, []);

  useEffect(() => {
    if (supplierId) {
      loadDashboard();
    }
  }, [supplierId]);

  const loadSuppliers = async () => {
    try {
      const data = await api.getSuppliers();
      setSuppliers(data);
    } catch (e) {
      console.error("加载供应商列表失败", e);
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const data = await api.getSupplierDashboard(supplierId);
      setDashboard(data);
    } catch (e) {
      console.error("加载仪表盘数据失败", e);
    } finally {
      setLoading(false);
    }
  };

  const getStatusLabel = (status) => {
    const map = {
      pending: "待确认",
      accepted: "已接单",
      producing: "排产中",
      rejected: "已拒绝",
    };
    return map[status] || status;
  };

  const currentSupplier = suppliers.find((s) => s.id === supplierId);

  const getCreditLevelLabel = (level) => {
    const map = {
      good: { text: "信用良好", color: "green" },
      restricted: { text: "信用受限", color: "red" },
      unrated: { text: "暂无评分", color: "gray" },
    };
    return map[level] || { text: level, color: "gray" };
  };

  const renderStars = (score, size = 14) => {
    return (
      <span
        style={{ display: "inline-flex", gap: "2px", alignItems: "center" }}
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            style={{
              color: i <= Math.round(score) ? "#f59e0b" : "#e5e7eb",
              fontSize: `${size}px`,
            }}
          >
            ★
          </span>
        ))}
      </span>
    );
  };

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
          供应商工作台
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

      {loading ? (
        <div className="card">加载中...</div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card blue">
              <div className="label">报价总数</div>
              <div className="value">{dashboard?.total_quotations || 0}</div>
            </div>
            <div className="stat-card green">
              <div className="label">进行中订单</div>
              <div className="value">{dashboard?.active_orders || 0}</div>
            </div>
            <div className="stat-card purple">
              <div className="label">累计发货数量</div>
              <div className="value">{dashboard?.total_shipments || 0}</div>
            </div>
            <div className="stat-card orange">
              <div className="label">待确认报价</div>
              <div className="value">
                {(dashboard?.status_stats || []).find(
                  (s) => s.status === "pending",
                )?.cnt || 0}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">我的信用分</div>
            {currentSupplier ? (
              <div
                style={{ display: "flex", gap: "24px", alignItems: "center" }}
              >
                <div
                  style={{
                    textAlign: "center",
                    padding: "20px",
                    background: "#eff6ff",
                    borderRadius: "12px",
                    minWidth: "140px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#1e40af",
                      marginBottom: "8px",
                    }}
                  >
                    综合信用分
                  </div>
                  <div
                    style={{
                      fontSize: "36px",
                      fontWeight: 700,
                      color: "#2563eb",
                    }}
                  >
                    {currentSupplier.credit_score > 0
                      ? currentSupplier.credit_score
                      : "-"}
                  </div>
                  <div style={{ marginTop: "8px" }}>
                    <span
                      className={`status-tag status-${getCreditLevelLabel(currentSupplier.credit_level).color === "green" ? "qualified" : getCreditLevelLabel(currentSupplier.credit_level).color === "red" ? "unqualified" : "pending"}`}
                    >
                      {getCreditLevelLabel(currentSupplier.credit_level).text}
                    </span>
                  </div>
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "16px",
                    }}
                  >
                    <div
                      style={{
                        textAlign: "center",
                        padding: "12px",
                        background: "#fafafa",
                        borderRadius: "8px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#6b7280",
                          marginBottom: "6px",
                        }}
                      >
                        交付准时
                      </div>
                      <div style={{ marginBottom: "4px" }}>
                        {renderStars(currentSupplier.avg_delivery_score || 0)}
                      </div>
                      <div
                        style={{
                          fontSize: "16px",
                          fontWeight: 600,
                          color: "#1f2937",
                        }}
                      >
                        {currentSupplier.avg_delivery_score?.toFixed(1) || "-"}
                      </div>
                    </div>
                    <div
                      style={{
                        textAlign: "center",
                        padding: "12px",
                        background: "#fafafa",
                        borderRadius: "8px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#6b7280",
                          marginBottom: "6px",
                        }}
                      >
                        质检质量
                      </div>
                      <div style={{ marginBottom: "4px" }}>
                        {renderStars(currentSupplier.avg_quality_score || 0)}
                      </div>
                      <div
                        style={{
                          fontSize: "16px",
                          fontWeight: 600,
                          color: "#1f2937",
                        }}
                      >
                        {currentSupplier.avg_quality_score?.toFixed(1) || "-"}
                      </div>
                    </div>
                    <div
                      style={{
                        textAlign: "center",
                        padding: "12px",
                        background: "#fafafa",
                        borderRadius: "8px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#6b7280",
                          marginBottom: "6px",
                        }}
                      >
                        响应速度
                      </div>
                      <div style={{ marginBottom: "4px" }}>
                        {renderStars(currentSupplier.avg_response_score || 0)}
                      </div>
                      <div
                        style={{
                          fontSize: "16px",
                          fontWeight: 600,
                          color: "#1f2937",
                        }}
                      >
                        {currentSupplier.avg_response_score?.toFixed(1) || "-"}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      marginTop: "12px",
                      fontSize: "13px",
                      color: "#6b7280",
                      textAlign: "right",
                    }}
                  >
                    共 {currentSupplier.evaluation_count || 0} 次评价
                  </div>
                </div>
              </div>
            ) : (
              <div className="empty-state">加载中...</div>
            )}
          </div>

          <div className="card">
            <div className="card-title">报价状态分布</div>
            <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
              {(dashboard?.status_stats || []).map((s) => (
                <div
                  key={s.status}
                  style={{ display: "flex", alignItems: "center", gap: "8px" }}
                >
                  <span
                    className={`status-tag status-${s.status === "accepted" ? "accepted" : s.status === "rejected" ? "unqualified" : s.status === "producing" ? "producing" : "pending"}`}
                  >
                    {getStatusLabel(s.status)}
                  </span>
                  <span style={{ fontWeight: 600 }}>{s.cnt} 条</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-title">分类发货统计</div>
            <table>
              <thead>
                <tr>
                  <th>零部件类别</th>
                  <th>订单数</th>
                  <th>发货数量</th>
                </tr>
              </thead>
              <tbody>
                {(dashboard?.category_stats || []).map((cat) => (
                  <tr key={cat.category}>
                    <td>{cat.category}</td>
                    <td>{cat.cnt} 单</td>
                    <td>{cat.shipped_qty}</td>
                  </tr>
                ))}
                {(dashboard?.category_stats || []).length === 0 && (
                  <tr>
                    <td colSpan="3" className="empty-state">
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="card">
            <div className="card-title">最近发货</div>
            <table>
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>零部件名称</th>
                  <th>型号</th>
                  <th>数量</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {(dashboard?.recent_shipments || []).map((s) => (
                  <tr key={s.id}>
                    <td>{s.batch_no}</td>
                    <td>{s.part_name}</td>
                    <td>{s.part_model}</td>
                    <td>{s.quantity}</td>
                    <td>
                      <span className={`status-tag status-${s.status}`}>
                        {s.status === "shipped"
                          ? "已发货"
                          : s.status === "transit"
                            ? "运输中"
                            : s.status === "delivered"
                              ? "已送达"
                              : s.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {(dashboard?.recent_shipments || []).length === 0 && (
                  <tr>
                    <td colSpan="5" className="empty-state">
                      暂无发货记录
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <button
              className="btn btn-primary"
              onClick={() => navigate("/supplier/requirements")}
            >
              查看采购需求 →
            </button>
            <button
              className="btn btn-success"
              onClick={() => navigate("/supplier/orders")}
            >
              我的订单 →
            </button>
            <button
              className="btn btn-warning"
              onClick={() => navigate("/supplier/evaluations")}
            >
              ⭐ 履约评价
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default SupplierDashboard;

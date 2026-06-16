import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

function FactoryDashboard() {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const data = await api.getFactoryDashboard(1);
      setDashboard(data);
    } catch (e) {
      console.error("加载仪表盘数据失败", e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="card">加载中...</div>;
  }

  const statusMap = {
    pending: { label: "等响应", color: "orange" },
    accepted: { label: "已接单", color: "blue" },
    producing: { label: "排产中", color: "purple" },
    partial: { label: "部分到货", color: "green" },
    completed: { label: "全部完成", color: "green" },
  };

  return (
    <div>
      <h2 className="page-title">整机厂工作台</h2>

      <div className="stats-grid">
        <div className="stat-card blue">
          <div className="label">采购需求总数</div>
          <div className="value">{dashboard.total_requirements}</div>
        </div>
        <div className="stat-card green">
          <div className="label">累计到货数量</div>
          <div className="value">{dashboard.total_shipments}</div>
        </div>
        <div className="stat-card purple">
          <div className="label">质检合格数量</div>
          <div className="value">{dashboard.total_qualified}</div>
        </div>
        <div className="stat-card orange">
          <div className="label">进行中需求</div>
          <div className="value">
            {(dashboard.status_stats || [])
              .filter((s) =>
                ["pending", "accepted", "producing", "partial"].includes(
                  s.status,
                ),
              )
              .reduce((sum, s) => sum + s.cnt, 0)}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">需求状态分布</div>
        <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
          {(dashboard.status_stats || []).map((s) => (
            <div
              key={s.status}
              style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
              <span className={`status-tag status-${s.status}`}>{s.label}</span>
              <span style={{ fontWeight: 600 }}>{s.cnt} 条</span>
            </div>
          ))}
          {(dashboard.status_stats || []).length === 0 && (
            <div className="empty-state">暂无数据</div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">零部件分类统计</div>
        <table>
          <thead>
            <tr>
              <th>零部件类别</th>
              <th>需求数量</th>
              <th>需求总数（台/个/片）</th>
            </tr>
          </thead>
          <tbody>
            {(dashboard.category_stats || []).map((cat) => (
              <tr key={cat.category}>
                <td>{cat.category}</td>
                <td>{cat.cnt} 条</td>
                <td>{cat.total_qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
        <button
          className="btn btn-primary"
          onClick={() => navigate("/factory/requirements")}
        >
          查看全部需求 →
        </button>
        <button
          className="btn btn-success"
          onClick={() => navigate("/factory/requirements")}
        >
          + 发布新需求
        </button>
        <button
          className="btn btn-warning"
          onClick={() => navigate("/factory/suppliers")}
        >
          🏆 供应商信用榜
        </button>
      </div>
    </div>
  );
}

export default FactoryDashboard;

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";

function FactoryRequirements() {
  const navigate = useNavigate();
  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    part_name: "",
    part_model: "",
    category: "减速器",
    quantity: "",
    unit: "台",
    delivery_date: "",
    description: "",
  });

  useEffect(() => {
    loadRequirements();
  }, [statusFilter, categoryFilter]);

  const loadRequirements = async () => {
    setLoading(true);
    try {
      const params = { factory_id: 1 };
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      const data = await api.getRequirements(params);
      setRequirements(data);
    } catch (e) {
      console.error("加载需求列表失败", e);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      !formData.part_name ||
      !formData.part_model ||
      !formData.quantity ||
      !formData.delivery_date
    ) {
      alert("请填写完整信息");
      return;
    }
    try {
      await api.createRequirement({
        factory_id: 1,
        ...formData,
        quantity: parseInt(formData.quantity),
      });
      setShowModal(false);
      setFormData({
        part_name: "",
        part_model: "",
        category: "减速器",
        quantity: "",
        unit: "台",
        delivery_date: "",
        description: "",
      });
      loadRequirements();
    } catch (e) {
      alert("发布失败");
    }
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
          采购需求管理
        </h2>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          + 发布新需求
        </button>
      </div>

      <div className="filter-bar">
        <span style={{ fontSize: "14px", color: "#6b7280" }}>筛选：</span>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">全部状态</option>
          <option value="pending">等响应</option>
          <option value="accepted">已接单</option>
          <option value="producing">排产中</option>
          <option value="partial">部分到货</option>
          <option value="completed">全部完成</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">全部分类</option>
          <option value="减速器">减速器</option>
          <option value="伺服电机">伺服电机</option>
          <option value="传感器">传感器</option>
          <option value="芯片">芯片</option>
        </select>
      </div>

      <div className="card">
        {loading ? (
          <div>加载中...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>零部件名称</th>
                <th>型号</th>
                <th>分类</th>
                <th>数量</th>
                <th>交货日期</th>
                <th>状态</th>
                <th>报价数</th>
                <th>已发货</th>
                <th>已到货</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {requirements.map((r) => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td>{r.part_name}</td>
                  <td>{r.part_model}</td>
                  <td>{r.category}</td>
                  <td>
                    {r.quantity} {r.unit}
                  </td>
                  <td>{r.delivery_date}</td>
                  <td>
                    <span className={`status-tag status-${r.status}`}>
                      {r.status_label}
                    </span>
                  </td>
                  <td>{r.quotation_count} 份</td>
                  <td>
                    {r.shipped_quantity || 0} / {r.quantity}
                    <div
                      className="progress-bar"
                      style={{ width: "80px", marginTop: "4px" }}
                    >
                      <div
                        className="progress-bar-fill"
                        style={{
                          width: `${Math.min(100, ((r.shipped_quantity || 0) / r.quantity) * 100)}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td>
                    {r.delivered_quantity || 0} / {r.quantity}
                    <div
                      className="progress-bar"
                      style={{ width: "80px", marginTop: "4px" }}
                    >
                      <div
                        className="progress-bar-fill green"
                        style={{
                          width: `${Math.min(100, ((r.delivered_quantity || 0) / r.quantity) * 100)}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td>
                    <button
                      className="link-btn"
                      onClick={() => navigate(`/factory/requirements/${r.id}`)}
                    >
                      查看详情
                    </button>
                  </td>
                </tr>
              ))}
              {requirements.length === 0 && (
                <tr>
                  <td colSpan="11" className="empty-state">
                    暂无数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>发布采购需求</h3>
              <button
                className="modal-close"
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>零部件名称 *</label>
                  <input
                    type="text"
                    value={formData.part_name}
                    onChange={(e) =>
                      setFormData({ ...formData, part_name: e.target.value })
                    }
                    placeholder="如：行星减速器"
                  />
                </div>
                <div className="form-group">
                  <label>型号规格 *</label>
                  <input
                    type="text"
                    value={formData.part_model}
                    onChange={(e) =>
                      setFormData({ ...formData, part_model: e.target.value })
                    }
                    placeholder="如：PLF90-L1-10"
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>零部件分类</label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({ ...formData, category: e.target.value })
                    }
                  >
                    <option value="减速器">减速器</option>
                    <option value="伺服电机">伺服电机</option>
                    <option value="传感器">传感器</option>
                    <option value="芯片">芯片</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>采购数量 *</label>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="number"
                      value={formData.quantity}
                      onChange={(e) =>
                        setFormData({ ...formData, quantity: e.target.value })
                      }
                      placeholder="数量"
                      style={{ flex: 1 }}
                    />
                    <select
                      value={formData.unit}
                      onChange={(e) =>
                        setFormData({ ...formData, unit: e.target.value })
                      }
                      style={{ width: "80px" }}
                    >
                      <option value="台">台</option>
                      <option value="个">个</option>
                      <option value="片">片</option>
                      <option value="套">套</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="form-group">
                <label>要求交货日期 *</label>
                <input
                  type="date"
                  value={formData.delivery_date}
                  onChange={(e) =>
                    setFormData({ ...formData, delivery_date: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>需求说明</label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="详细描述技术要求、使用场景等"
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  发布需求
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default FactoryRequirements;

import { useState, useEffect } from "react";
import { api } from "../api";

function SupplierOrders() {
  const [supplierId, setSupplierId] = useState(1);
  const [suppliers, setSuppliers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [showShipModal, setShowShipModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [shipForm, setShipForm] = useState({
    batch_no: "",
    quantity: "",
    shipped_date: "",
    expected_arrival_date: "",
    tracking_no: "",
  });

  useEffect(() => {
    loadSuppliers();
  }, []);

  useEffect(() => {
    if (supplierId) {
      loadOrders();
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

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await api.getSupplierQuotations(
        supplierId,
        statusFilter || undefined,
      );
      setOrders(data);
    } catch (e) {
      console.error("加载订单列表失败", e);
    } finally {
      setLoading(false);
    }
  };

  const handleStartProduction = async (orderId) => {
    if (!confirm("确定要开始排产吗？")) return;
    try {
      await api.startProduction(orderId);
      loadOrders();
    } catch (e) {
      alert("操作失败");
    }
  };

  const openShipModal = (order) => {
    setSelectedOrder(order);
    const today = new Date().toISOString().split("T")[0];
    const expected = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split("T")[0];
    setShipForm({
      batch_no: `BATCH-${today.replace(/-/g, "")}-${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`,
      quantity: order.req_quantity,
      shipped_date: today,
      expected_arrival_date: expected,
      tracking_no: "",
    });
    setShowShipModal(true);
  };

  const handleShipSubmit = async (e) => {
    e.preventDefault();
    if (!shipForm.batch_no || !shipForm.quantity) {
      alert("请填写批次号和数量");
      return;
    }
    try {
      await api.createShipment({
        quotation_id: selectedOrder.id,
        requirement_id: selectedOrder.requirement_id,
        supplier_id: supplierId,
        batch_no: shipForm.batch_no,
        quantity: parseInt(shipForm.quantity),
        shipped_date: shipForm.shipped_date,
        expected_arrival_date: shipForm.expected_arrival_date,
        tracking_no: shipForm.tracking_no,
      });
      alert("发货成功");
      setShowShipModal(false);
      loadOrders();
    } catch (e) {
      alert("发货失败");
    }
  };

  const getStatusColor = (status) => {
    const map = {
      pending: "pending",
      accepted: "accepted",
      producing: "producing",
      partial: "partial",
      completed: "completed",
      rejected: "unqualified",
    };
    return map[status] || "pending";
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
          我的订单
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

      <div className="filter-bar">
        <span style={{ fontSize: "14px", color: "#6b7280" }}>筛选：</span>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">全部状态</option>
          <option value="pending">待确认</option>
          <option value="accepted">已接单</option>
          <option value="producing">排产中</option>
          <option value="rejected">已拒绝</option>
        </select>
        <span
          style={{ marginLeft: "auto", fontSize: "13px", color: "#6b7280" }}
        >
          共 {orders.length} 条订单
        </span>
      </div>

      <div className="card">
        {loading ? (
          <div>加载中...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>报价ID</th>
                <th>零部件名称</th>
                <th>型号</th>
                <th>分类</th>
                <th>需求数量</th>
                <th>报价金额</th>
                <th>交货周期</th>
                <th>订单状态</th>
                <th>需求状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>#{order.id}</td>
                  <td>{order.part_name}</td>
                  <td>{order.part_model}</td>
                  <td>{order.category}</td>
                  <td>{order.req_quantity}</td>
                  <td style={{ fontWeight: 600, color: "#ea580c" }}>
                    ¥{order.total_price.toFixed(2)}
                  </td>
                  <td>{order.delivery_cycle || "-"}</td>
                  <td>
                    <span
                      className={`status-tag status-${getStatusColor(order.status)}`}
                    >
                      {order.status_label}
                    </span>
                  </td>
                  <td>
                    <span className={`status-tag status-${order.req_status}`}>
                      {order.req_status_label}
                    </span>
                  </td>
                  <td>
                    {order.status === "accepted" && (
                      <button
                        className="btn btn-warning btn-sm"
                        onClick={() => handleStartProduction(order.id)}
                      >
                        开始排产
                      </button>
                    )}
                    {(order.status === "accepted" ||
                      order.status === "producing") && (
                      <button
                        className="btn btn-success btn-sm"
                        style={{ marginLeft: "8px" }}
                        onClick={() => openShipModal(order)}
                      >
                        发货
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan="10" className="empty-state">
                    暂无订单
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showShipModal && selectedOrder && (
        <div className="modal-overlay" onClick={() => setShowShipModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>安排发货 - {selectedOrder.part_name}</h3>
              <button
                className="modal-close"
                onClick={() => setShowShipModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleShipSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>批次号 *</label>
                  <input
                    type="text"
                    value={shipForm.batch_no}
                    onChange={(e) =>
                      setShipForm({ ...shipForm, batch_no: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>发货数量 *</label>
                  <input
                    type="number"
                    value={shipForm.quantity}
                    onChange={(e) =>
                      setShipForm({ ...shipForm, quantity: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>发货日期</label>
                  <input
                    type="date"
                    value={shipForm.shipped_date}
                    onChange={(e) =>
                      setShipForm({ ...shipForm, shipped_date: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>预计到货日期</label>
                  <input
                    type="date"
                    value={shipForm.expected_arrival_date}
                    onChange={(e) =>
                      setShipForm({
                        ...shipForm,
                        expected_arrival_date: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="form-group">
                <label>物流单号</label>
                <input
                  type="text"
                  value={shipForm.tracking_no}
                  onChange={(e) =>
                    setShipForm({ ...shipForm, tracking_no: e.target.value })
                  }
                  placeholder="可选"
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-default"
                  onClick={() => setShowShipModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  确认发货
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SupplierOrders;

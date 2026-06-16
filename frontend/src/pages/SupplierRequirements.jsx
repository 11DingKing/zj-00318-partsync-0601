import { useState, useEffect } from 'react'
import { api } from '../api'

function SupplierRequirements() {
  const [supplierId, setSupplierId] = useState(1)
  const [suppliers, setSuppliers] = useState([])
  const [requirements, setRequirements] = useState([])
  const [loading, setLoading] = useState(true)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [showQuoteModal, setShowQuoteModal] = useState(false)
  const [selectedReq, setSelectedReq] = useState(null)
  const [quoteForm, setQuoteForm] = useState({
    unit_price: '',
    total_price: '',
    delivery_cycle: '',
    production_schedule: '',
    remark: '',
  })

  useEffect(() => {
    loadSuppliers()
    loadRequirements()
  }, [categoryFilter])

  const loadSuppliers = async () => {
    try {
      const data = await api.getSuppliers()
      setSuppliers(data)
    } catch (e) {
      console.error('加载供应商列表失败', e)
    }
  }

  const loadRequirements = async () => {
    setLoading(true)
    try {
      const params = { status: 'pending' }
      if (categoryFilter) params.category = categoryFilter
      const data = await api.getRequirements(params)
      setRequirements(data)
    } catch (e) {
      console.error('加载需求列表失败', e)
    } finally {
      setLoading(false)
    }
  }

  const openQuoteModal = (req) => {
    setSelectedReq(req)
    setQuoteForm({
      unit_price: '',
      total_price: '',
      delivery_cycle: '',
      production_schedule: '',
      remark: '',
    })
    setShowQuoteModal(true)
  }

  const handleUnitPriceChange = (val) => {
    const unitPrice = parseFloat(val) || 0
    const total = unitPrice * (selectedReq?.quantity || 0)
    setQuoteForm({
      ...quoteForm,
      unit_price: val,
      total_price: total.toFixed(2),
    })
  }

  const handleQuoteSubmit = async (e) => {
    e.preventDefault()
    if (!quoteForm.unit_price || !quoteForm.total_price) {
      alert('请填写单价和总价')
      return
    }
    try {
      await api.createQuotation(selectedReq.id, {
        supplier_id: supplierId,
        unit_price: parseFloat(quoteForm.unit_price),
        total_price: parseFloat(quoteForm.total_price),
        delivery_cycle: quoteForm.delivery_cycle,
        production_schedule: quoteForm.production_schedule,
        remark: quoteForm.remark,
      })
      alert('报价提交成功')
      setShowQuoteModal(false)
      loadRequirements()
    } catch (e) {
      alert('报价提交失败')
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 className="page-title" style={{ margin: 0 }}>采购需求大厅</h2>
        <div className="supplier-selector">
          <label>当前供应商：</label>
          <select value={supplierId} onChange={e => setSupplierId(parseInt(e.target.value))}>
            {suppliers.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="filter-bar">
        <span style={{ fontSize: '14px', color: '#6b7280' }}>筛选：</span>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="">全部分类</option>
          <option value="减速器">减速器</option>
          <option value="伺服电机">伺服电机</option>
          <option value="传感器">传感器</option>
          <option value="芯片">芯片</option>
        </select>
        <span style={{ marginLeft: 'auto', fontSize: '13px', color: '#6b7280' }}>
          共 {requirements.length} 条待报价需求
        </span>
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
                <th>采购数量</th>
                <th>交货日期</th>
                <th>发布方</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {requirements.map(r => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td>{r.part_name}</td>
                  <td>{r.part_model}</td>
                  <td>{r.category}</td>
                  <td>{r.quantity} {r.unit}</td>
                  <td>{r.delivery_date}</td>
                  <td>{r.factory_name}</td>
                  <td>
                    <span className={`status-tag status-${r.status}`}>
                      {r.status_label}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => openQuoteModal(r)}
                    >
                      立即报价
                    </button>
                  </td>
                </tr>
              ))}
              {requirements.length === 0 && (
                <tr>
                  <td colSpan="9" className="empty-state">暂无待报价需求</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {showQuoteModal && selectedReq && (
        <div className="modal-overlay" onClick={() => setShowQuoteModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>提交报价 - {selectedReq.part_name}</h3>
              <button className="modal-close" onClick={() => setShowQuoteModal(false)}>×</button>
            </div>
            <div style={{ marginBottom: '20px', padding: '12px', background: '#f3f4f6', borderRadius: '8px' }}>
              <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '4px' }}>需求信息</div>
              <div style={{ fontSize: '14px' }}>
                型号：{selectedReq.part_model} | 数量：{selectedReq.quantity} {selectedReq.unit} | 交货日期：{selectedReq.delivery_date}
              </div>
            </div>
            <form onSubmit={handleQuoteSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>单价（元）*</label>
                  <input
                    type="number"
                    step="0.01"
                    value={quoteForm.unit_price}
                    onChange={e => handleUnitPriceChange(e.target.value)}
                    placeholder="请输入单价"
                  />
                </div>
                <div className="form-group">
                  <label>总价（元）*</label>
                  <input
                    type="number"
                    step="0.01"
                    value={quoteForm.total_price}
                    onChange={e => setQuoteForm({ ...quoteForm, total_price: e.target.value })}
                    placeholder="请输入总价"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>交货周期</label>
                <input
                  type="text"
                  value={quoteForm.delivery_cycle}
                  onChange={e => setQuoteForm({ ...quoteForm, delivery_cycle: e.target.value })}
                  placeholder="如：30天"
                />
              </div>
              <div className="form-group">
                <label>排产计划</label>
                <textarea
                  value={quoteForm.production_schedule}
                  onChange={e => setQuoteForm({ ...quoteForm, production_schedule: e.target.value })}
                  placeholder="简要说明生产安排"
                />
              </div>
              <div className="form-group">
                <label>备注说明</label>
                <textarea
                  value={quoteForm.remark}
                  onChange={e => setQuoteForm({ ...quoteForm, remark: e.target.value })}
                  placeholder="其他需要说明的事项"
                />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-default" onClick={() => setShowQuoteModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">提交报价</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default SupplierRequirements

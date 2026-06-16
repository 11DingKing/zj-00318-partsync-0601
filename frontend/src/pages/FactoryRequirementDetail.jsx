import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api'

function FactoryRequirementDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('info')
  const [showInspectModal, setShowInspectModal] = useState(false)
  const [selectedShipment, setSelectedShipment] = useState(null)
  const [inspectForm, setInspectForm] = useState({
    inspector: '',
    inspect_date: '',
    qualified_quantity: '',
    unqualified_quantity: '',
    result: 'qualified',
    defect_details: '',
  })

  useEffect(() => {
    loadDetail()
  }, [id])

  const loadDetail = async () => {
    setLoading(true)
    try {
      const detail = await api.getRequirementDetail(id)
      setData(detail)
    } catch (e) {
      console.error('加载详情失败', e)
    } finally {
      setLoading(false)
    }
  }

  const handleAcceptQuotation = async (quotationId) => {
    if (!confirm('确定要接受此报价吗？其他报价将被拒绝。')) return
    try {
      await api.acceptQuotation(quotationId)
      loadDetail()
    } catch (e) {
      alert('操作失败')
    }
  }

  const handleReceiveShipment = async (shipmentId) => {
    try {
      await api.receiveShipment(shipmentId, {})
      loadDetail()
    } catch (e) {
      alert('操作失败')
    }
  }

  const openInspectModal = (shipment) => {
    setSelectedShipment(shipment)
    setInspectForm({
      inspector: '',
      inspect_date: new Date().toISOString().split('T')[0],
      qualified_quantity: shipment.quantity,
      unqualified_quantity: 0,
      result: 'qualified',
      defect_details: '',
    })
    setShowInspectModal(true)
  }

  const handleInspectSubmit = async (e) => {
    e.preventDefault()
    try {
      await api.createInspection({
        shipment_id: selectedShipment.id,
        requirement_id: id,
        ...inspectForm,
        qualified_quantity: parseInt(inspectForm.qualified_quantity),
        unqualified_quantity: parseInt(inspectForm.unqualified_quantity),
      })
      setShowInspectModal(false)
      loadDetail()
    } catch (e) {
      alert('提交失败')
    }
  }

  if (loading) {
    return <div className="card">加载中...</div>
  }

  if (!data) {
    return <div className="card">需求不存在</div>
  }

  const { requirement, quotations, shipments, inspections, summary } = data

  const statusSteps = [
    { key: 'pending', label: '等响应', desc: '等待供应商报价' },
    { key: 'accepted', label: '已接单', desc: '供应商已确认接单' },
    { key: 'producing', label: '排产中', desc: '供应商正在排产生产' },
    { key: 'partial', label: '部分到货', desc: '部分货物已送达' },
    { key: 'completed', label: '全部完成', desc: '所有货物质检合格' },
  ]

  const currentStepIndex = statusSteps.findIndex(s => s.key === requirement.status)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
        <button className="btn btn-default btn-sm" onClick={() => navigate(-1)}>← 返回</button>
        <h2 className="page-title" style={{ margin: 0 }}>需求详情 #{requirement.id}</h2>
        <span className={`status-tag status-${requirement.status}`}>{requirement.status_label}</span>
      </div>

      <div className="card">
        <div className="card-title">需求进度</div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {statusSteps.map((step, index) => {
            const isDone = index < currentStepIndex || requirement.status === 'completed'
            const isCurrent = step.key === requirement.status
            return (
              <div key={step.key} style={{ textAlign: 'center', flex: 1 }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    background: isDone || isCurrent ? '#2563eb' : '#e5e7eb',
                    color: isDone || isCurrent ? 'white' : '#9ca3af',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 8px',
                    fontWeight: 600,
                  }}
                >
                  {index + 1}
                </div>
                <div style={{ fontSize: '14px', fontWeight: 500 }}>{step.label}</div>
                <div style={{ fontSize: '12px', color: '#9ca3af' }}>{step.desc}</div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="tabs">
        <button className={`tab ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>基本信息</button>
        <button className={`tab ${activeTab === 'quotations' ? 'active' : ''}`} onClick={() => setActiveTab('quotations')}>
          报价单 ({quotations.length})
        </button>
        <button className={`tab ${activeTab === 'shipments' ? 'active' : ''}`} onClick={() => setActiveTab('shipments')}>
          发货记录 ({shipments.length})
        </button>
        <button className={`tab ${activeTab === 'inspections' ? 'active' : ''}`} onClick={() => setActiveTab('inspections')}>
          质检记录 ({inspections.length})
        </button>
      </div>

      {activeTab === 'info' && (
        <div className="card">
          <div className="card-title">基本信息</div>
          <div className="detail-grid">
            <div className="detail-item">
              <div className="label">零部件名称</div>
              <div className="value">{requirement.part_name}</div>
            </div>
            <div className="detail-item">
              <div className="label">型号规格</div>
              <div className="value">{requirement.part_model}</div>
            </div>
            <div className="detail-item">
              <div className="label">零部件分类</div>
              <div className="value">{requirement.category}</div>
            </div>
            <div className="detail-item">
              <div className="label">采购数量</div>
              <div className="value">{requirement.quantity} {requirement.unit}</div>
            </div>
            <div className="detail-item">
              <div className="label">要求交货日期</div>
              <div className="value">{requirement.delivery_date}</div>
            </div>
            <div className="detail-item">
              <div className="label">发布时间</div>
              <div className="value">{requirement.created_at}</div>
            </div>
          </div>
          {requirement.description && (
            <div className="detail-item">
              <div className="label">需求说明</div>
              <div className="value">{requirement.description}</div>
            </div>
          )}

          <div className="section-title">到货进度</div>
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="stat-card blue">
              <div className="label">需求总数</div>
              <div className="value">{summary.total_quantity} {requirement.unit}</div>
            </div>
            <div className="stat-card orange">
              <div className="label">已发货</div>
              <div className="value">{summary.shipped_quantity} {requirement.unit}</div>
            </div>
            <div className="stat-card green">
              <div className="label">质检合格</div>
              <div className="value">{summary.qualified_quantity} {requirement.unit}</div>
            </div>
          </div>
          <div className="progress-bar" style={{ height: '12px' }}>
            <div
              className="progress-bar-fill green"
              style={{ width: `${Math.min(100, (summary.qualified_quantity / summary.total_quantity) * 100)}%` }}
            />
          </div>
          <div style={{ marginTop: '8px', fontSize: '13px', color: '#6b7280', textAlign: 'right' }}>
            完成度 {((summary.qualified_quantity / summary.total_quantity) * 100).toFixed(1)}%
          </div>
        </div>
      )}

      {activeTab === 'quotations' && (
        <div className="card">
          <div className="card-title">报价单列表</div>
          <table>
            <thead>
              <tr>
                <th>报价ID</th>
                <th>供应商</th>
                <th>单价</th>
                <th>总价</th>
                <th>交货周期</th>
                <th>状态</th>
                <th>报价时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {quotations.map(q => (
                <tr key={q.id}>
                  <td>#{q.id}</td>
                  <td>{q.supplier_name}</td>
                  <td>¥{q.unit_price.toFixed(2)}</td>
                  <td>¥{q.total_price.toFixed(2)}</td>
                  <td>{q.delivery_cycle || '-'}</td>
                  <td>
                    <span className={`status-tag status-${q.status === 'accepted' ? 'accepted' : q.status === 'rejected' ? 'unqualified' : 'pending'}`}>
                      {q.status === 'pending' ? '待确认' : q.status === 'accepted' ? '已接受' : q.status === 'rejected' ? '已拒绝' : q.status}
                    </span>
                  </td>
                  <td>{q.created_at}</td>
                  <td>
                    {q.status === 'pending' && requirement.status === 'pending' && (
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => handleAcceptQuotation(q.id)}
                      >
                        接受报价
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {quotations.length === 0 && (
                <tr>
                  <td colSpan="8" className="empty-state">暂无报价</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'shipments' && (
        <div className="card">
          <div className="card-title">发货记录</div>
          <table>
            <thead>
              <tr>
                <th>批次号</th>
                <th>供应商</th>
                <th>数量</th>
                <th>发货日期</th>
                <th>预计到货</th>
                <th>实际到货</th>
                <th>状态</th>
                <th>质检情况</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {shipments.map(s => (
                <tr key={s.id}>
                  <td>{s.batch_no}</td>
                  <td>{s.supplier_name}</td>
                  <td>{s.quantity} {requirement.unit}</td>
                  <td>{s.shipped_date || '-'}</td>
                  <td>{s.expected_arrival_date || '-'}</td>
                  <td>{s.actual_arrival_date || '-'}</td>
                  <td>
                    <span className={`status-tag status-${s.status}`}>
                      {s.status === 'shipped' ? '已发货' : s.status === 'transit' ? '运输中' : s.status === 'delivered' ? '已送达' : s.status}
                    </span>
                  </td>
                  <td>
                    {s.qualified_qty !== undefined ? `${s.qualified_qty} 合格` : '未质检'}
                  </td>
                  <td>
                    {(s.status === 'shipped' || s.status === 'transit') && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => handleReceiveShipment(s.id)}
                      >
                        确认收货
                      </button>
                    )}
                    {s.status === 'delivered' && s.inspection_count === 0 && (
                      <button
                        className="btn btn-warning btn-sm"
                        onClick={() => openInspectModal(s)}
                      >
                        发起质检
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {shipments.length === 0 && (
                <tr>
                  <td colSpan="9" className="empty-state">暂无发货记录</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'inspections' && (
        <div className="card">
          <div className="card-title">质检记录</div>
          <table>
            <thead>
              <tr>
                <th>质检ID</th>
                <th>对应批次</th>
                <th>供应商</th>
                <th>质检日期</th>
                <th>质检员</th>
                <th>合格数量</th>
                <th>不合格数量</th>
                <th>结果</th>
                <th>缺陷说明</th>
              </tr>
            </thead>
            <tbody>
              {inspections.map(i => (
                <tr key={i.id}>
                  <td>#{i.id}</td>
                  <td>{i.batch_no}</td>
                  <td>{i.supplier_name}</td>
                  <td>{i.inspect_date || '-'}</td>
                  <td>{i.inspector || '-'}</td>
                  <td>{i.qualified_quantity}</td>
                  <td>{i.unqualified_quantity}</td>
                  <td>
                    <span className={`status-tag status-${i.result === 'qualified' ? 'qualified' : 'unqualified'}`}>
                      {i.result === 'qualified' ? '合格' : i.result === 'unqualified' ? '不合格' : i.result}
                    </span>
                  </td>
                  <td>{i.defect_details || '-'}</td>
                </tr>
              ))}
              {inspections.length === 0 && (
                <tr>
                  <td colSpan="9" className="empty-state">暂无质检记录</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showInspectModal && (
        <div className="modal-overlay" onClick={() => setShowInspectModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>发起质检 - {selectedShipment?.batch_no}</h3>
              <button className="modal-close" onClick={() => setShowInspectModal(false)}>×</button>
            </div>
            <form onSubmit={handleInspectSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>质检员</label>
                  <input
                    type="text"
                    value={inspectForm.inspector}
                    onChange={e => setInspectForm({ ...inspectForm, inspector: e.target.value })}
                    placeholder="质检员姓名"
                  />
                </div>
                <div className="form-group">
                  <label>质检日期</label>
                  <input
                    type="date"
                    value={inspectForm.inspect_date}
                    onChange={e => setInspectForm({ ...inspectForm, inspect_date: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>合格数量</label>
                  <input
                    type="number"
                    value={inspectForm.qualified_quantity}
                    onChange={e => setInspectForm({ ...inspectForm, qualified_quantity: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>不合格数量</label>
                  <input
                    type="number"
                    value={inspectForm.unqualified_quantity}
                    onChange={e => setInspectForm({ ...inspectForm, unqualified_quantity: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>质检结果</label>
                <select
                  value={inspectForm.result}
                  onChange={e => setInspectForm({ ...inspectForm, result: e.target.value })}
                >
                  <option value="qualified">合格</option>
                  <option value="unqualified">不合格</option>
                  <option value="pending">待复检</option>
                </select>
              </div>
              <div className="form-group">
                <label>缺陷说明</label>
                <textarea
                  value={inspectForm.defect_details}
                  onChange={e => setInspectForm({ ...inspectForm, defect_details: e.target.value })}
                  placeholder="不合格产品的缺陷描述，如不合格则需要重供"
                />
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-default" onClick={() => setShowInspectModal(false)}>取消</button>
                <button type="submit" className="btn btn-primary">提交质检结果</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default FactoryRequirementDetail

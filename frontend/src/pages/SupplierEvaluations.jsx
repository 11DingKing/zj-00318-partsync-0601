import { useState, useEffect } from 'react'
import { api } from '../api'

function SupplierEvaluations() {
  const [supplierId, setSupplierId] = useState(1)
  const [suppliers, setSuppliers] = useState([])
  const [evaluations, setEvaluations] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const pageSize = 10

  useEffect(() => {
    loadSuppliers()
  }, [])

  useEffect(() => {
    if (supplierId) {
      loadEvaluations()
    }
  }, [supplierId, page])

  const loadSuppliers = async () => {
    try {
      const data = await api.getSuppliers()
      setSuppliers(data)
    } catch (e) {
      console.error('加载供应商列表失败', e)
    }
  }

  const loadEvaluations = async () => {
    setLoading(true)
    try {
      const data = await api.getSupplierEvaluations(supplierId, page, pageSize)
      setEvaluations(data.list)
      setTotal(data.total)
    } catch (e) {
      console.error('加载评价列表失败', e)
    } finally {
      setLoading(false)
    }
  }

  const renderStars = (score, size = 14) => {
    return (
      <span style={{ display: 'inline-flex', gap: '2px', alignItems: 'center' }}>
        {[1, 2, 3, 4, 5].map(i => (
          <span
            key={i}
            style={{
              color: i <= score ? '#f59e0b' : '#e5e7eb',
              fontSize: `${size}px`,
            }}
          >
            ★
          </span>
        ))}
      </span>
    )
  }

  const currentSupplier = suppliers.find(s => s.id === supplierId)
  const totalPages = Math.ceil(total / pageSize)

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 className="page-title" style={{ margin: 0 }}>履约评价</h2>
        <div className="supplier-selector">
          <label>当前供应商：</label>
          <select value={supplierId} onChange={e => setSupplierId(parseInt(e.target.value))}>
            {suppliers.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {currentSupplier && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
            <div style={{ textAlign: 'center', padding: '20px', background: '#eff6ff', borderRadius: '12px', minWidth: '140px' }}>
              <div style={{ fontSize: '12px', color: '#1e40af', marginBottom: '8px' }}>综合信用分</div>
              <div style={{ fontSize: '36px', fontWeight: 700, color: '#2563eb' }}>
                {currentSupplier.credit_score > 0 ? currentSupplier.credit_score : '-'}
              </div>
              <div style={{ marginTop: '8px' }}>
                <span className={`status-tag status-${currentSupplier.credit_level === 'good' ? 'qualified' : currentSupplier.credit_level === 'restricted' ? 'unqualified' : 'pending'}`}>
                  {currentSupplier.credit_level === 'good' ? '信用良好' : currentSupplier.credit_level === 'restricted' ? '信用受限' : '暂无评分'}
                </span>
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
                <div style={{ textAlign: 'center', padding: '12px', background: '#fafafa', borderRadius: '8px' }}>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px' }}>交付准时</div>
                  <div style={{ marginBottom: '4px' }}>{renderStars(currentSupplier.avg_delivery_score || 0)}</div>
                  <div style={{ fontSize: '16px', fontWeight: 600, color: '#1f2937' }}>{currentSupplier.avg_delivery_score?.toFixed(1) || '-'}</div>
                </div>
                <div style={{ textAlign: 'center', padding: '12px', background: '#fafafa', borderRadius: '8px' }}>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px' }}>质检质量</div>
                  <div style={{ marginBottom: '4px' }}>{renderStars(currentSupplier.avg_quality_score || 0)}</div>
                  <div style={{ fontSize: '16px', fontWeight: 600, color: '#1f2937' }}>{currentSupplier.avg_quality_score?.toFixed(1) || '-'}</div>
                </div>
                <div style={{ textAlign: 'center', padding: '12px', background: '#fafafa', borderRadius: '8px' }}>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px' }}>响应速度</div>
                  <div style={{ marginBottom: '4px' }}>{renderStars(currentSupplier.avg_response_score || 0)}</div>
                  <div style={{ fontSize: '16px', fontWeight: 600, color: '#1f2937' }}>{currentSupplier.avg_response_score?.toFixed(1) || '-'}</div>
                </div>
              </div>
              <div style={{ marginTop: '12px', fontSize: '13px', color: '#6b7280', textAlign: 'right' }}>
                共 {currentSupplier.evaluation_count || 0} 次评价
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">评价记录</div>
        {loading ? (
          <div>加载中...</div>
        ) : evaluations.length === 0 ? (
          <div className="empty-state">暂无评价记录</div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {evaluations.map((evalItem) => (
                <div
                  key={evalItem.id}
                  style={{
                    padding: '16px',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    background: '#fafafa',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontWeight: 600 }}>{evalItem.factory_name || '整机厂'}</span>
                      <span className={`status-tag status-${evalItem.overall_score >= 4 ? 'qualified' : evalItem.overall_score >= 3 ? 'pending' : 'unqualified'}`}>
                        综合 {evalItem.overall_score} 分
                      </span>
                    </div>
                    <span style={{ fontSize: '12px', color: '#6b7280' }}>{evalItem.created_at}</span>
                  </div>
                  <div style={{ marginBottom: '8px', fontSize: '13px', color: '#374151' }}>
                    <strong>需求：</strong>{evalItem.part_name} ({evalItem.part_model})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '12px' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>交付准时</div>
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        {renderStars(evalItem.delivery_score)}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 600, marginTop: '4px' }}>{evalItem.delivery_score} 分</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>质检合格</div>
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        {renderStars(evalItem.quality_score)}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 600, marginTop: '4px' }}>{evalItem.quality_score} 分</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>响应速度</div>
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        {renderStars(evalItem.response_score)}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 600, marginTop: '4px' }}>{evalItem.response_score} 分</div>
                    </div>
                  </div>
                  {evalItem.comment && (
                    <div style={{ padding: '10px 12px', background: 'white', borderRadius: '6px', border: '1px solid #e5e7eb' }}>
                      <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>评价内容</div>
                      <div style={{ fontSize: '13px' }}>{evalItem.comment}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '20px' }}>
                <button
                  className="btn btn-default btn-sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  style={page === 1 ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
                >
                  上一页
                </button>
                <span style={{ padding: '4px 12px', fontSize: '14px' }}>
                  第 {page} / {totalPages} 页
                </span>
                <button
                  className="btn btn-default btn-sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  style={page === totalPages ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default SupplierEvaluations

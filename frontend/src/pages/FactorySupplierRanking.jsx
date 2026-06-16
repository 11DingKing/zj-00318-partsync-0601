import { useState, useEffect } from 'react'
import { api } from '../api'

function FactorySupplierRanking() {
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadRanking()
  }, [])

  const loadRanking = async () => {
    setLoading(true)
    try {
      const data = await api.getSupplierRanking(20)
      setSuppliers(data)
    } catch (e) {
      console.error('加载供应商榜单失败', e)
    } finally {
      setLoading(false)
    }
  }

  const getRankBadge = (rank) => {
    if (rank === 1) {
      return { bg: '#fef3c7', color: '#92400e', icon: '🥇', text: 'TOP 1' }
    }
    if (rank === 2) {
      return { bg: '#f3f4f6', color: '#4b5563', icon: '🥈', text: 'TOP 2' }
    }
    if (rank === 3) {
      return { bg: '#ffedd5', color: '#9a3412', icon: '🥉', text: 'TOP 3' }
    }
    return { bg: '#e0e7ff', color: '#3730a3', icon: '', text: `第 ${rank} 名` }
  }

  const getCreditLevelLabel = (level) => {
    const map = {
      good: { text: '信用良好', color: 'green' },
      restricted: { text: '信用受限', color: 'red' },
      unrated: { text: '暂无评分', color: 'gray' },
    }
    return map[level] || { text: level, color: 'gray' }
  }

  const renderStars = (score, size = 14) => {
    return (
      <span style={{ display: 'inline-flex', gap: '2px', alignItems: 'center' }}>
        {[1, 2, 3, 4, 5].map(i => (
          <span
            key={i}
            style={{
              color: i <= Math.round(score) ? '#f59e0b' : '#e5e7eb',
              fontSize: `${size}px`,
            }}
          >
            ★
          </span>
        ))}
      </span>
    )
  }

  return (
    <div>
      <h2 className="page-title">供应商信用榜单</h2>

      <div className="card">
        <div className="card-title">综合信用排名</div>
        {loading ? (
          <div>加载中...</div>
        ) : suppliers.length === 0 ? (
          <div className="empty-state">暂无评价数据</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {suppliers.map((supplier, index) => {
              const rankBadge = getRankBadge(supplier.rank)
              const creditLevel = getCreditLevelLabel(supplier.credit_level)
              return (
                <div
                  key={supplier.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                    padding: '16px',
                    border: '1px solid #e5e7eb',
                    borderRadius: '10px',
                    background: supplier.rank <= 3 ? '#fafafa' : 'white',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  {supplier.rank <= 3 && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: '4px',
                        background: supplier.rank === 1
                          ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                          : supplier.rank === 2
                            ? 'linear-gradient(90deg, #6b7280, #9ca3af)'
                            : 'linear-gradient(90deg, #d97706, #f59e0b)',
                      }}
                    />
                  )}
                  <div
                    style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: '50%',
                      background: rankBadge.bg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '28px',
                      flexShrink: 0,
                    }}
                  >
                    {rankBadge.icon || supplier.rank}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 600, fontSize: '16px' }}>{supplier.name}</span>
                      <span
                        className={`status-tag status-${creditLevel.color === 'green' ? 'qualified' : creditLevel.color === 'red' ? 'unqualified' : 'pending'}`}
                      >
                        {creditLevel.text}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '24px', fontWeight: 700, color: '#2563eb' }}>
                          {supplier.credit_score?.toFixed(2)}
                        </span>
                        <span style={{ fontSize: '13px', color: '#6b7280' }}>综合信用分</span>
                      </div>
                      <div style={{ fontSize: '13px', color: '#6b7280' }}>
                        {supplier.evaluation_count} 次评价
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                      <div>
                        <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '2px' }}>交付准时</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {renderStars(supplier.avg_delivery_score)}
                          <span style={{ fontSize: '13px', fontWeight: 500 }}>{supplier.avg_delivery_score?.toFixed(1)}</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '2px' }}>质检质量</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {renderStars(supplier.avg_quality_score)}
                          <span style={{ fontSize: '13px', fontWeight: 500 }}>{supplier.avg_quality_score?.toFixed(1)}</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '2px' }}>响应速度</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {renderStars(supplier.avg_response_score)}
                          <span style={{ fontSize: '13px', fontWeight: 500 }}>{supplier.avg_response_score?.toFixed(1)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div
                      style={{
                        padding: '4px 12px',
                        borderRadius: '20px',
                        background: rankBadge.bg,
                        color: rankBadge.color,
                        fontSize: '13px',
                        fontWeight: 600,
                        marginBottom: '8px',
                      }}
                    >
                      {rankBadge.text}
                    </div>
                    <div style={{ fontSize: '12px', color: '#6b7280' }}>
                      联系人：{supplier.contact || '-'}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">信用分级说明</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
          <div style={{ padding: '16px', background: '#f0fdf4', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="status-tag status-qualified">信用良好</span>
            </div>
            <div style={{ fontSize: '13px', color: '#166534' }}>
              综合信用分 ≥ 3.0 分，可正常参与报价和接单
            </div>
          </div>
          <div style={{ padding: '16px', background: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="status-tag status-unqualified">信用受限</span>
            </div>
            <div style={{ fontSize: '13px', color: '#991b1b' }}>
              综合信用分低于 3.0 分，接单将受到限制，需谨慎合作
            </div>
          </div>
          <div style={{ padding: '16px', background: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="status-tag status-pending">暂无评分</span>
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280' }}>
              尚未有履约评价记录，信用分待评定
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default FactorySupplierRanking

/** Placeholder while a screen's code loads: calm shimmering blocks, not a blank flash. */
export function Skeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading">
      <div className="sk" style={{ height: 44, width: '34%' }} />
      <div className="sk" style={{ height: 18, width: '52%' }} />
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1rem', marginTop: '0.8rem' }}>
        <div className="sk" style={{ height: 220 }} />
        <div className="sk" style={{ height: 220 }} />
      </div>
      <div className="sk" style={{ height: 160 }} />
    </div>
  )
}

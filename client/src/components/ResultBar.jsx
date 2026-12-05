export default function ResultBar({ label, votes, pct, leading = false }) {
  return (
    <div className={`result-row ${leading ? 'is-leading' : ''}`}>
      <div className="result-label">
        <span>
          {label}
          {leading && <span className="leading-tag">Leading</span>}
        </span>
        <span className="result-value">
          {pct}% <span className="muted small">({votes})</span>
        </span>
      </div>
      <div
        className="result-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="result-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

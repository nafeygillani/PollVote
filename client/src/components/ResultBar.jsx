import { useEffect, useRef, useState } from 'react';

export default function ResultBar({ label, votes, pct, leading = false, tied = false, mine = false }) {
  // Grow from zero on first paint, then animate between updates
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setWidth(pct));
    return () => cancelAnimationFrame(frame);
  }, [pct]);

  // Briefly highlight a row when new votes arrive during a live refresh
  const previous = useRef(votes);
  const [bumped, setBumped] = useState(false);
  useEffect(() => {
    if (votes > previous.current) {
      setBumped(true);
      const timer = setTimeout(() => setBumped(false), 1500);
      previous.current = votes;
      return () => clearTimeout(timer);
    }
    previous.current = votes;
    return undefined;
  }, [votes]);

  return (
    <div className={`result-row ${leading ? 'is-leading' : ''} ${bumped ? 'is-bumped' : ''}`}>
      <div className="result-label">
        <span className="result-name">
          {label}
          {leading && <span className="leading-tag">{tied ? 'Tied' : 'Leading'}</span>}
          {mine && <span className="mine-tag">Your vote</span>}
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
        aria-valuetext={`${pct}%, ${votes} vote${votes === 1 ? '' : 's'}`}
      >
        <div className="result-fill" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

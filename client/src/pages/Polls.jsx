import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import PollCard from '../components/PollCard.jsx';
import { Loader, ErrorState, DemoNotice, EmptyState } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { fetchPolls } from '../services/api.js';
import { getPollStatus } from '../utils/poll.js';

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'closed', label: 'Closed' },
];

export default function Polls() {
  const { data: polls, isDemo, loading, error } = useAsync(fetchPolls, []);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const c = { all: 0, open: 0, upcoming: 0, closed: 0 };
    (polls || []).forEach((p) => {
      c.all += 1;
      c[getPollStatus(p)] = (c[getPollStatus(p)] || 0) + 1;
    });
    return c;
  }, [polls]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (polls || []).filter((p) => {
      if (tab !== 'all' && getPollStatus(p) !== tab) return false;
      if (!q) return true;
      return `${p.title} ${p.description} ${p.organizer?.name || ''}`.toLowerCase().includes(q);
    });
  }, [polls, tab, query]);

  return (
    <>
      <PageHeader
        eyebrow="Polls"
        title="Elections & surveys"
        subtitle="Find an open poll and cast your response, or review results of closed ones."
        actions={
          <Link to="/polls/new" className="btn btn-primary">
            + New poll
          </Link>
        }
      />

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Filter by status">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`tab ${tab === t.key ? 'is-active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              <span className="tab-count">{counts[t.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="search">
          <span className="sr-only">Search polls</span>
          <input
            type="search"
            placeholder="Search polls…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <DemoNotice show={isDemo} />

      {loading && <Loader label="Loading polls…" />}
      {error && <ErrorState error={error} backTo="/" />}
      {!loading && !error && (
        visible.length ? (
          <div className="poll-grid">
            {visible.map((p) => (
              <PollCard key={p._id} poll={p} />
            ))}
          </div>
        ) : (
          <EmptyState title="No polls match">
            <p className="muted">Try a different status or search term.</p>
          </EmptyState>
        )
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import PollCard from '../components/PollCard.jsx';
import Pagination from '../components/Pagination.jsx';
import { Loader, ErrorState, DemoNotice, EmptyState } from '../components/Feedback.jsx';
import useAsync from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchPolls } from '../services/api.js';
import { LIST_DEFAULTS, listParams } from '../utils/poll.js';

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'closed', label: 'Closed' },
];
const TYPES = [
  { key: 'all', label: 'All types' },
  { key: 'election', label: 'Elections' },
  { key: 'survey', label: 'Surveys' },
];
const SORTS = [
  { key: 'newest', label: 'Newest first' },
  { key: 'closing', label: 'Closing soonest' },
  { key: 'popular', label: 'Most responses' },
  { key: 'oldest', label: 'Oldest first' },
];

const pick = (value, options) => (options.some((o) => o.key === value) ? value : null);

/** Reads filters from the URL, ignoring anything the API would reject. */
function filtersFromParams(params) {
  return {
    status: pick(params.get('status'), TABS) || LIST_DEFAULTS.status,
    type: pick(params.get('type'), TYPES) || LIST_DEFAULTS.type,
    sort: pick(params.get('sort'), SORTS) || LIST_DEFAULTS.sort,
    q: (params.get('q') || '').slice(0, 100),
    page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
  };
}

export default function Polls() {
  const { isOrganizer } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const filterKey = JSON.stringify(filters);

  const { data: polls, meta, isDemo, loading, error, reload } = useAsync(() => fetchPolls(filters), [filterKey]);

  // Keep the URL as the source of truth so filtered views can be shared and the back button works
  const update = (changes, { replace = false } = {}) =>
    setParams(listParams({ ...filters, page: 1, ...changes }), { replace });

  // Search box: type freely, the URL (and request) follows after a short pause
  const [search, setSearch] = useState(filters.q);
  useEffect(() => setSearch(filters.q), [filters.q]);
  useEffect(() => {
    if (search.trim() === filters.q) return undefined;
    const timer = setTimeout(() => update({ q: search.trim() }, { replace: true }), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const filtered = filters.status !== 'all' || filters.type !== 'all' || filters.q;
  const counts = meta?.counts || {};
  const list = polls || [];
  const from = meta ? (meta.page - 1) * meta.limit + 1 : 0;
  const to = meta ? from + list.length - 1 : 0;

  return (
    <>
      <PageHeader
        eyebrow="Polls"
        title="Elections & surveys"
        subtitle="Find an open poll and cast your response, or review results of closed ones."
        actions={
          isOrganizer && (
            <Link to="/polls/new" className="btn btn-primary">
              + New poll
            </Link>
          )
        }
      />

      <div className="toolbar">
        <div className="tabs" role="group" aria-label="Filter by status">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={filters.status === t.key}
              className={`tab ${filters.status === t.key ? 'is-active' : ''}`}
              onClick={() => update({ status: t.key })}
            >
              {t.label}
              {meta && <span className="tab-count">{counts[t.key] ?? 0}</span>}
            </button>
          ))}
        </div>

        <div className="filters">
          <label className="search">
            <span className="sr-only">Search polls</span>
            <input
              type="search"
              placeholder="Search by title or description…"
              value={search}
              maxLength={100}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label>
            <span className="sr-only">Poll type</span>
            <select value={filters.type} onChange={(e) => update({ type: e.target.value })}>
              {TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Sort by</span>
            <select value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <DemoNotice show={isDemo} />

      {meta && !error && (
        <div className="list-summary">
          <p className="small muted" aria-live="polite">
            {meta.total === 0
              ? 'No polls found'
              : `Showing ${from}–${to} of ${meta.total} poll${meta.total === 1 ? '' : 's'}`}
            {filters.q && <> matching “{filters.q}”</>}
          </p>
          {filtered && (
            <button type="button" className="link-button small" onClick={() => setParams({})}>
              Clear filters
            </button>
          )}
        </div>
      )}

      {loading && !polls && <Loader label="Loading polls…" />}
      {error && <ErrorState error={error} onRetry={reload} backTo="/" />}
      {polls && !error &&
        (list.length ? (
          <>
            <div className={`poll-grid ${loading ? 'is-refreshing' : ''}`} aria-busy={loading}>
              {list.map((p) => (
                <PollCard key={p._id} poll={p} />
              ))}
            </div>
            <Pagination page={meta?.page || 1} pages={meta?.pages || 1} onChange={(page) => update({ page })} />
          </>
        ) : meta?.total > 0 ? (
          <EmptyState title="This page is empty">
            <p className="muted">There are only {meta.pages} page{meta.pages === 1 ? '' : 's'} of results.</p>
            <button type="button" className="btn btn-outline" onClick={() => update({ page: 1 })}>
              Go to the first page
            </button>
          </EmptyState>
        ) : (
          <EmptyState title={filtered ? 'No polls match' : 'No polls yet'}>
            <p className="muted">
              {filtered ? 'Try a different status, type or search term.' : 'Published polls will show up here.'}
            </p>
            {filtered && (
              <button type="button" className="btn btn-outline" onClick={() => setParams({})}>
                Clear filters
              </button>
            )}
          </EmptyState>
        ))}
    </>
  );
}

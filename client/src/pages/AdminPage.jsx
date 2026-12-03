import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, ShieldAlert, ShieldCheck, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { listAdminPortfolios, updateAdminPortfolioStatus } from '../services/api.js';
import { PORTFOLIO_STATUSES } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { EmptyState, LoadingState, PortfolioStatusBadge, StatusBanner } from '../components/Feedback.jsx';

export default function AdminPage() {
  const { token } = useAuth();
  const [portfolios, setPortfolios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [backendDependency, setBackendDependency] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [busyId, setBusyId] = useState('');

  async function loadPortfolios() {
    setLoading(true);
    setBackendDependency('');
    setActionError('');
    try {
      const items = await listAdminPortfolios(token);
      setPortfolios(Array.isArray(items) ? items : []);
    } catch (err) {
      setPortfolios([]);
      if (err.isEndpointUnavailable) {
        setBackendDependency(
          'Backend dependency: GET /api/v1/admin/portfolios and PATCH /api/v1/admin/portfolios/:id (protected by requireAuth + requireRole("ADMIN")) are not mounted yet in server/src/app.js.'
        );
      } else {
        setActionError(err.message || 'Unable to load portfolios.');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPortfolios();
  }, [token]);

  async function handleStatusChange(item, nextStatus) {
    setActionError('');
    setActionMessage('');
    setBusyId(item._id);
    try {
      const updated = await updateAdminPortfolioStatus(token, item._id, nextStatus);
      setPortfolios((prev) =>
        prev.map((row) => (row._id === item._id ? { ...row, status: updated?.status || nextStatus } : row))
      );
      setActionMessage(`Portfolio "/u/${item.slug}" updated to ${nextStatus}.`);
    } catch (err) {
      setActionError(err.message || 'Failed to update portfolio status.');
    } finally {
      setBusyId('');
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return portfolios.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchesQuery =
        !q ||
        String(item.slug || '').toLowerCase().includes(q) ||
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.githubUsername || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [portfolios, query, statusFilter]);

  const counts = useMemo(() => {
    return portfolios.reduce(
      (acc, item) => {
        acc.total += 1;
        if (item.status === 'PUBLISHED') acc.published += 1;
        if (item.status === 'TAKEN_DOWN') acc.takenDown += 1;
        return acc;
      },
      { total: 0, published: 0, takenDown: 0 }
    );
  }, [portfolios]);

  if (loading) {
    return <LoadingState label="Loading Admin Moderation…" hint="Verifying role permissions and portfolio list." />;
  }

  return (
    <div className="dash-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Administration</p>
          <h1>Portfolio Moderation</h1>
          <p className="dash-sub">
            Review published portfolios, filter by status, and execute takedown or restore actions.
          </p>
        </div>

        <button type="button" className="btn-secondary btn-sm" onClick={loadPortfolios}>
          <RefreshCw size={15} aria-hidden="true" /> Refresh
        </button>
      </section>

      {backendDependency && (
        <StatusBanner variant="warning" title="Backend integration pending">
          {backendDependency}
        </StatusBanner>
      )}

      {actionMessage && (
        <StatusBanner variant="success" title="Moderation updated">
          {actionMessage}
        </StatusBanner>
      )}

      {actionError && (
        <StatusBanner variant="error" title="Moderation error">
          {actionError}
        </StatusBanner>
      )}

      <div className="admin-stats" aria-label="Portfolio moderation summary">
        <article className="admin-stat-card">
          <span>Total Portfolios</span>
          <strong>{counts.total}</strong>
        </article>
        <article className="admin-stat-card">
          <span>Published</span>
          <strong>{counts.published}</strong>
        </article>
        <article className="admin-stat-card">
          <span>Taken Down</span>
          <strong>{counts.takenDown}</strong>
        </article>
      </div>

      <section className="admin-controls" aria-label="Filter portfolios">
        <div className="admin-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by slug, name, or GitHub username"
            aria-label="Filter portfolios"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">All statuses</option>
          {PORTFOLIO_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          title="No portfolios to moderate"
          description={
            backendDependency
              ? 'Mount the admin endpoints on the Express backend to view and moderate live user portfolios.'
              : 'No portfolios match the current search or status filter.'
          }
          action={
            <button type="button" className="btn-secondary" onClick={() => navigateTo('/dashboard')}>
              Return to Dashboard
            </button>
          }
        />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Slug</th>
                <th>Owner / GitHub</th>
                <th>Template</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const isTakenDown = item.status === 'TAKEN_DOWN';
                return (
                  <tr key={item._id || item.slug}>
                    <td>
                      <code>/u/{item.slug}</code>
                    </td>
                    <td>{item.name || item.githubUsername || item.ownerId || 'Creator'}</td>
                    <td>{item.templateId || 'minimal'}</td>
                    <td>
                      <PortfolioStatusBadge status={item.status} />
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => navigateTo(`/u/${encodeURIComponent(item.slug)}`)}
                        >
                          <ExternalLink size={14} aria-hidden="true" /> View
                        </button>
                        {isTakenDown ? (
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={busyId === item._id}
                            onClick={() => handleStatusChange(item, 'PUBLISHED')}
                          >
                            <ShieldCheck size={14} aria-hidden="true" /> Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-secondary btn-sm admin-danger-btn"
                            disabled={busyId === item._id}
                            onClick={() => handleStatusChange(item, 'TAKEN_DOWN')}
                          >
                            <ShieldAlert size={14} aria-hidden="true" /> Take Down
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, ShieldAlert, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import {
  getAdminGenerations,
  getAdminPortfolios,
  getAdminQuota,
  getAdminStats,
  getAdminTemplates,
  getAdminUsers,
  takedownAdminPortfolio,
  updateAdminTemplate,
  updateAdminUser
} from '../services/api.js';
import { formatRelativeDate } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { LoadingState, PortfolioStatusBadge, StatusBanner } from '../components/Feedback.jsx';
import { QuotaUsageChart } from '../components/charts/Charts.jsx';

export default function AdminPage() {
  const [stats, setStats] = useState(null);
  const [quota, setQuota] = useState({ latest: {}, series: [] });
  const [generations, setGenerations] = useState([]);
  const [portfolios, setPortfolios] = useState([]);
  const [users, setUsers] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('portfolios');
  const [takedownTarget, setTakedownTarget] = useState(null);
  const [takedownReason, setTakedownReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async (searchQuery = '') => {
    setLoading(true);
    setError('');
    try {
      const searchParam = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : '';
      const [s, q, g, p, u, t] = await Promise.all([
        getAdminStats(),
        getAdminQuota(50),
        getAdminGenerations(`?limit=20&sort=-startedAt${searchParam}`),
        getAdminPortfolios(`?limit=50&sort=-updatedAt${searchParam}`),
        getAdminUsers(`?limit=50&sort=-createdAt${searchParam}`),
        getAdminTemplates()
      ]);
      setStats(s);
      setQuota(q || { latest: {}, series: [] });
      setGenerations(g?.items || []);
      setPortfolios(p?.items || []);
      setUsers(u?.items || []);
      setTemplates(Array.isArray(t) ? t : []);
    } catch (err) {
      setError(err.message || 'Failed to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function confirmTakedown(e) {
    e.preventDefault();
    if (!takedownTarget) return;
    if (takedownReason.trim().length < 3) {
      setError('A takedown reason (at least 3 characters) is required.');
      return;
    }

    setBusyId(takedownTarget._id);
    setError('');
    setNotice('');
    try {
      const updated = await takedownAdminPortfolio(takedownTarget._id, {
        action: 'TAKE_DOWN',
        reason: takedownReason.trim()
      });
      setPortfolios((prev) => prev.map((item) => (item._id === updated._id ? { ...item, ...updated } : item)));
      setNotice(`Portfolio /u/${takedownTarget.slug} taken down.`);
      setTakedownTarget(null);
      setTakedownReason('');
    } catch (err) {
      setError(err.message || 'Failed to take down portfolio.');
    } finally {
      setBusyId('');
    }
  }

  async function handleRestore(portfolio) {
    setBusyId(portfolio._id);
    setError('');
    setNotice('');
    try {
      const updated = await takedownAdminPortfolio(portfolio._id, { action: 'RESTORE' });
      setPortfolios((prev) => prev.map((item) => (item._id === updated._id ? { ...item, ...updated } : item)));
      setNotice(`Portfolio /u/${portfolio.slug} restored to READY.`);
    } catch (err) {
      setError(err.message || 'Restore failed.');
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleUser(u) {
    setBusyId(u._id);
    setError('');
    setNotice('');
    try {
      const updated = await updateAdminUser(u._id, { isActive: !u.isActive });
      setUsers((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
      setNotice(`User ${updated.email} is now ${updated.isActive ? 'active' : 'deactivated'}.`);
    } catch (err) {
      setError(err.message || 'Failed to update user.');
    } finally {
      setBusyId('');
    }
  }

  async function handleToggleTemplate(tpl) {
    setBusyId(tpl._id);
    setError('');
    setNotice('');
    try {
      const updated = await updateAdminTemplate(tpl._id, { isActive: !tpl.isActive });
      setTemplates((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
      setNotice(`Template ${updated.key} is now ${updated.isActive ? 'active' : 'disabled'}.`);
    } catch (err) {
      setError(err.message || 'Failed to update template.');
    } finally {
      setBusyId('');
    }
  }

  if (loading) {
    return <LoadingState label="Loading Admin Console…" hint="Fetching platform KPIs, quota samples, and logs." />;
  }

  const latestAppRemaining = quota?.latest?.APP?.remaining ?? stats?.latestQuota?.remaining ?? '—';

  return (
    <div className="page-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Platform Operator</p>
          <h1>Admin Console</h1>
          <p className="dash-sub">Monitor GitHub API quota, generation logs, users, templates, and portfolio moderation.</p>
        </div>
        <form
          className="dash-search"
          onSubmit={(e) => {
            e.preventDefault();
            loadAll(search.trim());
          }}
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slug, name, or email"
            aria-label="Search admin records"
          />
          <button type="submit" className="btn-secondary btn-sm">
            Filter
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => loadAll(search.trim())}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
        </form>
      </section>

      {notice && (
        <StatusBanner variant="success" title="Updated">
          {notice}
        </StatusBanner>
      )}
      {error && (
        <StatusBanner variant="error" title="Admin action failed">
          {error}
        </StatusBanner>
      )}

      <div className="admin-stats">
        <article className="admin-stat-card">
          <span>Total Users</span>
          <strong>{stats?.totalUsers ?? 0}</strong>
        </article>
        <article className="admin-stat-card">
          <span>Total Portfolios</span>
          <strong>{stats?.totalPortfolios ?? 0}</strong>
        </article>
        <article className="admin-stat-card">
          <span>Published</span>
          <strong>{stats?.portfoliosByStatus?.PUBLISHED ?? 0}</strong>
        </article>
        <article className="admin-stat-card">
          <span>Generations</span>
          <strong>{stats?.totalGenerations ?? 0}</strong>
        </article>
        <article className="admin-stat-card">
          <span>API Quota Remaining</span>
          <strong>{latestAppRemaining}</strong>
        </article>
      </div>

      <section className="dash-card">
        <h2>GitHub API Quota Usage Trend</h2>
        <QuotaUsageChart series={quota?.series || []} />
      </section>

      {takedownTarget && (
        <form className="dash-card takedown-box" onSubmit={confirmTakedown}>
          <h3>Take down /u/{takedownTarget.slug}</h3>
          <p className="dash-card-desc">A takedown reason is required and shown to the portfolio owner.</p>
          <div className="dash-sync-form">
            <input
              type="text"
              value={takedownReason}
              onChange={(e) => setTakedownReason(e.target.value)}
              placeholder="Enter moderation reason (min 3 chars)…"
              aria-label="Takedown reason"
            />
            <button type="submit" className="btn-danger btn-sm" disabled={busyId === takedownTarget._id}>
              Confirm Takedown
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                setTakedownTarget(null);
                setTakedownReason('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="editor-tabs" role="tablist" aria-label="Admin sections">
        {[
          ['portfolios', `Portfolios (${portfolios.length})`],
          ['generations', `Generation Logs (${generations.length})`],
          ['users', `Users (${users.length})`],
          ['templates', `Templates (${templates.length})`]
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            className={activeTab === key ? 'is-active' : ''}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'portfolios' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Slug</th>
                <th>Owner</th>
                <th>Template</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {portfolios.map((item) => (
                <tr key={item._id}>
                  <td>
                    <code>/u/{item.slug}</code>
                  </td>
                  <td>{item.ownerId?.email || item.profile?.name || 'Creator'}</td>
                  <td>{item.templateId}</td>
                  <td>
                    <PortfolioStatusBadge status={item.status} />
                  </td>
                  <td>
                    <div className="admin-row-actions">
                      {item.status === 'PUBLISHED' && (
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => navigateTo(`/u/${encodeURIComponent(item.slug)}`)}
                        >
                          <ExternalLink size={13} aria-hidden="true" /> View
                        </button>
                      )}
                      {item.status === 'TAKEN_DOWN' ? (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          disabled={busyId === item._id}
                          onClick={() => handleRestore(item)}
                        >
                          <ShieldCheck size={13} aria-hidden="true" /> Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-secondary btn-sm admin-danger-btn"
                          disabled={busyId === item._id}
                          onClick={() => {
                            setTakedownTarget(item);
                            setTakedownReason('');
                          }}
                        >
                          <ShieldAlert size={13} aria-hidden="true" /> Take Down
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'generations' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Status</th>
                <th>GitHub Calls</th>
                <th>Cache Hits</th>
                <th>AI Tokens</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {generations.map((gen) => (
                <tr key={gen._id}>
                  <td>@{gen.username}</td>
                  <td>
                    <PortfolioStatusBadge status={gen.status} />
                  </td>
                  <td>{gen.githubCalls ?? 0}</td>
                  <td>{gen.cacheHits ?? 0}</td>
                  <td>{gen.aiTokens ?? 0}</td>
                  <td>{formatRelativeDate(gen.startedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>GitHub</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.githubUsername ? `@${u.githubUsername}` : '—'}</td>
                  <td>{u.role}</td>
                  <td>{u.isActive ? 'Active' : 'Disabled'}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={busyId === u._id}
                      onClick={() => handleToggleUser(u)}
                    >
                      {u.isActive ? <UserX size={13} aria-hidden="true" /> : <UserCheck size={13} aria-hidden="true" />}
                      <span>{u.isActive ? 'Deactivate' : 'Activate'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'templates' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Name</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((tpl) => (
                <tr key={tpl._id || tpl.key}>
                  <td>
                    <code>{tpl.key}</code>
                  </td>
                  <td>{tpl.name}</td>
                  <td>{tpl.isActive ? 'Active' : 'Disabled'}</td>
                  <td>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={busyId === tpl._id}
                      onClick={() => handleToggleTemplate(tpl)}
                    >
                      {tpl.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

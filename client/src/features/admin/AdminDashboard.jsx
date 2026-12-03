import { useEffect, useState } from 'react';
import { Activity, AlertOctagon, ShieldCheck, Users } from 'lucide-react';
import {
  getAdminGenerations,
  getAdminPortfolios,
  getAdminQuota,
  getAdminStats,
  getAdminUsers,
  takedownAdminPortfolio,
  updateAdminUser
} from '../../services/api.js';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [quota, setQuota] = useState(null);
  const [generations, setGenerations] = useState([]);
  const [portfolios, setPortfolios] = useState([]);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [reasonDrafts, setReasonDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadAll(searchQuery = '') {
    setLoading(true);
    setError('');
    try {
      const qs = searchQuery ? `?search=${encodeURIComponent(searchQuery)}` : '';
      const [st, qt, gen, pf, usr] = await Promise.all([
        getAdminStats(),
        getAdminQuota(),
        getAdminGenerations('?limit=15'),
        getAdminPortfolios(qs),
        getAdminUsers(qs)
      ]);
      setStats(st);
      setQuota(qt);
      setGenerations(gen?.items || []);
      setPortfolios(pf?.items || []);
      setUsers(usr?.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll('');
  }, []);

  async function handleTakedown(portfolio) {
    setNotice('');
    setError('');
    const isTakenDown = portfolio.status === 'TAKEN_DOWN';
    const reason = (reasonDrafts[portfolio._id] || '').trim();
    if (!isTakenDown && reason.length < 3) {
      setError('Enter a takedown reason (min 3 characters) before taking down a portfolio.');
      return;
    }

    try {
      const updated = await takedownAdminPortfolio(portfolio._id, {
        action: isTakenDown ? 'RESTORE' : 'TAKE_DOWN',
        ...(isTakenDown ? {} : { reason })
      });
      setPortfolios((prev) =>
        prev.map((item) => (item._id === portfolio._id ? { ...item, ...updated } : item))
      );
      setNotice(isTakenDown ? `Restored /u/${portfolio.slug}` : `Taken down /u/${portfolio.slug}`);
    } catch (err) {
      setError(err.message || 'Moderation action failed.');
    }
  }

  async function handleToggleUser(u) {
    setNotice('');
    setError('');
    try {
      const updated = await updateAdminUser(u._id, { isActive: !u.isActive });
      setUsers((prev) => prev.map((item) => (item._id === u._id ? { ...item, ...updated } : item)));
      setNotice(`${updated.email} is now ${updated.isActive ? 'active' : 'disabled'}.`);
    } catch (err) {
      setError(err.message || 'User update failed.');
    }
  }

  if (loading && !stats) return <div className="dash-state">Loading admin dashboard…</div>;

  const quotaSeries = quota?.series || [];
  const maxQuota = Math.max(1, ...quotaSeries.map((q) => q.remaining));

  return (
    <section className="dash-shell">
      <header className="dash-header">
        <div>
          <h2><ShieldCheck size={20} /> Admin Dashboard</h2>
          <p className="dash-sub">Platform KPIs, GitHub quota usage, generation logs, users, and moderation.</p>
        </div>
        <form
          className="dash-search"
          onSubmit={(e) => {
            e.preventDefault();
            loadAll(search);
          }}
        >
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slug, name, or email"
          />
          <button type="submit" className="btn-secondary">Filter</button>
        </form>
      </header>

      {error && <div className="dash-state is-error">{error}</div>}
      {notice && <div className="dash-state is-success">{notice}</div>}

      <div className="kpi-grid">
        <article className="kpi-card">
          <span className="kpi-label"><Users size={15} /> Total Users</span>
          <strong className="kpi-value">{stats?.totalUsers ?? 0}</strong>
        </article>
        <article className="kpi-card">
          <span className="kpi-label"><Activity size={15} /> Portfolios</span>
          <strong className="kpi-value">{stats?.totalPortfolios ?? 0}</strong>
        </article>
        <article className="kpi-card">
          <span className="kpi-label"><Activity size={15} /> Generations</span>
          <strong className="kpi-value">{stats?.totalGenerations ?? 0}</strong>
        </article>
        <article className="kpi-card">
          <span className="kpi-label"><AlertOctagon size={15} /> GitHub Quota Left</span>
          <strong className="kpi-value">{stats?.latestQuota?.remaining ?? 'N/A'}</strong>
        </article>
      </div>

      <div className="dash-card">
        <h3>GitHub API Quota History</h3>
        {quotaSeries.length === 0 ? (
          <p className="dash-empty">No quota samples recorded yet.</p>
        ) : (
          <div className="bar-chart">
            {quotaSeries.map((q, idx) => (
              <div className="bar-col" key={q._id || idx} title={`${q.tokenType}: ${q.remaining} remaining`}>
                <div
                  className="bar-fill"
                  style={{ height: `${Math.max(8, Math.round((q.remaining / maxQuota) * 120))}px` }}
                />
                <span className="bar-count">{q.remaining}</span>
                <span className="bar-label">{q.tokenType}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="dash-card">
        <h3>Recent Generation Logs</h3>
        {generations.length === 0 ? (
          <p className="dash-empty">No generations logged yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Status</th>
                  <th>GitHub Calls</th>
                  <th>Cache Hits</th>
                  <th>AI Tokens</th>
                </tr>
              </thead>
              <tbody>
                {generations.map((g) => (
                  <tr key={g._id}>
                    <td>{g.username}</td>
                    <td><span className={`pill pill-${g.status}`}>{g.status}</span></td>
                    <td>{g.githubCalls}</td>
                    <td>{g.cacheHits}</td>
                    <td>{g.aiTokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="dash-card">
        <h3>Portfolios Moderation</h3>
        <div className="table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Slug</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Reason & Action</th>
              </tr>
            </thead>
            <tbody>
              {portfolios.map((p) => (
                <tr key={p._id}>
                  <td>/u/{p.slug}</td>
                  <td>{p.ownerId?.email || p.profile?.name || 'Creator'}</td>
                  <td><span className={`pill pill-${p.status}`}>{p.status}</span></td>
                  <td className="action-cell">
                    {p.status !== 'TAKEN_DOWN' && (
                      <input
                        type="text"
                        placeholder="Takedown reason"
                        value={reasonDrafts[p._id] || ''}
                        onChange={(e) => setReasonDrafts((prev) => ({ ...prev, [p._id]: e.target.value }))}
                      />
                    )}
                    <button
                      type="button"
                      className={p.status === 'TAKEN_DOWN' ? 'btn-secondary' : 'remove-btn'}
                      onClick={() => handleTakedown(p)}
                    >
                      {p.status === 'TAKEN_DOWN' ? 'Restore' : 'Take Down'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dash-card">
        <h3>Users</h3>
        <div className="table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>State</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.isActive !== false ? 'Active' : 'Disabled'}</td>
                  <td>
                    <button type="button" className="btn-secondary" onClick={() => handleToggleUser(u)}>
                      {u.isActive !== false ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

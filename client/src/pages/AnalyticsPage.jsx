import { useEffect, useState } from 'react';
import { BarChart3, Download, Eye, MousePointerClick } from 'lucide-react';
import { getMyAnalytics } from '../services/api.js';
import { navigateTo } from '../utils/router.js';
import { EmptyState, LoadingState, StatusBanner } from '../components/Feedback.jsx';
import { ViewsLineChart } from '../components/charts/Charts.jsx';

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getMyAnalytics(days)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  if (loading) {
    return <LoadingState label="Loading portfolio analytics…" hint="Aggregating views, downloads, and click events." />;
  }

  if (error) {
    return (
      <div className="page-stack">
        <StatusBanner variant="error" title="Analytics unavailable">
          {error}
        </StatusBanner>
        <EmptyState
          title="No analytics data yet"
          description="Generate and publish your portfolio first to start collecting deduplicated daily views and clicks."
          action={
            <button type="button" className="btn-primary" onClick={() => navigateTo('/app')}>
              Back to Dashboard
            </button>
          }
        />
      </div>
    );
  }

  const maxProjectClicks = Math.max(1, ...(data?.topProjects || []).map((p) => p.clicks || 0));

  return (
    <div className="page-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Creator Analytics</p>
          <h1>Portfolio Traffic &amp; Engagement</h1>
          <p className="dash-sub">Daily views are deduplicated per visitor hash without storing raw IP addresses.</p>
        </div>

        <select
          aria-label="Analytics date window"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="compact-select"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </section>

      <div className="admin-stats">
        <article className="admin-stat-card">
          <span>
            <Eye size={14} aria-hidden="true" /> Total Views
          </span>
          <strong>{data?.totalViews ?? 0}</strong>
        </article>
        <article className="admin-stat-card">
          <span>
            <Download size={14} aria-hidden="true" /> Resume Downloads
          </span>
          <strong>{data?.totalDownloads ?? 0}</strong>
        </article>
        <article className="admin-stat-card">
          <span>
            <MousePointerClick size={14} aria-hidden="true" /> Project Clicks
          </span>
          <strong>{data?.totalProjectClicks ?? 0}</strong>
        </article>
      </div>

      <section className="dash-card">
        <h2>
          <BarChart3 size={16} aria-hidden="true" /> Views Over Time ({days} days)
        </h2>
        <ViewsLineChart data={data?.viewsByDay || []} label="Views per day" />
      </section>

      <div className="dash-grid">
        <section className="dash-card">
          <h2>Top Clicked Projects</h2>
          {!data?.topProjects?.length ? (
            <p className="dash-card-desc">No project link clicks recorded yet.</p>
          ) : (
            <ul className="analytics-bars">
              {data.topProjects.map((proj) => (
                <li key={proj.projectId}>
                  <div className="analytics-bar-head">
                    <strong>{proj.title}</strong>
                    <span>{proj.clicks} clicks</span>
                  </div>
                  <div className="analytics-bar-track">
                    <div
                      className="analytics-bar-fill"
                      style={{ width: `${Math.round((proj.clicks / maxProjectClicks) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dash-card">
          <h2>Top Referrers</h2>
          {!data?.topReferrers?.length ? (
            <p className="dash-card-desc">No referrer traffic recorded yet.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Referrer</th>
                    <th>Views</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topReferrers.map((ref) => (
                    <tr key={ref.referrer}>
                      <td>{ref.referrer || 'direct'}</td>
                      <td>{ref.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

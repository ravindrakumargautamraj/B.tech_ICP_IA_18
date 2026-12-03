import { useEffect, useState } from 'react';
import { BarChart3, Download, Eye, ExternalLink, MousePointerClick } from 'lucide-react';
import { getMyAnalytics } from '../../services/api.js';

export default function AnalyticsDashboard() {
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

  if (loading) return <div className="dash-state">Loading portfolio analytics…</div>;
  if (error) return <div className="dash-state is-error">{error}</div>;

  const viewsByDay = data?.viewsByDay || [];
  const maxDayViews = Math.max(1, ...viewsByDay.map((d) => d.views));

  return (
    <section className="dash-shell">
      <header className="dash-header">
        <div>
          <h2><BarChart3 size={20} /> Portfolio Analytics</h2>
          <p className="dash-sub">Daily unique views, resume downloads, clicked projects, and referrers.</p>
        </div>
        <select
          aria-label="Analytics range"
          className="dash-select"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </header>

      <div className="kpi-grid">
        <article className="kpi-card">
          <span className="kpi-label"><Eye size={15} /> Total Views</span>
          <strong className="kpi-value">{data?.totalViews ?? 0}</strong>
        </article>
        <article className="kpi-card">
          <span className="kpi-label"><Download size={15} /> Resume Downloads</span>
          <strong className="kpi-value">{data?.totalDownloads ?? 0}</strong>
        </article>
        <article className="kpi-card">
          <span className="kpi-label"><MousePointerClick size={15} /> Project Clicks</span>
          <strong className="kpi-value">{data?.totalProjectClicks ?? 0}</strong>
        </article>
      </div>

      <div className="dash-card">
        <h3>Views Over Time</h3>
        {viewsByDay.length === 0 ? (
          <p className="dash-empty">No view events recorded in this period yet.</p>
        ) : (
          <div className="bar-chart" role="img" aria-label="Views per day chart">
            {viewsByDay.map((entry) => (
              <div className="bar-col" key={entry.date} title={`${entry.date}: ${entry.views} views`}>
                <div
                  className="bar-fill"
                  style={{ height: `${Math.max(8, Math.round((entry.views / maxDayViews) * 140))}px` }}
                />
                <span className="bar-count">{entry.views}</span>
                <span className="bar-label">{entry.date.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="dash-two-col">
        <div className="dash-card">
          <h3>Top Clicked Projects</h3>
          {(data?.topProjects || []).length === 0 ? (
            <p className="dash-empty">No project clicks recorded yet.</p>
          ) : (
            <ul className="dash-list">
              {data.topProjects.map((proj) => (
                <li key={proj.projectId}>
                  <span>{proj.title}</span>
                  <strong>{proj.clicks} clicks</strong>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="dash-card">
          <h3>Top Referrers</h3>
          {(data?.topReferrers || []).length === 0 ? (
            <p className="dash-empty">No referrer data yet.</p>
          ) : (
            <ul className="dash-list">
              {data.topReferrers.map((ref) => (
                <li key={ref.referrer}>
                  <span><ExternalLink size={13} /> {ref.referrer}</span>
                  <strong>{ref.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

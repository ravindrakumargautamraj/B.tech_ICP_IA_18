import { computeLanguageBreakdown } from '../../utils/portfolio.js';

export function LanguageDonutChart({ languages = {}, title = 'Top Languages' }) {
  const slices = computeLanguageBreakdown(languages, 6);

  if (slices.length === 0) {
    return (
      <div className="chart-empty">
        <p>No language statistics available yet.</p>
      </div>
    );
  }

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let cumulativePercent = 0;

  return (
    <div className="donut-wrap" aria-label={title}>
      <svg className="donut-svg" viewBox="0 0 120 120" role="img" aria-label={`${title} breakdown`}>
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeWidth="16"
        />
        {slices.map((slice) => {
          const dashLength = (slice.percent / 100) * circumference;
          const dashOffset = -((cumulativePercent / 100) * circumference);
          cumulativePercent += slice.percent;
          return (
            <circle
              key={slice.name}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth="16"
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 60 60)"
            >
              <title>{`${slice.name}: ${slice.percent}%`}</title>
            </circle>
          );
        })}
        <text x="60" y="57" textAnchor="middle" className="donut-center-num">
          {slices.length}
        </text>
        <text x="60" y="71" textAnchor="middle" className="donut-center-lbl">
          langs
        </text>
      </svg>

      <ul className="donut-legend">
        {slices.map((slice) => (
          <li key={slice.name}>
            <span className="legend-dot" style={{ background: slice.color }} aria-hidden="true" />
            <span className="legend-name">{slice.name}</span>
            <span className="legend-pct">{slice.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function getContributionLevel(count) {
  if (!count || count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  if (count <= 10) return 3;
  return 4;
}

export function ContributionHeatmap({ contributions }) {
  const weeks = Array.isArray(contributions?.weeks) ? contributions.weeks : [];

  if (weeks.length === 0) {
    return (
      <div className="chart-empty">
        <p>Contribution heatmap requires a GitHub token (set GITHUB_APP_TOKEN or sign in with GitHub).</p>
      </div>
    );
  }

  const visibleWeeks = weeks.slice(-52);

  return (
    <div className="heatmap-wrap" aria-label="GitHub contribution heatmap">
      <div className="heatmap-head">
        <span>
          <strong>{contributions.totalContributions ?? 0}</strong> contributions in the last year
        </span>
        <span className="heatmap-scale" aria-hidden="true">
          Less
          <i className="hm-cell lvl-0" />
          <i className="hm-cell lvl-1" />
          <i className="hm-cell lvl-2" />
          <i className="hm-cell lvl-3" />
          <i className="hm-cell lvl-4" />
          More
        </span>
      </div>

      <div className="heatmap-scroll">
        <div className="heatmap-grid" role="grid" aria-label="Yearly GitHub activity">
          {visibleWeeks.map((week, wIdx) => (
            <div key={wIdx} className="heatmap-col" role="row">
              {(week.contributionDays || []).map((day, dIdx) => {
                const count = Number(day.contributionCount || 0);
                const level = getContributionLevel(count);
                return (
                  <span
                    key={day.date || `${wIdx}-${dIdx}`}
                    className={`hm-cell lvl-${level}`}
                    role="gridcell"
                    title={`${day.date || 'Date'}: ${count} contribution${count === 1 ? '' : 's'}`}
                    aria-label={`${day.date || 'Date'}: ${count} contributions`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ViewsLineChart({ data = [], valueKey = 'views', label = 'Views over time', stroke = '#4F46E5' }) {
  if (!Array.isArray(data) || data.length === 0) {
    return (
      <div className="chart-empty">
        <p>No time-series data recorded yet.</p>
      </div>
    );
  }

  const width = 560;
  const height = 190;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const values = data.map((d) => Number(d[valueKey] ?? 0));
  const maxVal = Math.max(1, ...values);

  const points = data.map((d, i) => {
    const x = data.length === 1 ? padLeft + innerW / 2 : padLeft + (i / (data.length - 1)) * innerW;
    const y = padTop + innerH - ((Number(d[valueKey] ?? 0)) / maxVal) * innerH;
    return { x, y, raw: d };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${padLeft},${padTop + innerH} ${polyline} ${points[points.length - 1].x.toFixed(1)},${padTop + innerH}`;

  return (
    <div className="linechart-wrap" aria-label={label}>
      <svg viewBox={`0 0 ${width} ${height}`} className="linechart-svg" role="img" aria-label={label}>
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + innerH - ratio * innerH;
          const tick = Math.round(ratio * maxVal);
          return (
            <g key={ratio}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#242936" strokeDasharray="3 3" />
              <text x={padLeft - 6} y={y + 4} textAnchor="end" className="chart-axis-text">
                {tick}
              </text>
            </g>
          );
        })}

        <polygon points={area} fill={stroke} fillOpacity="0.16" />
        <polyline fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={polyline} />

        {points.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="4" fill={stroke}>
              <title>{`${p.raw.date || p.raw.label || idx + 1}: ${p.raw[valueKey]}`}</title>
            </circle>
          </g>
        ))}

        <text x={padLeft} y={height - 6} className="chart-axis-text">
          {String(data[0].date || data[0].label || '').slice(0, 10)}
        </text>
        {data.length > 1 && (
          <text x={width - padRight} y={height - 6} textAnchor="end" className="chart-axis-text">
            {String(data[data.length - 1].date || data[data.length - 1].label || '').slice(0, 10)}
          </text>
        )}
      </svg>
    </div>
  );
}

export function QuotaUsageChart({ series = [] }) {
  const formatted = (Array.isArray(series) ? series : [])
    .filter((s) => typeof s?.remaining === 'number')
    .map((s) => ({
      date: s.sampledAt ? new Date(s.sampledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
      remaining: s.remaining
    }));

  return (
    <ViewsLineChart
      data={formatted}
      valueKey="remaining"
      label="GitHub API remaining quota"
      stroke="#A3E635"
    />
  );
}

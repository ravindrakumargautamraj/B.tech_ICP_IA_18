import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Circle, Loader2, PenSquare, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getGenerationStreamUrl, startGeneration } from '../services/api.js';
import { navigateTo, parseQueryParams } from '../utils/router.js';
import { validateGithubUsername } from '../utils/validation.js';
import { StatusBanner } from '../components/Feedback.jsx';

const PIPELINE_STEPS = [
  { key: 'FETCH_PROFILE', label: 'Fetching GitHub profile' },
  { key: 'FETCH_REPOS', label: 'Listing public repositories' },
  { key: 'FETCH_READMES', label: 'Reading top candidate READMEs' },
  { key: 'SCORE_REPOS', label: 'Scoring & ranking top 6 featured projects' },
  { key: 'AI_DESCRIBE', label: 'Writing concise AI descriptions & bio' },
  { key: 'BUILD_PORTFOLIO', label: 'Saving snapshot & building portfolio' }
];

export default function GeneratePage() {
  const { user } = useAuth();
  const initialQueryUser = parseQueryParams().username || user?.githubUsername || '';
  const [username, setUsername] = useState(initialQueryUser);
  const [running, setRunning] = useState(false);
  const [stepsState, setStepsState] = useState({});
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const sourceRef = useRef(null);
  const autoStartedRef = useRef(false);

  function closeStream() {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
    }
  }

  useEffect(() => () => closeStream(), []);

  async function runGeneration(targetUsername) {
    setError('');
    setSummary(null);

    const check = validateGithubUsername(targetUsername);
    if (!check.valid) {
      setError(check.error);
      return;
    }

    closeStream();
    setStepsState({});
    setRunning(true);

    try {
      const job = await startGeneration(check.value);
      const streamUrl = getGenerationStreamUrl(job.jobId);
      const es = new EventSource(streamUrl);
      sourceRef.current = es;

      es.addEventListener('step', (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          setStepsState((prev) => ({
            ...prev,
            [payload.step]: {
              status: payload.status,
              ms: payload.ms,
              count: payload.count,
              done: payload.done,
              total: payload.total,
              featured: payload.featured,
              cacheHit: payload.cacheHit
            }
          }));
        } catch {
          // Ignore malformed event frame
        }
      });

      es.addEventListener('complete', (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          setSummary(payload);
        } catch {
          setSummary({ completed: true });
        }
        setRunning(false);
        closeStream();
      });

      es.addEventListener('error', (ev) => {
        if (ev?.data) {
          try {
            const payload = JSON.parse(ev.data);
            setError(payload.message || 'Portfolio generation failed.');
          } catch {
            setError('Portfolio generation failed.');
          }
          setRunning(false);
          closeStream();
        } else if (es.readyState === EventSource.CLOSED) {
          setRunning(false);
        }
      });
    } catch (err) {
      setError(err.message || 'Could not start generation job.');
      setRunning(false);
    }
  }

  useEffect(() => {
    const queryUser = parseQueryParams().username;
    if (queryUser && !autoStartedRef.current) {
      autoStartedRef.current = true;
      setUsername(queryUser);
      runGeneration(queryUser);
    }
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    runGeneration(username);
  }

  return (
    <div className="page-stack">
      <section className="dash-header">
        <div>
          <p className="dash-kicker">Generation Pipeline (SSE)</p>
          <h1>Generate Portfolio from GitHub</h1>
          <p className="dash-sub">
            Fetches profile and paginated repositories, ranks top projects, generates AI summaries, and preserves manual edits.
          </p>
        </div>
      </section>

      <section className="dash-card">
        <form className="dash-sync-form" onSubmit={handleSubmit} noValidate>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter GitHub username (e.g. aman-codes)"
            aria-label="GitHub username"
            disabled={running}
          />
          <button type="submit" className="btn-primary btn-sm" disabled={running}>
            <Sparkles size={15} aria-hidden="true" />
            <span>{running ? 'Generating…' : 'Start Generation'}</span>
          </button>
        </form>

        {error && (
          <div style={{ marginTop: 14 }}>
            <StatusBanner
              variant="error"
              title="Generation failed"
              action={
                <button type="button" className="btn-secondary btn-sm" onClick={() => runGeneration(username)}>
                  Retry
                </button>
              }
            >
              {error}
            </StatusBanner>
          </div>
        )}

        <ol className="sse-checklist" aria-label="Live generation steps">
          {PIPELINE_STEPS.map((step) => {
            const info = stepsState[step.key];
            const status = info?.status || 'pending';
            return (
              <li key={step.key} className={`sse-step is-${status}`}>
                <span className="sse-step-icon" aria-hidden="true">
                  {status === 'done' && <CheckCircle2 size={18} />}
                  {status === 'running' && <Loader2 size={18} className="spin" />}
                  {status === 'failed' && <AlertCircle size={18} />}
                  {status === 'pending' && <Circle size={18} />}
                </span>
                <div className="sse-step-body">
                  <strong>{step.label}</strong>
                  <small>
                    {info?.cacheHit && 'Served from TTL cache · '}
                    {typeof info?.count === 'number' && `${info.count} items · `}
                    {typeof info?.done === 'number' && typeof info?.total === 'number' && `${info.done}/${info.total} · `}
                    {typeof info?.featured === 'number' && `${info.featured} featured · `}
                    {typeof info?.ms === 'number' ? `${info.ms} ms` : status === 'running' ? 'In progress…' : ''}
                  </small>
                </div>
              </li>
            );
          })}
        </ol>

        {summary && (
          <div className="sse-summary">
            <StatusBanner variant="success" title="Portfolio ready">
              Featured projects: <strong>{summary.featured ?? 0}</strong> · GitHub API calls:{' '}
              <strong>{summary.githubCalls ?? 0}</strong> · Cache hits: <strong>{summary.cacheHits ?? 0}</strong>
              {summary.aiPending ? ' · Fallback descriptions used (AI key unavailable).' : ''}
            </StatusBanner>
            <div className="guard-actions" style={{ marginTop: 12 }}>
              <button type="button" className="btn-primary" onClick={() => navigateTo('/app/editor')}>
                <PenSquare size={15} aria-hidden="true" /> Open in Editor
              </button>
              <button type="button" className="btn-secondary" onClick={() => navigateTo('/app')}>
                Go to Dashboard
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

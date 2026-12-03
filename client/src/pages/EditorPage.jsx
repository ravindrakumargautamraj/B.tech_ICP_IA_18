import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { getMyPortfolio, updateMyPortfolio } from '../services/api.js';
import { loadLocalDraft, normalizePortfolio, saveLocalDraft } from '../utils/portfolio.js';
import { navigateTo } from '../utils/router.js';
import { LoadingState, StatusBanner } from '../components/Feedback.jsx';
import { createDemoPortfolio } from '../components/templates/PortfolioTemplates.jsx';
import Editor from '../features/editor/Editor.jsx';

export default function EditorPage() {
  const { token } = useAuth();
  const [portfolio, setPortfolio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const remote = await getMyPortfolio(token);
        if (!active) return;
        const normalized = remote ? normalizePortfolio(remote) : loadLocalDraft() || createDemoPortfolio();
        setPortfolio(normalized);
        saveLocalDraft(normalized);
      } catch (err) {
        if (!active) return;
        const local = loadLocalDraft() || createDemoPortfolio();
        setPortfolio(local);
        if (err.isEndpointUnavailable) {
          setNotice(
            'Backend dependency: /api/v1/portfolios/me is not mounted yet in server/src/app.js. Edits are saved to your local draft and synced automatically once the route is active.'
          );
        } else {
          setNotice(err.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSave(patch) {
    saveLocalDraft(patch);
    try {
      const saved = await updateMyPortfolio(token, patch);
      const normalized = normalizePortfolio(saved);
      setPortfolio(normalized);
      saveLocalDraft(normalized);
      return { message: 'Saved to backend portfolio!' };
    } catch (err) {
      if (err.isEndpointUnavailable || err.isNetworkError) {
        return {
          message: 'Saved to local browser draft (backend PATCH /api/v1/portfolios/me is not active yet).'
        };
      }
      throw err;
    }
  }

  if (loading) {
    return <LoadingState label="Loading portfolio editor…" hint="Fetching your saved portfolio fields." />;
  }

  return (
    <div className="editor-page-shell">
      <div className="public-bar" style={{ paddingTop: 22 }}>
        <button type="button" className="btn-ghost btn-sm" onClick={() => navigateTo('/dashboard')}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to Dashboard
        </button>
        {portfolio?.slug && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => navigateTo(`/u/${encodeURIComponent(portfolio.slug)}`)}
          >
            Preview /u/{portfolio.slug}
          </button>
        )}
      </div>

      {notice && (
        <div style={{ marginTop: 14 }}>
          <StatusBanner variant="warning" title="Draft mode">
            {notice}
          </StatusBanner>
        </div>
      )}

      <Editor initialPortfolio={portfolio} onSave={handleSave} />
    </div>
  );
}

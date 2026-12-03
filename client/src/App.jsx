import { useState } from 'react';
import { Sparkles, ArrowRight, Code2 } from 'lucide-react';
import { generatePreview } from './services/api.js';
import Editor from './features/editor/Editor';

export default function App() {
  const [username, setUsername] = useState('');
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleGenerate(e) {
    e.preventDefault();
    setError(''); setProfile(null);
    if (!username.trim()) return setError('Please enter a GitHub username.');
    setLoading(true);
    try {
      const data = await generatePreview(username.trim());
      setProfile(data);
    } catch (err) {
      setError(err.message || 'Could not generate preview. Check that the backend is running.');
    } finally { setLoading(false); }
  }

  return <main className="page">
    <nav className="nav"><div className="brand"><span className="brand-icon"><Code2 size={20}/></span> DevFolio AI</div><a href="#how">How it works</a></nav>
    <section className="hero">
      <div className="eyebrow"><Sparkles size={15}/> YOUR GITHUB, REIMAGINED</div>
      <h1>Turn your GitHub into a <span>career-ready portfolio.</span></h1>
      <p className="subtitle">Enter your GitHub username. Get your developer profile and best projects in one place.</p>
      <form className="search" onSubmit={handleGenerate}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg><input value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter GitHub username" aria-label="GitHub username"/>
        <button disabled={loading}>{loading ? 'Generating…' : 'Generate'} <ArrowRight size={17}/></button>
      </form>
      {error && <p className="error">{error}</p>}
      {profile && <section className="profile">
        <img src={profile.avatar_url} alt="GitHub avatar"/>
        <div><h2>{profile.name || profile.login}</h2><p>{profile.bio || 'No bio added yet.'}</p><a href={profile.html_url} target="_blank" rel="noreferrer">View GitHub profile</a></div>
      </section>}
      <div className="hint">Free preview · Public GitHub data · No setup required</div>
    </section>
    <section id="how" className="steps"><h2>From repositories to portfolio</h2><div className="step-grid">
      <article><b>01</b><h3>Connect GitHub</h3><p>Fetch public profile and repository data.</p></article>
      <article><b>02</b><h3>AI improves content</h3><p>Create clear project summaries and skill tags.</p></article>
      <article><b>03</b><h3>Publish your story</h3><p>Choose a template and share your portfolio.</p></article>
    </div></section>
    <footer>Built by the GitHub Portfolio Generator team</footer>
  </main>;
}

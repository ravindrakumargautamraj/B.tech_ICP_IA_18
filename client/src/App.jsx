
import Editor from './features/editor/Editor'
import './App.css'

function App() {
  const handleSave = async (data) => {
    console.log('Portfolio Data:', data)
    alert('Portfolio data received successfully!')
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Portfolio Builder</h1>
        <p>Create and manage your professional portfolio</p>
      </header>

      <main className="app-main">
        <Editor
          initialBio=""
          onSave={handleSave}
        />
      </main>
    </div>
  )
}

export default App

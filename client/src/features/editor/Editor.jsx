
import './editor.css'
import { useState } from 'react'

export default function Editor({
  initialBio = '',
  onSave = async () => {}
}) {
  const [form, setForm] = useState({
    name: '',
    email: '',
    role: '',
    bio: initialBio,
    skills: [],
    projects: [],
    github: '',
    linkedin: '',
    website: ''
  })

  const [skillInput, setSkillInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const updateField = (field, value) => {
    setForm(prev => ({
      ...prev,
      [field]: value
    }))
  }

  // Add skill
  const addSkill = () => {
    const skill = skillInput.trim()

    if (!skill || form.skills.includes(skill)) return

    updateField('skills', [...form.skills, skill])
    setSkillInput('')
  }

  // Remove skill
  const removeSkill = (skill) => {
    updateField(
      'skills',
      form.skills.filter(item => item !== skill)
    )
  }

  // Add project
  const addProject = () => {
    updateField('projects', [
      ...form.projects,
      {
        title: '',
        description: '',
        link: ''
      }
    ])
  }

  // Update project
  const updateProject = (index, field, value) => {
    const updatedProjects = [...form.projects]

    updatedProjects[index][field] = value

    updateField('projects', updatedProjects)
  }

  // Remove project
  const removeProject = (index) => {
    updateField(
      'projects',
      form.projects.filter((_, i) => i !== index)
    )
  }

  // Save portfolio
  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')

    try {
      await onSave({
        ...form,
        bio: {
          value: form.bio,
          isEdited: true
        }
      })

      setMessage('Portfolio saved successfully!')
    } catch (error) {
      setMessage('Something went wrong while saving.')
      console.error(error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="editor-panel" onSubmit={save}>
      <h2>Portfolio Editor</h2>

      {/* Personal Information */}
      <div className="editor-group">
        <h3>Personal Information</h3>

        <label>Full Name</label>
        <input
          type="text"
          placeholder="Enter your full name"
          value={form.name}
          onChange={e => updateField('name', e.target.value)}
        />

        <label>Email Address</label>
        <input
          type="email"
          placeholder="Enter your email"
          value={form.email}
          onChange={e => updateField('email', e.target.value)}
        />

        <label>Professional Role</label>
        <input
          type="text"
          placeholder="e.g. Full Stack Developer"
          value={form.role}
          onChange={e => updateField('role', e.target.value)}
        />
      </div>

      {/* About Me */}
      <div className="editor-group">
        <h3>About Me</h3>

        <textarea
          placeholder="Write something about yourself..."
          value={form.bio}
          onChange={e => updateField('bio', e.target.value)}
          rows={5}
        />
      </div>

      {/* Skills */}
      <div className="editor-group">
        <h3>Skills</h3>

        <div className="editor-inline">
          <input
            type="text"
            placeholder="Enter a skill"
            value={skillInput}
            onChange={e => setSkillInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addSkill()
              }
            }}
          />

          <button type="button" onClick={addSkill}>
            Add
          </button>
        </div>

        <div className="skill-list">
          {form.skills.map((skill, index) => (
            <span className="skill-tag" key={index}>
              {skill}
              <button
                type="button"
                onClick={() => removeSkill(skill)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Projects */}
      <div className="editor-group">
        <h3>Projects</h3>

        {form.projects.map((project, index) => (
          <div className="project-form" key={index}>
            <label>Project Name</label>

            <input
              type="text"
              placeholder="Project title"
              value={project.title}
              onChange={e =>
                updateProject(index, 'title', e.target.value)
              }
            />

            <label>Description</label>

            <textarea
              placeholder="Describe your project"
              value={project.description}
              onChange={e =>
                updateProject(index, 'description', e.target.value)
              }
              rows={3}
            />

            <label>Project Link</label>

            <input
              type="url"
              placeholder="https://github.com/..."
              value={project.link}
              onChange={e =>
                updateProject(index, 'link', e.target.value)
              }
            />

            <button
              type="button"
              className="remove-btn"
              onClick={() => removeProject(index)}
            >
              Remove Project
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={addProject}
        >
          + Add Project
        </button>
      </div>

      {/* Social Links */}
      <div className="editor-group">
        <h3>Social Links</h3>

        <label>GitHub</label>
        <input
          type="url"
          placeholder="https://github.com/username"
          value={form.github}
          onChange={e => updateField('github', e.target.value)}
        />

        <label>LinkedIn</label>
        <input
          type="url"
          placeholder="https://linkedin.com/in/username"
          value={form.linkedin}
          onChange={e => updateField('linkedin', e.target.value)}
        />

        <label>Personal Website</label>
        <input
          type="url"
          placeholder="https://yourwebsite.com"
          value={form.website}
          onChange={e => updateField('website', e.target.value)}
        />
      </div>

      {/* Save */}
      <button
        type="submit"
        disabled={saving}
        className="save-btn"
      >
        {saving ? 'Saving...' : 'Save Portfolio'}
      </button>

      {message && (
        <p className="save-message" role="status">
          {message}
        </p>
      )}
    </form>
  )
}

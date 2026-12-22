import { useEffect, useState } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

function App() {
  const [mode, setMode] = useState('login')
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('joineazy_user')
    return saved ? JSON.parse(saved) : null
  })
  const [token, setToken] = useState(() => localStorage.getItem('joineazy_token'))
  const [form, setForm] = useState({
    name: '', email: '', password: '', studentId: '', adminCode: ''
  })
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [assignments, setAssignments] = useState([])
  const [group, setGroup] = useState(null)
  const [groupName, setGroupName] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [showConfirm, setShowConfirm] = useState(null)
  const [newAssignment, setNewAssignment] = useState({
    title: '', description: '', dueDate: '', onedriveLink: ''
  })

  const request = async (path, options = {}, authToken = token) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers
      }
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || data.error || 'Something went wrong')
    return data
  }

  const loadDashboard = async (role = user?.role, authToken = token) => {
    try {
      if (role === 'student') {
        const [items, myGroup] = await Promise.all([
          request('/assignments', {}, authToken),
          request('/groups/my', {}, authToken)
        ])
        setAssignments(items)
        setGroup(myGroup.group ? { ...myGroup.group, members: myGroup.members } : null)
      } else {
        setAssignments(await request('/assignments/admin', {}, authToken))
      }
    } catch (error) {
      setMessage(error.message)
    }
  }

  const handleAuth = async (event) => {
    event.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register'
      const body = mode === 'login'
        ? { email: form.email, password: form.password }
        : form

      const data = await request(path, {
        method: 'POST',
        body: JSON.stringify(body)
      })

      if (mode === 'register') {
        setMessage('Account created! Please log in.')
        setMode('login')
      } else {
        setToken(data.token)
        setUser(data.user)
        localStorage.setItem('joineazy_token', data.token)
        localStorage.setItem('joineazy_user', JSON.stringify(data.user))
        await loadDashboard(data.user.role, data.token)
      }
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user && token) {
      loadDashboard(user.role, token)
    }
  }, [])

  const logout = () => {
    localStorage.removeItem('joineazy_token')
    localStorage.removeItem('joineazy_user')
    setToken(null)
    setUser(null)
    setAssignments([])
    setGroup(null)
    setMessage('')
  }

  const createGroup = async (event) => {
    event.preventDefault()
    try {
      await request('/groups', {
        method: 'POST',
        body: JSON.stringify({ name: groupName })
      })
      setGroupName('')
      setMessage('Group created successfully!')
      await loadDashboard()
    } catch (error) {
      setMessage(error.message)
    }
  }

  const addMember = async (event) => {
    event.preventDefault()
    try {
      await request(`/groups/${group.group_id}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: memberEmail })
      })
      setMemberEmail('')
      setMessage('Member added successfully!')
      await loadDashboard()
    } catch (error) {
      setMessage(error.message)
    }
  }

  const confirmSubmission = async (id) => {
    try {
      await request(`/assignments/${id}/confirm`, { method: 'POST' })
      setShowConfirm(null)
      setMessage('Submission confirmed successfully!')
      await loadDashboard()
    } catch (error) {
      setMessage(error.message)
      setShowConfirm(null)
    }
  }

  const createAssignment = async (event) => {
    event.preventDefault()
    try {
      await request('/assignments', {
        method: 'POST',
        body: JSON.stringify({
          ...newAssignment,
          assignToAll: true,
          dueDate: new Date(newAssignment.dueDate).toISOString()
        })
      })
      setNewAssignment({ title: '', description: '', dueDate: '', onedriveLink: '' })
      setMessage('Assignment created successfully!')
      await loadDashboard()
    } catch (error) {
      setMessage(error.message)
    }
  }

  if (!user) {
    return (
      <main className="auth-page">
        <section className="auth-intro">
          <div className="brand"><span className="brand-icon">J</span> Joineazy</div>
          <div className="intro-content">
            <span className="eyebrow">LEARN. COLLABORATE. SUBMIT.</span>
            <h1>Make teamwork<br />feel <span>effortless.</span></h1>
            <p>One place to manage student groups, assignments and submission progress.</p>
            <div className="intro-points">
              <div>✓ Organize your project groups</div>
              <div>✓ Keep assignments in one place</div>
              <div>✓ Track submission progress</div>
            </div>
          </div>
          <p className="intro-footer">A simpler way to work together.</p>
        </section>

        <section className="auth-panel">
          <div className="auth-card">
            <div className="mobile-brand brand"><span className="brand-icon">J</span> Joineazy</div>
            <span className="eyebrow">YOUR WORKSPACE AWAITS</span>
            <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="muted">
              {mode === 'login' ? 'Sign in to continue to your dashboard.' : 'Join your classroom workspace today.'}
            </p>

            <div className="auth-tabs">
              <button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setMessage('') }}>Sign in</button>
              <button className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setMessage('') }}>Register</button>
            </div>

            <form onSubmit={handleAuth} className="form">
              {mode === 'register' && (
                <>
                  <label>Full name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Your full name" /></label>
                  <label>Student ID (students only)<input value={form.studentId} onChange={e => setForm({ ...form, studentId: e.target.value })} placeholder="e.g. STU001" /></label>
                </>
              )}
              <label>Email address<input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
              <label>Password<input required type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" /></label>
              {mode === 'register' && (
                <label>Professor/Admin code (leave blank for student)<input type="password" value={form.adminCode} onChange={e => setForm({ ...form, adminCode: e.target.value })} placeholder="Admin code, if provided" /></label>
              )}
              {message && <div className="notice">{message}</div>}
              <button className="primary-btn" disabled={loading}>{loading ? 'Please wait...' : mode === 'login' ? 'Sign in to dashboard →' : 'Create account →'}</button>
            </form>
            <p className="auth-note">By continuing, you agree to use this workspace responsibly.</p>
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="brand"><span className="brand-icon">J</span> Joineazy</div>
        <div className="side-label">WORKSPACE</div>
        <div className="side-link selected">▦ &nbsp; Dashboard</div>
        <div className="side-bottom">
          <div className="profile-avatar">{user.name?.charAt(0).toUpperCase()}</div>
          <div className="profile-info"><strong>{user.name}</strong><small>{user.role}</small></div>
          <button className="logout-btn" onClick={logout} title="Sign out">↗</button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div><span className="muted">Workspace /</span> Dashboard</div>
          <span className="role-pill">{user.role === 'admin' ? 'PROFESSOR' : 'STUDENT'}</span>
        </header>

        <section className="welcome">
          <div>
            <span className="eyebrow">YOUR OVERVIEW</span>
            <h1>Hello, {user.name?.split(' ')[0]} 👋</h1>
            <p className="muted">Here’s what’s happening in your workspace.</p>
          </div>
          <div className="welcome-mark">J</div>
        </section>

        {message && <div className="notice dashboard-notice">{message}<button onClick={() => setMessage('')}>×</button></div>}

        {user.role === 'student' ? (
          <>
            <section className="stats-grid">
              <div className="stat-card"><span>ASSIGNMENTS</span><strong>{assignments.length}</strong><small>Available to you</small></div>
              <div className="stat-card"><span>SUBMITTED</span><strong>{assignments.filter(a => a.submitted).length}</strong><small>Confirmed submissions</small></div>
              <div className="stat-card"><span>PENDING</span><strong>{assignments.filter(a => !a.submitted).length}</strong><small>Awaiting confirmation</small></div>
            </section>

            <section className="content-card">
              <div className="section-heading"><div><span className="eyebrow">COLLABORATION</span><h2>Your group</h2></div></div>
              {group?.id ? (
                <>
                  <h3>{group.name}</h3>
                  <p className="muted">Group members</p>
                  <div className="member-list">
                    {(group.members || []).map(member => <span className="member-chip" key={member.id}>{member.name}</span>)}
                  </div>
                  <form className="inline-form" onSubmit={addMember}>
                    <input required type="email" placeholder="Member email address" value={memberEmail} onChange={e => setMemberEmail(e.target.value)} />
                    <button className="secondary-btn">Add member</button>
                  </form>
                </>
              ) : (
                <form className="inline-form" onSubmit={createGroup}>
                  <input required placeholder="Enter your group name" value={groupName} onChange={e => setGroupName(e.target.value)} />
                  <button className="primary-btn">Create group</button>
                </form>
              )}
            </section>

            <section className="content-card">
              <div className="section-heading"><div><span className="eyebrow">YOUR TASKS</span><h2>Assignments</h2></div><span className="count-pill">{assignments.length} total</span></div>
              {assignments.length === 0 ? <p className="muted empty">No assignments available yet.</p> : assignments.map(item => (
                <article className="assignment" key={item.id}>
                  <div className="assignment-icon">▤</div>
                  <div className="assignment-info">
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <small>Due: {new Date(item.due_date).toLocaleDateString()}</small>
                  </div>
                  <div className="assignment-actions">
                    <a href={item.onedrive_link} target="_blank" rel="noreferrer" className="secondary-btn">Open task ↗</a>
                    {item.submitted
                      ? <span className="status-done">✓ Submitted</span>
                      : <button className="primary-btn" onClick={() => setShowConfirm(item.id)}>Confirm submission</button>}
                  </div>
                </article>
              ))}
            </section>
          </>
        ) : (
          <>
            <section className="stats-grid">
              <div className="stat-card"><span>ASSIGNMENTS</span><strong>{assignments.length}</strong><small>Created assignments</small></div>
              <div className="stat-card"><span>STUDENT CONFIRMATIONS</span><strong>{assignments.reduce((sum, a) => sum + Number(a.submitted_students || 0), 0)}</strong><small>Total confirmations</small></div>
              <div className="stat-card"><span>STUDENTS TRACKED</span><strong>{assignments.reduce((sum, a) => sum + Number(a.total_students || 0), 0)}</strong><small>Across assignments</small></div>
            </section>

            <section className="content-card">
              <div className="section-heading"><div><span className="eyebrow">NEW TASK</span><h2>Create assignment</h2></div></div>
              <form className="form admin-form" onSubmit={createAssignment}>
                <label>Assignment title<input required value={newAssignment.title} onChange={e => setNewAssignment({ ...newAssignment, title: e.target.value })} placeholder="e.g. Web Development Assignment" /></label>
                <label>Description<textarea value={newAssignment.description} onChange={e => setNewAssignment({ ...newAssignment, description: e.target.value })} placeholder="Describe the task..." /></label>
                <label>Due date<input required type="datetime-local" value={newAssignment.dueDate} onChange={e => setNewAssignment({ ...newAssignment, dueDate: e.target.value })} /></label>
                <label>OneDrive assignment link<input required type="url" value={newAssignment.onedriveLink} onChange={e => setNewAssignment({ ...newAssignment, onedriveLink: e.target.value })} placeholder="https://..." /></label>
                <button className="primary-btn">Publish assignment →</button>
              </form>
            </section>

            <section className="content-card">
              <div className="section-heading"><div><span className="eyebrow">OVERVIEW</span><h2>Submission tracking</h2></div></div>
              {assignments.map(item => (
                <article className="assignment" key={item.id}>
                  <div className="assignment-icon">▤</div>
                  <div className="assignment-info">
                    <h3>{item.title}</h3>
                    <p>Due: {new Date(item.due_date).toLocaleDateString()}</p>
                    <div className="progress-track"><div style={{ width: `${item.total_students ? Number(item.submitted_students) / Number(item.total_students) * 100 : 0}%` }} /></div>
                    <small>{item.submitted_students} of {item.total_students} students confirmed</small>
                  </div>
                </article>
              ))}
            </section>
          </>
        )}
      </main>

      {showConfirm && (
        <div className="modal-backdrop">
          <div className="confirm-modal">
            <span className="eyebrow">FINAL STEP</span>
            <h2>Confirm your submission?</h2>
            <p className="muted">Please make sure you have uploaded your work to the provided OneDrive link. This action records your submission confirmation.</p>
            <div className="modal-actions">
              <button className="secondary-btn" onClick={() => setShowConfirm(null)}>Go back</button>
              <button className="primary-btn" onClick={() => confirmSubmission(showConfirm)}>Yes, confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App

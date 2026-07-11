import { NavLink, Outlet, useLocation } from 'react-router-dom'
import BackendStatus from './components/BackendStatus'
import { useAuth } from './context/AuthContext'
import SignIn from './pages/SignIn'

function App() {
  const { user, signOut } = useAuth()
  const location = useLocation()
  const inInterview = location.pathname === '/interview'

  if (!user) {
    return (
      <div className="min-h-full">
        <SignIn />
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-ink-800 bg-ink-900/60 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-sm font-bold text-white">
              M
            </span>
            <span className="font-semibold tracking-tight">Mirror</span>
          </div>

          {/* Hide nav during an active interview to avoid accidental exits. */}
          {!inInterview && (
            <nav className="flex items-center gap-1 text-sm">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 ${isActive ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-slate-200'}`
                }
              >
                Start
              </NavLink>
              <NavLink
                to="/history"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 ${isActive ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-slate-200'}`
                }
              >
                History
              </NavLink>
              <NavLink
                to="/settings"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 ${isActive ? 'bg-ink-700 text-white' : 'text-slate-400 hover:text-slate-200'}`
                }
              >
                Settings
              </NavLink>
              <div className="ml-2 flex items-center gap-2 border-l border-ink-700 pl-3">
                <span className="text-xs text-slate-400">{user.name}</span>
                <button
                  className="text-xs text-slate-500 hover:text-slate-300"
                  onClick={signOut}
                >
                  Sign out
                </button>
              </div>
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-ink-800 px-6 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between text-xs text-slate-500">
          <span>Private practice tool — your video is never stored.</span>
          <BackendStatus />
        </div>
      </footer>
    </div>
  )
}

export default App

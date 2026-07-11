import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export interface User {
  id: string
  name: string
}

interface AuthValue {
  user: User | null
  signIn: (name: string) => void
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)
const STORAGE_KEY = 'mockmirror.user'

function makeId(): string {
  // Simple, dependency-free id. crypto.randomUUID is available in modern browsers.
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `u_${Math.abs(Date.now())}_${Math.floor(Math.random() * 1e6)}`
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return raw ? (JSON.parse(raw) as User) : null
    } catch {
      return null
    }
  })

  useEffect(() => {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
    else localStorage.removeItem(STORAGE_KEY)
  }, [user])

  const value = useMemo<AuthValue>(
    () => ({
      user,
      signIn: (name: string) =>
        setUser({ id: makeId(), name: name.trim() || 'You' }),
      signOut: () => setUser(null),
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

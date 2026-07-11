import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export default function SignIn() {
  const { signIn } = useAuth()
  const [name, setName] = useState('')

  return (
    <div className="grid min-h-full place-items-center px-6 py-16">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-accent text-lg font-bold text-white">
            M
          </span>
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Mirror</h1>
          <p className="mt-1 text-sm text-slate-400">
            A private mock-interview coach. Sign in so your history is yours.
          </p>
        </div>

        <form
          className="card space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            signIn(name)
          }}
        >
          <div>
            <label className="label" htmlFor="name">
              Your name
            </label>
            <input
              id="name"
              className="field"
              placeholder="e.g. Alex"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <button type="submit" className="btn-primary w-full">
            Continue
          </button>
          <p className="text-center text-xs text-slate-500">
            Stored locally on this device. No password, no server account.
          </p>
        </form>
      </div>
    </div>
  )
}

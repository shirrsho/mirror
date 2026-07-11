import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './context/AuthContext.tsx'
import { InterviewProvider } from './context/InterviewContext.tsx'
import { SettingsProvider } from './context/SettingsContext.tsx'
import StartScreen from './pages/StartScreen.tsx'
import HistoryScreen from './pages/HistoryScreen.tsx'
import SessionDetail from './pages/SessionDetail.tsx'
import SettingsScreen from './pages/SettingsScreen.tsx'
import InterviewScreen from './pages/InterviewScreen.tsx'
import SessionComplete from './pages/SessionComplete.tsx'

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <StartScreen /> },
      { path: 'interview', element: <InterviewScreen /> },
      { path: 'complete', element: <SessionComplete /> },
      { path: 'history', element: <HistoryScreen /> },
      { path: 'history/:id', element: <SessionDetail /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <SettingsProvider>
        <InterviewProvider>
          <RouterProvider router={router} />
        </InterviewProvider>
      </SettingsProvider>
    </AuthProvider>
  </StrictMode>,
)

// Electron main process for Mirror.
// Spawns the FastAPI backend (dev: venv python; packaged: bundled binary),
// waits for it to be healthy, then loads the app from the backend origin.
const { app, BrowserWindow, session, shell } = require('electron')
const { spawn } = require('child_process')
const path = require('path')
const http = require('http')

// Fixed port so the app's origin (http://127.0.0.1:PORT) is stable across
// launches — otherwise browser localStorage (user identity, settings) would
// reset every time and saved history would become unreachable.
const BACKEND_PORT = 8765

let backend = null
let backendPort = BACKEND_PORT
let mainWindow = null

function backendConfig() {
  const repoRoot = path.resolve(__dirname, '..')
  if (!app.isPackaged) {
    // Dev: run the backend through the project's virtualenv.
    return {
      cmd: path.join(repoRoot, 'backend', '.venv', 'bin', 'python'),
      args: ['run.py'],
      cwd: path.join(repoRoot, 'backend'),
    }
  }
  // Packaged: the PyInstaller onedir bundle lives under Resources/backend/.
  // The binary self-locates its static UI + model, so no static env is needed.
  const res = path.join(process.resourcesPath, 'backend')
  return {
    cmd: path.join(res, 'mirror-backend'),
    args: [],
    cwd: res,
  }
}

function waitForHealth(port, timeoutMs = 60000) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(
        { host: '127.0.0.1', port, path: '/api/health', timeout: 2000 },
        (res) => {
          res.resume()
          if (res.statusCode === 200) resolve()
          else retry()
        },
      )
      req.on('error', retry)
      req.on('timeout', () => {
        req.destroy()
        retry()
      })
    }
    const retry = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error('backend did not become healthy in time'))
      } else {
        setTimeout(attempt, 300)
      }
    }
    attempt()
  })
}

async function startBackend() {
  backendPort = BACKEND_PORT
  const cfg = backendConfig()
  const env = {
    ...process.env,
    MIRROR_HOST: '127.0.0.1',
    MIRROR_PORT: String(backendPort),
    MIRROR_DB_PATH: path.join(app.getPath('userData'), 'mirror.db'),
  }
  backend = spawn(cfg.cmd, cfg.args, { cwd: cfg.cwd, env })
  backend.stdout.on('data', (d) => process.stdout.write(`[backend] ${d}`))
  backend.stderr.on('data', (d) => process.stdout.write(`[backend] ${d}`))
  backend.on('exit', (code) => console.log(`[backend] exited with ${code}`))
  await waitForHealth(backendPort)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 840,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0a0c10',
    title: 'Mirror',
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  })
  mainWindow.loadURL(`http://127.0.0.1:${backendPort}/`)
  // Open external links (if any) in the system browser, not the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// Only one Mirror instance may run (it owns the fixed backend port).
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}

app.whenReady().then(async () => {
  // Grant camera/microphone to the local app (no remote origins are loaded).
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(permission === 'media' || permission === 'camera' || permission === 'microphone')
  })
  session.defaultSession.setPermissionCheckHandler(() => true)

  try {
    await startBackend()
    // Clear the HTTP cache so an updated build never serves a stale index.html
    // (the app is local, so this is cheap and guarantees fresh UI each launch).
    await session.defaultSession.clearCache()
    createWindow()
  } catch (err) {
    console.error('Failed to start backend:', err)
    app.quit()
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && backendPort) createWindow()
  })
})

function stopBackend() {
  if (backend && !backend.killed) {
    backend.kill('SIGTERM')
    backend = null
  }
}

app.on('before-quit', stopBackend)
app.on('window-all-closed', () => {
  stopBackend()
  app.quit()
})
process.on('exit', stopBackend)

// Starts the local FastAPI backend on 127.0.0.1 with a random port and a per-launch token.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { app } from 'electron'
import type { ApiResult } from '../shared/ipc'

const START_TIMEOUT_MS = 45_000
const REQUEST_TIMEOUT_MS = 15_000

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolvePort(port))
    })
  })
}

function command(): { file: string; args: string[]; cwd: string } {
  if (app.isPackaged) {
    const dir = join(process.resourcesPath, 'backend', 'thinker-backend')
    const exe = process.platform === 'win32' ? 'thinker-backend.exe' : 'thinker-backend'
    return { file: join(dir, exe), args: [], cwd: dir }
  }
  // Development: use the virtual environment that `uv sync` created in ../backend.
  const backendDir = resolve(app.getAppPath(), '..', 'backend')
  const venvPython =
    process.platform === 'win32'
      ? join(backendDir, '.venv', 'Scripts', 'python.exe')
      : join(backendDir, '.venv', 'bin', 'python')
  if (existsSync(venvPython)) return { file: venvPython, args: ['-m', 'app'], cwd: backendDir }
  return { file: 'uv', args: ['run', 'python', '-m', 'app'], cwd: backendDir }
}

export class Backend {
  private child: ChildProcess | null = null
  private baseUrl = ''
  private token = ''
  private stderrTail: string[] = []
  private stopping = false
  private restarts: number[] = []
  private starting: Promise<void> | null = null
  onCrash: (() => void) | null = null

  get lastError(): string {
    return this.stderrTail.slice(-15).join('\n')
  }

  /** Start the backend; requests made meanwhile wait until it is ready. */
  start(): Promise<void> {
    const starting = this.spawnAndWait()
    this.starting = starting
    return starting
  }

  private async spawnAndWait(): Promise<void> {
    this.stopping = false
    const port = await freePort()
    this.token = randomBytes(32).toString('hex')
    this.baseUrl = `http://127.0.0.1:${port}/api/v1`
    this.stderrTail = []
    const { file, args, cwd } = command()

    const child = spawn(file, args, {
      cwd,
      env: {
        ...process.env,
        THINKER_PORT: String(port),
        THINKER_TOKEN: this.token,
        // The backend exits by itself if this pipe closes (e.g. Electron crashed).
        THINKER_WATCH_STDIN: '1',
        PYTHONUNBUFFERED: '1'
      },
      stdio: ['pipe', 'ignore', 'pipe'],
      windowsHide: true
    })
    this.child = child
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      this.stderrTail.push(...chunk.split(/\r?\n/).filter(Boolean))
      this.stderrTail = this.stderrTail.slice(-50)
    })
    child.on('error', (err) => this.stderrTail.push(String(err)))
    child.on('exit', (code) => {
      if (this.child === child) this.child = null
      if (!this.stopping) {
        this.stderrTail.push(`Backend stopped unexpectedly (exit code ${code}).`)
        this.onCrash?.()
      }
    })
    await this.waitUntilHealthy()
  }

  private async waitUntilHealthy(): Promise<void> {
    const deadline = Date.now() + START_TIMEOUT_MS
    while (Date.now() < deadline) {
      if (!this.child) throw new Error(this.lastError || 'The backend could not start.')
      try {
        const res = await this.send('GET', '/health')
        if (res.status === 200) return
      } catch {
        // Not listening yet.
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    throw new Error('The backend took too long to start.')
  }

  /** Restart after a crash, at most 3 times in 5 minutes so a broken install can't loop. */
  async restartAfterCrash(): Promise<boolean> {
    const now = Date.now()
    this.restarts = this.restarts.filter((t) => now - t < 5 * 60_000)
    if (this.restarts.length >= 3) return false
    this.restarts.push(now)
    try {
      await this.start()
      return true
    } catch {
      return false
    }
  }

  async request(method: string, path: string, body?: unknown): Promise<ApiResult> {
    if (this.starting) await this.starting.catch(() => undefined)
    return this.send(method, path, body)
  }

  private async send(method: string, path: string, body?: unknown): Promise<ApiResult> {
    if (!this.baseUrl) throw new Error('Backend not started')
    const res = await fetch(this.baseUrl + path, {
      method,
      headers: {
        'x-thinker-token': this.token,
        ...(body === undefined ? {} : { 'content-type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    const text = await res.text()
    let parsed: unknown = null
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = { error: { code: 'bad_response', message: text.slice(0, 200), fields: {} } }
      }
    }
    return { status: res.status, body: parsed }
  }

  stop(): void {
    void this.stopAndWait()
  }

  /** Stop the backend and resolve once its process has exited (needed before an update). */
  stopAndWait(): Promise<void> {
    this.stopping = true
    const child = this.child
    this.child = null
    if (!child || child.exitCode !== null) return Promise.resolve()
    return new Promise((resolveExit) => {
      const done = setTimeout(resolveExit, 5000) // Never hang the caller.
      child.once('exit', () => {
        clearTimeout(done)
        resolveExit()
      })
      child.stdin?.end() // Lets the backend shut down on its own...
      setTimeout(() => child.kill(), 1500).unref() // ...or force it.
    })
  }
}

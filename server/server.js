import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const MIN_CLEAR_MS = () => Number(process.env.MIN_CLEAR_MS || 45000)
const MIN_BEAMS = Number(process.env.MIN_HITS || 5) // uninstall hits needed to clear
const dataDir = () => process.env.DATA_DIR || './data'
const dataFile = () => path.join(dataDir(), 'crown.json')

export const clock = { now: () => Date.now() }
const runs = new Map()
const lastStart = new Map()
let state = null

function load() {
  if (state) return state
  try { state = JSON.parse(fs.readFileSync(dataFile(), 'utf8')) } catch { state = { days: {} } }
  if (!state.days) state.days = {}
  return state
}
function save() {
  try {
    fs.mkdirSync(dataDir(), { recursive: true })
    const tmp = dataFile() + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(state))
    fs.renameSync(tmp, dataFile())
  } catch (e) { console.error('persist failed', e.message) }
}
export function resetState() { state = null; runs.clear(); lastStart.clear() }

export const dayKey = (ms = clock.now()) => new Date(ms).toISOString().slice(0, 10)
const dayData = (k) => (load().days[k] ||= { champion: null, board: [] })

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
const idOk = (s) => typeof s === 'string' && s.length > 0 && s.length <= 200 && (s.startsWith('urn:') || s.length <= 64)
const strList = (a, max) => (Array.isArray(a) ? a.filter(idOk).slice(0, max) : [])
const ch = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0 }
const color = (c) => ({ r: ch(c?.r), g: ch(c?.g), b: ch(c?.b) })
const addr = (a) => (typeof a === 'string' && a.length >= 3 && a.length <= 100 ? a.toLowerCase() : null)

function sweep() {
  const cut = clock.now() - 15 * 60 * 1000
  for (const [k, r] of runs) if (r.startedAt < cut) runs.delete(k)
  for (const [k, t] of lastStart) if (t < clock.now() - 60000) lastStart.delete(k)
}

const publicBoard = (d) => d.board.slice(0, 10).map(({ name, address, timeMs }) => ({ name, address, timeMs }))

export function handle(method, url, body, headers = {}) {
  sweep()
  if (headers['x-identity-auth-chain-0'] || headers['x-identity-auth-chain']) console.log('signedFetch chain present', method, url)
  if (method === 'GET' && url === '/health') return { ok: true }
  if (method === 'GET' && url === '/champion') {
    const d = dayData(dayKey())
    if (d.champion) return { ...d.champion, holdover: false, board: publicBoard(d) }
    // nobody has won today: the most recent champion keeps the throne until someone does
    const days = Object.keys(load().days).filter((k) => k < dayKey() && load().days[k].champion).sort()
    if (days.length === 0) return { champion: null, board: publicBoard(d) }
    return { ...load().days[days[days.length - 1]].champion, holdover: true, board: publicBoard(d) }
  }
  if (method === 'POST' && url === '/run/start') {
    const address = addr(body?.address)
    if (!address) return { ok: false, reason: 'bad address' }
    const now = clock.now()
    if (now - (lastStart.get(address) || 0) < 5000) return { ok: false, reason: 'too many starts, wait a few seconds' }
    lastStart.set(address, now)
    const runId = crypto.randomUUID()
    runs.set(runId, { address, name: str(body.name, 24), startedAt: now, finished: false })
    return { runId, startedAt: now }
  }
  if (method === 'POST' && url === '/run/finish') {
    const run = runs.get(body?.runId)
    if (!run) return { ok: false, reason: 'unknown run' }
    if (addr(body.address) !== run.address) return { ok: false, reason: 'address mismatch' }
    if (run.finished) return { ok: false, reason: 'already finished' }
    const now = clock.now()
    const timeMs = now - run.startedAt
    if (timeMs < MIN_CLEAR_MS()) return { ok: false, reason: 'too fast' }
    if (!(Number(body.beams) >= MIN_BEAMS)) return { ok: false, reason: 'not enough beams' }
    run.finished = true
    const a = body.avatar || {}
    const name = str(body.name, 24) || run.name || 'anon'
    const key = dayKey(now)
    const d = dayData(key)
    const entry = { name, address: run.address, timeMs }
    d.board.push(entry)
    d.board.sort((x, y) => x.timeMs - y.timeMs)
    d.board = d.board.slice(0, 100)
    const rank = d.board.indexOf(entry) + 1
    let crowned = false
    if (!d.champion || timeMs < d.champion.timeMs) {
      crowned = true
      d.champion = {
        day: key, address: run.address, name,
        bodyShape: str(a.bodyShape, 200),
        wearables: strList(a.wearables, 20),
        skinColor: color(a.skinColor), hairColor: color(a.hairColor), eyeColor: color(a.eyeColor),
        emotes: strList(a.emotes, 20),
        timeMs, crownedAt: now,
      }
    }
    save()
    return { ok: true, timeMs, crowned, rank }
  }
  return null
}

export function createServer() {
  return http.createServer((req, res) => {
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': '*',
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
    const chunks = []
    let size = 0
    req.on('data', (c) => { size += c.length; if (size < 100000) chunks.push(c) })
    req.on('end', () => {
      let body = {}
      try { if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString()) } catch { /* bad json */ }
      let out, status = 200
      try { out = handle(req.method, req.url.split('?')[0], body, req.headers) } catch (e) { console.error(e); out = { ok: false, reason: 'server error' }; status = 500 }
      if (out === null) { out = { ok: false, reason: 'not found' }; status = 404 }
      res.writeHead(status, { ...cors, 'content-type': 'application/json' })
      res.end(JSON.stringify(out))
    })
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const port = Number(process.env.PORT || 3000)
  createServer().listen(port, '0.0.0.0', () => console.log('effigy crown listening', port))
}

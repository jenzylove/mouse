import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'crown-'))
const { handle, clock, resetState, dayKey } = await import('./server.js')

const avatar = { bodyShape: 'urn:decentraland:off-chain:base-avatars:BaseMale', wearables: ['urn:a', 'x'.repeat(300)], skinColor: { r: 1, g: 0.5, b: 0 }, hairColor: {}, eyeColor: {}, emotes: ['wave'] }
function run(address, name, durMs, beams = 10) {
  const s = handle('POST', '/run/start', { address, name })
  const t = clock.now() + durMs
  clock.now = () => t
  return handle('POST', '/run/finish', { runId: s.runId, address, name, avatar, beams })
}
test.beforeEach(() => { resetState(); clock.now = () => Date.UTC(2026, 11, 1, 12, 0, 0) })

test('too fast rejected', () => {
  assert.equal(run('0xaaa', 'a', 1000).ok, false)
})
test('few beams rejected', () => {
  assert.equal(run('0xaaa', 'a', 50000, 3).ok, false)
})
test('valid run crowns, slower does not', () => {
  const a = run('0xaaa', 'a', 60000)
  assert.deepEqual([a.ok, a.crowned, a.rank], [true, true, 1])
  const c = handle('GET', '/champion', {})
  assert.equal(c.address, '0xaaa')
  assert.deepEqual(c.wearables, ['urn:a'])
  const b = run('0xbbb', 'b', 90000)
  assert.deepEqual([b.ok, b.crowned, b.rank], [true, false, 2])
  assert.equal(handle('GET', '/champion', {}).address, '0xaaa')
  assert.equal(handle('GET', '/champion', {}).board.length, 2)
})
test('day keying', () => {
  clock.now = () => Date.UTC(2026, 11, 1, 23, 59, 30)
  run('0xaaa', 'a', 50000)
  assert.equal(dayKey(), '2026-12-02')
  assert.equal(handle('GET', '/champion', {}).day, '2026-12-02')
  clock.now = () => Date.UTC(2026, 11, 3, 1, 0, 0)
  assert.equal(handle('GET', '/champion', {}).champion, null)
})
test('rate limit and double finish', () => {
  const s = handle('POST', '/run/start', { address: '0xaaa', name: 'a' })
  assert.equal(handle('POST', '/run/start', { address: '0xaaa', name: 'a' }).ok, false)
  const t = clock.now() + 50000
  clock.now = () => t
  assert.equal(handle('POST', '/run/finish', { runId: s.runId, address: '0xaaa', avatar, beams: 9 }).ok, true)
  assert.equal(handle('POST', '/run/finish', { runId: s.runId, address: '0xaaa', avatar, beams: 9 }).reason, 'already finished')
})

import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from 'vitest'

// A stand-in for Cloudflare's tool: it writes down each command and remembers whether the database exists.
const FAKE = `#!/usr/bin/env node
const fs = require('fs'), a = process.argv.slice(2).join(' ')
const piped = a.includes('SESSION_SECRET') ? ' <' + fs.readFileSync(0, 'utf8').trim().length + ' characters' : ''
fs.appendFileSync('calls.txt', a + piped + '\\n')
if (a.includes('whoami')) console.log(fs.existsSync('signed-in') ? 'You are logged in' : 'You are not authenticated')
if (a.includes('login')) fs.writeFileSync('signed-in', '')
if (a.includes('d1 create')) fs.writeFileSync('db', '')
if (a.includes('d1 info')) { if (!fs.existsSync('db')) process.exit(1); console.log(JSON.stringify({ uuid: '11111111-2222-3333-4444-555555555555' })) }
if (a.includes('secret put')) fs.appendFileSync('secrets', a.split(' ').pop() + ' ')
if (a.includes('secret list')) console.log(JSON.stringify((fs.existsSync('secrets') ? fs.readFileSync('secrets', 'utf8').trim().split(' ') : []).map((name) => ({ name }))))
`
const run = (dir: string) => {
  writeFileSync(join(dir, 'calls.txt'), '')
  execFileSync('node', [resolve('scripts/setup.mjs')], { cwd: dir, env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } })
  return readFileSync(join(dir, 'calls.txt'), 'utf8').trim().split('\n').map((l) => l.replace(/^wrangler /, ''))
}

test('sets everything up once, and is safe to run again', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-'))
  cpSync('wrangler.jsonc', join(dir, 'wrangler.jsonc'))
  writeFileSync(join(dir, 'wrangler.jsonc'), readFileSync('wrangler.jsonc', 'utf8').replace(/"database_id": "[^"]*"/, '"database_id": "REPLACE_WITH_YOUR_D1_ID"'))
  for (const name of ['npx', 'npm']) { writeFileSync(join(dir, name), name === 'npx' ? FAKE : '#!/bin/sh\necho "npm $@" >> calls.txt\n'); chmodSync(join(dir, name), 0o755) }

  const first = run(dir)
  expect(first).toEqual([
    'whoami', 'login', 'd1 info medstore --json', 'd1 create medstore --location apac', 'd1 info medstore --json',
    'npm run build', 'd1 migrations apply medstore --remote', 'deploy', 'secret list',
    'secret put SESSION_SECRET <64 characters', 'secret put ADMIN_PASSWORD',
  ])
  expect(readFileSync(join(dir, 'wrangler.jsonc'), 'utf8')).toContain('"database_id": "11111111-2222-3333-4444-555555555555"')
  expect(existsSync(join(dir, 'db'))).toBe(true)

  const again = run(dir)
  expect(again).toEqual(['whoami', 'npm run build', 'd1 migrations apply medstore --remote', 'deploy', 'secret list'])
})

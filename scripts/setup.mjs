// Puts the site online on Cloudflare's free plan. Safe to run again: it skips whatever is already done.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const DB = 'medstore'
const CONFIG = 'wrangler.jsonc'
const BLANK_ID = 'REPLACE_WITH_YOUR_D1_ID'
const shell = process.platform === 'win32' // npx is a .cmd file on Windows

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: 'inherit', encoding: 'utf8', shell, ...opts })
const must = (cmd, args, opts) => {
  if (run(cmd, args, opts).status !== 0) { console.error(`\nStopped at: ${cmd} ${args.join(' ')}\nFix the message above, then run npm run setup again.`); process.exit(1) }
}
const wrangler = (...args) => must('npx', ['wrangler', ...args])
const read = (...args) => run('npx', ['wrangler', ...args], { stdio: ['inherit', 'pipe', 'pipe'] })
const step = (text) => console.log(`\n== ${text}`)

step('Checking your Cloudflare sign-in')
const who = read('whoami')
if (who.status !== 0 || /not authenticated/i.test(who.stdout + who.stderr)) wrangler('login')

const databaseId = () => {
  const { status, stdout } = read('d1', 'info', DB, '--json')
  return status === 0 ? stdout.match(/"uuid":\s*"([0-9a-f-]{36})"/)?.[1] : undefined
}
const config = readFileSync(CONFIG, 'utf8')
if (config.includes(BLANK_ID)) {
  step('Making the database')
  let id = databaseId()
  if (!id) { wrangler('d1', 'create', DB, '--location', 'apac'); id = databaseId() }
  if (!id) { console.error('The database was made, but its id could not be read. Run npm run setup again.'); process.exit(1) }
  writeFileSync(CONFIG, config.replace(BLANK_ID, id))
}

step('Building and putting the site online')
must('npm', ['run', 'build'])
wrangler('d1', 'migrations', 'apply', DB, '--remote')
wrangler('deploy')

const secrets = read('secret', 'list').stdout
if (!secrets.includes('SESSION_SECRET')) {
  step('Saving a random session secret')
  must('npx', ['wrangler', 'secret', 'put', 'SESSION_SECRET'], { input: randomBytes(32).toString('hex'), stdio: ['pipe', 'inherit', 'inherit'] })
}
if (!secrets.includes('ADMIN_PASSWORD')) {
  step('Choose your admin password: 12 characters or more. It stays hidden while you type.')
  wrangler('secret', 'put', 'ADMIN_PASSWORD')
}
console.log('\nDone. Your site address is the workers.dev line above. Add /admin to it to sign in.')

// Exercise only the distributable archive, offline, in a fresh Git repository.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rake-pack-'))
const run = (cwd, cmd, ...args) => execFileSync(cmd, args, { cwd, encoding: 'utf8' })
const npm = (cwd, ...args) => run(cwd, process.execPath, process.env.npm_execpath, ...args)
try {
  const [pkg] = JSON.parse(npm(root, 'pack', '--json', '--ignore-scripts', '--pack-destination', dir))
  const files = pkg.files.map(f => f.path)
  for (const file of ['LICENSE', 'README.md', 'MULTI-REPO.md', 'SKILLS.md', 'examples/balance.json'])
    assert.ok(files.includes(file), file)
  assert.ok(!files.some(f => /(^|\/)(test|\.contextrake|\.env|\.DS_Store|docs)(\/|$)/.test(f)))
  npm(dir, 'install', '--offline', '--no-audit', '--no-fund', '--ignore-scripts', './' + pkg.filename)
  const repo = path.join(dir, 'demo')
  fs.cpSync(path.join(root, 'test/fixtures/payment'), repo, { recursive: true })
  run(repo, 'git', 'init', '-q')
  run(repo, 'git', 'add', '.')
  const cli = (...args) => run(repo, path.join(dir, 'node_modules/.bin/contextrake'), ...args)
  assert.equal(cli('--version').trim(), pkg.version)
  assert.equal(JSON.parse(cli('init', '--agents', '--workflow')).files.length, 8)
  cli('skills', 'add', 'example:payment-rule')
  cli('skills', 'add', 'example:api-field')
  cli('skills', 'validate')
  const topic = path.join(repo, 'docs/context/business/payment-validation.md')
  const original = fs.readFileSync(topic, 'utf8')
  fs.writeFileSync(topic, original.replace('"kind":', '"skill": "payment-rule@1.0.0", "kind":'))
  cli('index')
  assert.ok(JSON.parse(cli('validate')).valid)
  assert.equal(JSON.parse(cli('search', 'overdraft'))[0].id, 'payment-validation')
  console.log('Verified ' + pkg.filename + ' (' + files.length + ' files)')
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}

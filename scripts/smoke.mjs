// Exercise only the distributable archive, offline, in a fresh Git repository.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rake pack-'))
const run = (cwd, cmd, ...args) => execFileSync(cmd, args, { cwd, encoding: 'utf8' })
const npm = (cwd, ...args) => run(cwd, process.execPath, process.env.npm_execpath, ...args)
try {
  const [pkg] = JSON.parse(npm(root, 'pack', '--dry-run=false', '--json', '--ignore-scripts', '--pack-destination', dir))
  const files = pkg.files.map(f => f.path)
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json')))
  assert.deepEqual(files.sort(), [...manifest.files, 'LICENSE', 'README.md', 'package.json'].sort())
  npm(dir, 'install', '--dry-run=false', '--offline', '--no-audit', '--no-fund', '--ignore-scripts', './' + pkg.filename)
  const repo = path.join(dir, 'demo')
  const installed = path.join(dir, 'node_modules/contextrake')
  fs.mkdirSync(repo)
  run(repo, 'git', 'init', '-q')
  fs.cpSync(path.join(installed, 'examples/payment'), repo, { recursive: true })
  run(repo, 'git', 'add', 'validator.js', 'docs')
  const cli = (...args) => process.platform === 'win32'
    ? run(repo, 'cmd.exe', '/d', '/c', '..\\node_modules\\.bin\\contextrake.cmd', ...args)
    : run(repo, path.join(dir, 'node_modules/.bin/contextrake'), ...args)
  assert.equal(cli('--version').trim(), pkg.version)
  assert.equal(JSON.parse(cli('init', '--agents', '--workflow')).files.length, 8)
  const assets = manifest.files.filter(f => f.startsWith('.github/')).map(f => [f, f])
  assets.push(['templates/context-check.yml', '.github/workflows/context-check.yml'],
    ['templates/context.md', '.github/skills/contextrake-generate/templates/context.md'])
  assert.equal(assets.length, 8)
  for (const [source, target] of assets)
    assert.deepEqual(fs.readFileSync(path.join(repo, target)), fs.readFileSync(path.join(root, source)))
  cli('index')
  assert.ok(JSON.parse(cli('validate')).valid)
  assert.equal(JSON.parse(cli('search', 'insufficient funds'))[0].heading, 'Overdraft exception')
  cli('skills', 'add', 'example:payment-rule')
  cli('skills', 'add', 'example:api-field')
  cli('skills', 'validate')
  const topic = path.join(repo, 'docs/context/business/payment-validation.md')
  const original = fs.readFileSync(topic, 'utf8')
  fs.writeFileSync(topic, original.replace('"kind":', '"skill": "payment-rule@1.0.0", "kind":'))
  cli('index')
  assert.ok(JSON.parse(cli('validate')).valid)
  assert.equal(JSON.parse(cli('search', 'overdraft'))[0].id, 'payment-validation')
  fs.appendFileSync(path.join(repo, 'validator.js'), '\n// implementation changed\n')
  assert.equal(JSON.parse(cli('changes')).affected[0].id, 'payment-validation')
  const digest = JSON.parse(cli('scan')).find(s => s.path === 'validator.js').sha256
  fs.writeFileSync(topic, fs.readFileSync(topic, 'utf8').replace(/[a-f0-9]{64}/, digest))
  cli('index')
  assert.ok(JSON.parse(cli('validate')).valid)
  fs.writeFileSync(path.join(repo, 'snapshot.json'), cli('combine', '../node_modules/contextrake/examples/balance.json'))
  assert.equal(JSON.parse(cli('find', 'snapshot.json', 'web/balance')).results[0].id, 'web/balance')
  const trace = JSON.parse(cli('trace', 'snapshot.json', 'web/balance', '--env', 'prod'))
  assert.equal(trace.edges.length, 4)
  assert.deepEqual(trace.stops, ['partner/feed'])
  assert.match(cli('export', 'snapshot.json'), /JOB-44/)
  console.log('Verified ' + pkg.filename + ' (' + files.length + ' files)')
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}

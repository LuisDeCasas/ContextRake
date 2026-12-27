import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { git, project } from '../src/scan.mjs'
import { writeIndex } from '../src/index.mjs'

export function fixture(t, service = 'payment') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'context demo-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.cpSync(new URL('../examples/payment', import.meta.url), root, { recursive: true })
  git(root, 'init', '-q')
  const file = name => path.join(root, name)
  fs.writeFileSync(file('contextrake.config.json'), JSON.stringify({ service }))
  git(root, 'add', '.')
  const p = project(root)
  writeIndex(p)
  git(root, 'add', '.')
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture')
  const topic = file('docs/context/business/payment-validation.md')
  function edit(from, to) {
    const original = fs.readFileSync(topic, 'utf8')
    assert.ok(original.includes(from))
    fs.writeFileSync(topic, original.replace(from, to))
  }
  function run(args, status = 0) {
    const cli = fileURLToPath(new URL('../bin/contextrake.mjs', import.meta.url))
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' })
    assert.equal(r.status, status, r.stderr + r.stdout)
    if (r.stderr) {
      assert.equal(r.stdout, '')
      assert.equal(r.status, 1)
      assert.equal(r.stderr.trim().split('\n').length, 1)
    }
    return JSON.parse(r.stdout || r.stderr)
  }
  return { p, file, topic, edit, run }
}

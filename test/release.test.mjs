import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

function candidate(t, notes = '# Changelog\n') {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  const read = name => fs.readFileSync(path.join(cwd, name), 'utf8')
  fs.writeFileSync(path.join(cwd, 'package.json'), '{"name":"contextrake","version":"1.2.9"}')
  fs.writeFileSync(path.join(cwd, 'README.md'), 'contextrake@1.2.9 contextrake-1.2.9.tgz')
  fs.writeFileSync(path.join(cwd, 'CHANGELOG.md'), notes)
  const script = fileURLToPath(new URL('../scripts/prepare-release.mjs', import.meta.url))
  const run = (bump, latest = '1.2.9') => spawnSync(process.execPath, [script, bump, latest], { cwd, encoding: 'utf8' })
  return { read, run }
}

for (const [bump, next] of [['patch', '1.2.10'], ['minor', '1.3.0'], ['major', '2.0.0']]) {
  test('prepare ' + bump + ' release and update pinned commands', t => {
    const { read, run } = candidate(t)
    const result = run(bump)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout.trim(), next)
    assert.equal(JSON.parse(read('package.json')).version, next)
    assert.equal(read('README.md'), 'contextrake@' + next + ' contextrake-' + next + '.tgz')
    assert.ok(read('CHANGELOG.md').includes('/compare/v1.2.9...v' + next))
  })
}

test('promote unreleased notes once and refuse a stale or invalid bump without edits', t => {
  const { read, run } = candidate(t, '# Changelog\n\n## Unreleased\n\n- Fix a bug.\n')
  const files = () => ['package.json', 'README.md', 'CHANGELOG.md'].map(read)
  const before = files()
  assert.notEqual(run('patch', '1.3.0').status, 0)
  assert.notEqual(run('premajor').status, 0)
  assert.deepEqual(files(), before)
  assert.equal(run('patch').status, 0)
  assert.match(read('CHANGELOG.md'), /^# Changelog\n\n## 1\.2\.10 \(\d{4}-\d\d-\d\d\)\n\n- Fix a bug\.\n$/)
})

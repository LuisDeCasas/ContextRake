import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fixture } from './helpers.mjs'
import { git, scan } from '../src/scan.mjs'
import { validate } from '../src/validate.mjs'
import { writeIndex, indexFile } from '../src/index.mjs'

test('init previews changes and preserves local customizations', t => {
  const { run, file, p } = fixture(t)
  const args = ['init', '--agents', '--workflow']
  assert.equal(run([...args, '--dry-run']).files.length, 8)
  assert.ok(!fs.existsSync(file('.github')))
  const { files } = run(args)
  git(p.root, 'add', '.github')
  assert.deepEqual(run(['changes']).uncovered, [])
  const first = file(files[0])
  fs.writeFileSync(first, 'mine')
  assert.deepEqual(run([...args, "--dry-run"]).different, [files[0]])
  assert.deepEqual(run(args).preserved, files)
  assert.equal(fs.readFileSync(first, 'utf8'), 'mine')
})

test('reindexing is stable and cannot hide stale evidence', t => {
  const { p, file, run } = fixture(t)
  const before = fs.readFileSync(indexFile(p))
  run(['index'])
  assert.deepEqual(fs.readFileSync(indexFile(p)), before)
  assert.equal(run(['validate']).valid, true)
  fs.appendFileSync(file('validator.js'), '// changed')
  run(['index'])
  assert.match(run(['validate'], 1).errors[0], /modified/)
  fs.renameSync(file('validator.js'), file('renamed.js'))
  git(p.root, 'add', '-A')
  const diff = run(['changes'])
  assert.match(diff.affected[0].reason, /missing/)
  assert.deepEqual(diff.uncovered, ['renamed.js'])
})

test('drift, deleted documents, duplicate IDs and broken references', t => {
  const { p, topic, edit } = fixture(t)
  fs.appendFileSync(topic, '\nAnother detail')
  assert.equal(validate(p).valid, false)
  fs.copyFileSync(topic, topic + '.md')
  assert.throws(() => writeIndex(p), /Duplicate/)
  fs.unlinkSync(topic + '.md')
  edit('"related": []', '"related": ["missing"]')
  assert.throws(() => writeIndex(p), /Broken/)
  fs.unlinkSync(topic)
  assert.equal(writeIndex(p).documents, 0)
  assert.equal(validate(p).valid, false)
})

test('invalid metadata and paths are rejected', t => {
  const { p, edit, topic } = fixture(t)
  edit('validator.js', '../validator.js')
  assert.throws(() => writeIndex(p), /Unsafe/)
  fs.writeFileSync(topic, '# No metadata')
  assert.throws(() => writeIndex(p), /metadata/)
})

test('scan ignores secrets, generated docs, binaries and links', t => {
  const { p, file, run } = fixture(t)
  for (const name of ['.env', 'private.key', 'credentials.json']) fs.writeFileSync(file(name), 'example')
  fs.writeFileSync(file('binary'), Buffer.from([0]))
  fs.symlinkSync('validator.js', file('link'))
  git(p.root, 'add', '-f', '.')
  assert.deepEqual(scan(p).map(s => s.path), ['validator.js'])
  fs.symlinkSync('docs', file('.github'), 'dir')
  assert.match(run(['init'], 1).error, /Symlink/)
})

test('install one skill without touching the index or previous skills', t => {
  const { run, p } = fixture(t)
  const before = fs.readFileSync(indexFile(p))
  assert.deepEqual(run(['init', '--skill', 'search']).files, ['.github/skills/contextrake-search/SKILL.md'])
  assert.equal(run(['init', '--skill', 'generate']).files.length, 2)
  assert.deepEqual(fs.readFileSync(indexFile(p)), before)
  run(['init', '--skill', 'unknown'], 1)
})

test('unrelated and damaged indexes are preserved even without topics', t => {
  const { p, topic, run } = fixture(t)
  fs.unlinkSync(topic)
  for (const contents of ['{}', '{', '{"version":1,"documents":[]}', '{"version":1,"documents":[{}]}']) {
    fs.writeFileSync(indexFile(p), contents)
    assert.match(run(['index'], 1).error, /Back it up/)
    assert.equal(fs.readFileSync(indexFile(p), 'utf8'), contents)
  }
})

test('failed replacement preserves the original and cleans up staging', t => {
  const { p, topic } = fixture(t)
  const before = fs.readFileSync(indexFile(p))
  fs.unlinkSync(topic)
  const rename = t.mock.method(fs, 'renameSync', () => { throw Error('interrupted') })
  assert.throws(() => writeIndex(p), /interrupted/)
  rename.mock.restore()
  assert.deepEqual(fs.readFileSync(indexFile(p)), before)
  assert.deepEqual(fs.readdirSync(p.dir).sort(), ['business', 'index.json'])
  assert.equal(writeIndex(p).documents, 0)
  assert.equal(writeIndex(p).documents, 0)
})

test('CLI emits one actionable JSON error per failure', async t => {
  const { spawnSync } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  const { p, file } = fixture(t)
  const cli = fileURLToPath(new URL('../bin/contextrake.mjs', import.meta.url))
  function fails(args, pattern) {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: p.root, encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.equal(r.stdout, '')
    assert.match(JSON.parse(r.stderr).error, pattern)
  }
  fails(['index', '--env', 'prod'], /requires trace/)
  fs.writeFileSync(file('contextrake.config.json'), '{"include":[42]}')
  fails(['scan'], /strings/)
  fs.unlinkSync(file('contextrake.config.json'))
  fs.renameSync(file('docs'), file('old-docs'))
  const { init } = await import('../scripts/init.mjs')
  init(p, {})
  fails(['index'], /Create a Markdown topic/)
  fs.renameSync(file('.git'), file('old-git'))
  fails(['scan'], /git init/)
})

test('changes warns on topic drift while still reporting stale sources', t => {
  const { file, topic, run } = fixture(t)
  fs.appendFileSync(file('validator.js'), '// changed')
  const bytes = fs.readFileSync(topic, 'utf8')
  fs.appendFileSync(topic, '\nEdit')
  const result = run(['changes'])
  assert.match(result.warning, /Topics changed/)
  assert.equal(result.affected[0].reason, 'modified')
  fs.unlinkSync(topic)
  assert.match(run(['changes']).warning, /Topics changed/)
  fs.writeFileSync(topic, bytes)
  fs.writeFileSync(topic + '.md', bytes.replace('payment-validation', 'second'))
  assert.match(run(['changes']).warning, /Topics changed/)
})

test('malformed local files produce recovery guidance and remain untouched', t => {
  const { file, run, p } = fixture(t)
  const config = file('contextrake.config.json')
  const index = indexFile(p)
  for (const text of ['{"version":1,"documents":[{}]}', '{', 'null']) {
    fs.writeFileSync(index, text)
    for (const args of [['search', 'payment'], ['changes'], ['index']]) {
      assert.match(run(args, 1).error, /index\.json.*Back it up.*contextrake index/)
      assert.equal(fs.readFileSync(index, 'utf8'), text)
    }
  }
  for (const text of ['null', '[]', '"string"', '{']) {
    fs.writeFileSync(config, text)
    assert.match(run(['init'], 1).error, /Fix or restore contextrake\.config\.json/)
    assert.equal(fs.readFileSync(config, 'utf8'), text)
    assert.ok(!fs.existsSync(file('.github')))
  }
})

test('scan accepts a Git root with spaces but rejects subdirectories and Git metadata', t => {
  const { file, run, p } = fixture(t)
  assert.equal(run(['scan', '--root', p.root])[0].path, 'validator.js')
  for (const dir of ['docs', '.git'])
    assert.match(run(['scan', '--root', file(dir)], 1).error, /Git repository root/)
})

test('reindexing preserves permissions under a restrictive umask', { skip: process.platform === 'win32' }, t => {
  const { p } = fixture(t)
  const target = indexFile(p)
  const before = fs.readFileSync(target)
  const previous = process.umask(0o077)
  try {
    for (const mode of [0o644, 0o640, 0o600]) {
      fs.chmodSync(target, mode)
      writeIndex(p)
      assert.equal(fs.statSync(target).mode & 0o777, mode)
      assert.deepEqual(fs.readFileSync(target), before)
    }
    fs.unlinkSync(target)
    writeIndex(p)
    assert.equal(fs.statSync(target).mode & 0o777, 0o600)
  } finally {
    process.umask(previous)
  }
})

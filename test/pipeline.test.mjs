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
  fs.symlinkSync('docs', file('.github'))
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

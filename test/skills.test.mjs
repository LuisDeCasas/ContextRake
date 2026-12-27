import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fixture } from './helpers.mjs'
import { indexFile } from '../src/index.mjs'
import { git } from '../src/scan.mjs'

const add = ['skills', 'add', 'example:payment-rule']
const ref = 'payment-rule@1.0.0'
const pin = f => f.edit('"kind":', '"skill": "' + ref + '", "kind":')

test('legacy indexes remain byte-identical, pins coexist and migration is explicit', t => {
  const f = fixture(t)
  const { run, p, file, edit } = f
  const index = indexFile(p)
  const legacy = fs.readFileSync(index)
  assert.equal(run([...add, '--dry-run']).status, 'planned')
  assert.ok(!fs.existsSync(file('.contextrake')))
  assert.equal(run(add).status, 'added')
  assert.equal(run(add).status, 'preserved')
  git(p.root, 'add', '.contextrake')
  assert.deepEqual(run(['changes']).uncovered, [])
  run(['index'])
  assert.deepEqual(fs.readFileSync(index), legacy)
  pin(f)
  run(['index'])
  const pinned = fs.readFileSync(index)
  assert.equal(JSON.parse(pinned).documents[0].skill, ref)
  const skill = run(['skills', 'show', ref])
  skill.requiredHeadings.push('Refunds')
  fs.writeFileSync(file('skill.json'), JSON.stringify(skill))
  assert.match(run(['skills', 'add', '.'], 1).error, /Bump/)
  skill.version = '2.0.0'
  fs.writeFileSync(file('skill.json'), JSON.stringify(skill))
  run(['skills', 'add', 'skill.json'])
  assert.equal(run(['skills', 'list']).skills.length, 2)
  assert.ok(run(['skills', 'validate']).valid)
  assert.ok(run(['validate']).valid)
  edit(ref, 'payment-rule@2.0.0')
  assert.match(run(['index'], 1).error, /Refunds/)
  assert.deepEqual(fs.readFileSync(index), pinned)
  fs.appendFileSync(f.topic, '\n## Refunds\nUnknown.\n')
  run(['index'])
  assert.ok(run(['validate']).valid)
})

test('skill validation ignores optional closing hashes without changing indexed headings', t => {
  const f = fixture(t)
  f.edit('## Eligibility', '## Eligibility ##')
  f.run(['index'])
  const doc = JSON.parse(fs.readFileSync(indexFile(f.p))).documents[0]
  assert.ok(doc.headings.includes('Eligibility ##'))

  f.run(add)
  pin(f)
  f.run(['index'])
  assert.ok(f.run(['validate']).valid)

  f.edit('Eligibility ##', 'Eligibility##')
  assert.match(f.run(['index'], 1).error, /requires heading Eligibility/)
})

test('missing, mismatched and modified pins fail explicitly', t => {
  const f = fixture(t)
  const { run, file, edit } = f
  pin(f)
  assert.match(run(['index'], 1).error, /Missing skill/)
  const target = file(run(add).target)
  run(['index'])
  const skill = run(['skills', 'show', ref])
  skill.instructions.push('Review exceptions')
  fs.writeFileSync(target, JSON.stringify(skill))
  assert.equal(run(['validate'], 1).valid, false)
  assert.match(run(['search', 'payment'], 1).error, /Reindex/)
  edit('"business"', '"contract"')
  assert.match(run(['index'], 1).error, /requires kind/)
  edit('"contract"', '"business"')
  edit('"symbol":"canPay",', '')
  assert.match(run(['index'], 1).error, /requires a symbol/)
  edit(ref, 'payment-rule@latest')
  assert.match(run(['index'], 1).error, /exact/)
})

test('reject invalid definitions, unsafe paths and symlink targets', t => {
  const { run, file } = fixture(t)
  run(['skills', 'add', 'example:api-field'])
  const skill = run(['skills', 'show', 'api-field@1.0.0'])
  for (const change of [{ schemaVersion: 2 }, { name: '../bad' }, { version: '1.x' },
    { requiredHeadings: [] }, { command: 'ignored' }, { requireSymbols: 'yes' }]) {
    fs.writeFileSync(file('bad.json'), JSON.stringify({ ...skill, ...change }))
    run(['skills', 'add', 'bad.json'], 1)
  }
  const dest = file('.contextrake/skills/' + ref + '.json')
  fs.symlinkSync(file('bad.json'), dest)
  assert.match(run(add, 1).error, /Symlink/)
  assert.match(run(['skills', 'validate'], 1).error, /Symlink/)
})

// Captured with the 94186cb CLI against its payment fixture and the two source edits below.
test('fixed pre-change indexes migrate without losing unrelated metadata silently', t => {
  const { p, run, edit, file } = fixture(t)
  const index = indexFile(p)
  const install = name => {
    const bytes = fs.readFileSync(new URL('./fixtures/94186cb/' + name + '.json', import.meta.url))
    fs.writeFileSync(index, bytes)
    return bytes
  }
  const standard = install('standard')
  assert.ok(run(['validate']).valid)
  run(['index'])
  assert.deepEqual(fs.readFileSync(index), standard)

  edit('"path":"validator.js","symbol":"canPay"', '"symbol":"canPay","path":"validator.js"')
  install('reordered')
  assert.equal(run(['validate'], 1).valid, false)
  run(['index'])
  assert.ok(run(['validate']).valid)

  edit('"symbol":"canPay"', '"note":"legacy-only","symbol":"canPay"')
  const extra = install('extra')
  assert.match(run(['index'], 1).error, /Back it up/)
  assert.deepEqual(fs.readFileSync(index), extra)
  fs.renameSync(index, file('index.backup'))
  run(['index'])
  assert.ok(run(['validate']).valid)
  assert.doesNotMatch(fs.readFileSync(index, 'utf8'), /legacy-only/)
})

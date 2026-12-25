import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fixture } from './helpers.mjs'

test('shared snapshots link validated topics to declared infrastructure', t => {
  const { run, file } = fixture(t)
  const start = 'payment/payment-validation'
  const record = { id: 'network/router', title: 'Gateway', summary: 'Routes requests',
    owner: 'Operations', reviewed: '2025-01-01', reference: 'OPS-1' }
  const link = { from: start, to: record.id, environment: 'prod', relation: 'uses', evidence: 'OPS-2' }
  const manifest = { version: 1, repositories: ['.'], external: [record],
    links: [link, { ...link, from: record.id, to: start }, { ...link, environment: 'dev' }] }
  const build = (status = 0) => {
    fs.writeFileSync(file('manifest.json'), JSON.stringify(manifest))
    return run(['combine', 'manifest.json'], status)
  }
  const save = obj => fs.writeFileSync(file('snapshot.json'), JSON.stringify(obj))
  const snapshot = build()
  save(snapshot)
  assert.equal(run(['find', 'snapshot.json', 'Gateway']).results[0].id, record.id)
  assert.equal(run(['find', 'snapshot.json', start]).results[0].id, start)
  const trace = run(['trace', 'snapshot.json', start, '--env', 'prod'])
  assert.equal(trace.edges.length, 2)
  assert.equal(trace.documents.length, 2)
  assert.deepEqual(run(['trace', 'snapshot.json', start, '--env', 'qa']).stops, [start])
  run(['export', 'snapshot.json'], 1)
  manifest.external = [{ ...record, id: start }]
  assert.match(build(1).error, /Duplicate/)
  manifest.external = []
  assert.match(build(1).error, /Invalid link/)
  manifest.links = []
  fs.appendFileSync(file('validator.js'), '// changed')
  assert.match(build(1).error, /Incomplete/)
})

test('combine clean checkouts at fleet scale', { skip: !process.env.RAKE_SCALE }, t => {
  const roots = Array.from({ length: 100 }, (_, i) => fixture(t, 'svc' + i).p.root)
  const { run, file } = fixture(t, 'hub')
  fs.writeFileSync(file('fleet.json'), JSON.stringify({ version: 1, repositories: roots }))
  const result = run(['combine', 'fleet.json'])
  assert.equal(result.documents.length, 100)
  assert.ok(result.repositories.every(r => !r.dirty))
})

test('sample traces the balance and exports citations for readers without a CLI', async t => {
  const { run, file } = fixture(t)
  const { fileURLToPath } = await import('node:url')
  const { shared } = await import('../src/shared.mjs')
  const snapshot = run(['combine', fileURLToPath(new URL('../examples/balance.json', import.meta.url))])
  fs.writeFileSync(file('sample.json'), JSON.stringify(snapshot))
  const trace = run(['trace', 'sample.json', 'web/balance', '--env', 'prod'])
  assert.deepEqual(trace.stops, ['partner/feed'])
  assert.equal(trace.edges.length, 4)
  const output = shared('export', file('sample.json'), [], {})
  assert.match(output, /JOB-44/)
  assert.match(output, /partner\/feed/)
})

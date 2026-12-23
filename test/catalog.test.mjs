import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './helpers.mjs'
import { writeIndex } from '../src/index.mjs'
import { catalog } from '../src/catalog.mjs'

test('qualifies IDs and separates bindings by environment', t => {
  const dirs = ['payments', 'ledger', 'audit'].map((name, i) => {
    const { p, edit } = fixture(t, name)
    const events = [{ topic: 'paid', environment: i === 2 ? 'dev' : 'prod', role: i ? 'consumer' : 'producer' }]
    edit('"related": []', '"related": [], "events": ' + JSON.stringify(events))
    writeIndex(p)
    return p.root
  })
  const result = catalog(dirs)
  assert.equal(result.skipped.length, 0)
  assert.equal(result.repositories[0].dirty, true)
  assert.deepEqual(result.relationships[0].consumers, ['ledger/payment-validation'])
  assert.equal(result.relationships[1].unresolved, true)
})

test('missing checkouts and ambiguous services are explicit partial results', t => {
  const { run } = fixture(t)
  const result = run(['catalog', '.', '.', 'absent'], 1)
  assert.equal(result.repositories.length, 1)
  assert.equal(result.skipped.length, 2)
})

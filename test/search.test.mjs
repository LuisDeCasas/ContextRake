import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fixture } from './helpers.mjs'
import { search } from '../src/search.mjs'
import { writeIndex } from '../src/index.mjs'

test('finds the exception by alias and cites the section', t => {
  const { run } = fixture(t)
  const [hit] = run(['search', 'insufficient funds'])
  assert.equal(hit.heading, 'Overdraft exception')
  assert.match(hit.excerpt, /overdraftEnabled/)
  assert.match(hit.file, /payment-validation.md$/)
  assert.deepEqual(run(['search', 'pineapple']), [])
})

test('exact symbols outrank body mentions and results are bounded', t => {
  const { p, topic } = fixture(t)
  fs.writeFileSync(topic + '.md', fs.readFileSync(topic, 'utf8')
    .replace('payment-validation', 'another').replace('"canPay"', '"other"'))
  writeIndex(p)
  const hits = search(p, 'canPay', 1)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].id, 'payment-validation')
  assert.throws(() => search(p, 'canPay', -1))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fixture } from './helpers.mjs'
import { search } from '../src/search.mjs'
import { loadIndex, writeIndex } from '../src/index.mjs'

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

for (const fence of ['```', '~~~']) {
  test('indexes and cites real headings around ' + fence + ' code', t => {
    const { p, topic } = fixture(t)
    fs.appendFileSync(topic, [
      '', '## Deployment', '  ' + fence + 'sh', '# cleanup', 'echo staging',
      fence + '  ', '## Verification', 'Confirm rollout.'
    ].join('\n'))
    writeIndex(p)
    assert.deepEqual(loadIndex(p).documents[0].headings.slice(3), ['Deployment', 'Verification'])
    assert.equal(search(p, 'cleanup')[0].heading, 'Deployment')
    assert.equal(search(p, 'staging')[0].heading, 'Deployment')
    assert.equal(search(p, 'rollout')[0].heading, 'Verification')
  })
}

test('a shorter or mismatched fence cannot expose a fake heading', t => {
  const { p, topic } = fixture(t)
  const metadata = fs.readFileSync(topic, 'utf8').split('# Payment validation')[0]
  fs.writeFileSync(topic, metadata + '~~~~sh\n~~~\n```\n# cleanup\n~~~~~\n')
  assert.throws(() => writeIndex(p), /Missing Markdown heading/)
})

test('alias alone cites the summary', t => {
  const { edit, p } = fixture(t)
  edit('insufficient funds', 'liquidity')
  writeIndex(p)
  assert.equal(search(p, 'liquidity')[0].excerpt, loadIndex(p).documents[0].summary)
})

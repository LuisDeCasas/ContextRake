import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { git } from '../src/scan.mjs'
import { writeIndex } from '../src/index.mjs'
import { shared } from '../src/shared.mjs'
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
  const snapshot = run(['combine', fileURLToPath(new URL('../examples/balance.json', import.meta.url))])
  fs.writeFileSync(file('sample.json'), JSON.stringify(snapshot))
  const trace = run(['trace', 'sample.json', 'web/balance', '--env', 'prod'])
  assert.deepEqual(trace.stops, ['partner/feed'])
  assert.equal(trace.edges.length, 4)
  const output = shared('export', file('sample.json'), [], {})
  assert.match(output, /JOB-44/)
  assert.match(output, /partner\/feed/)
})

function commit(root) {
  git(root, 'add', '-A')
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'update')
}

for (const ignored of [false, true]) {
  test('export rejects ' + (ignored ? 'ignored' : 'untracked') + ' topics and indexes', t => {
    const { p, file, run, edit } = fixture(t)
    const hub = fixture(t, 'hub')
    fs.writeFileSync(hub.file('fleet.json'), JSON.stringify({ version: 1, repositories: [p.root] }))
    const build = () => {
      const data = hub.run(['combine', 'fleet.json'])
      fs.writeFileSync(hub.file('snapshot.json'), JSON.stringify(data))
      return data.repositories[0].dirty
    }
    run(['skills', 'add', 'example:payment-rule'])
    edit('"kind":', '"skill":"payment-rule@1.0.0","kind":')
    writeIndex(p)
    fs.writeFileSync(file('.gitignore'), '.contextrake/\n')
    git(p.root, 'rm', '-r', '--cached', 'docs')
    if (ignored) fs.appendFileSync(file('.gitignore'), 'docs/\n')
    git(p.root, 'add', '.gitignore')
    git(p.root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'remove docs')
    assert.equal(build(), true)
    assert.match(hub.run(['export', 'snapshot.json'], 1).error, /clean/)
    git(p.root, 'add', '-f', 'docs/context/index.json')
    git(p.root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'index only')
    assert.equal(build(), true)
    git(p.root, 'add', '-f', 'docs')
    commit(p.root)
    assert.equal(build(), false)
    assert.match(shared('export', hub.file('snapshot.json'), [], {}), /payment-validation/)
  })
}

test('nested notes never reach readers and malformed snapshots fail before output', t => {
  const { edit, file, run, p } = fixture(t)
  edit('"symbol":', '"note":"private-text","symbol":')
  edit('"related":', '"events":[{"topic":"paid","environment":"prod","role":"producer","note":"private-text"}],"related":')
  writeIndex(p)
  assert.doesNotMatch(fs.readFileSync(file('docs/context/index.json'), 'utf8'), /private-text/)
  fs.writeFileSync(file('fleet.json'), '{"version":1,"repositories":["."]}')
  const snapshot = run(['combine', 'fleet.json'])
  assert.doesNotMatch(JSON.stringify(snapshot), /private-text/)
  const save = data => fs.writeFileSync(file('snapshot.json'), JSON.stringify(data))
  save(snapshot)
  assert.doesNotMatch(JSON.stringify(run(['find', 'snapshot.json', 'paid'])), /private-text/)
  for (const mutate of [
    s => delete s.built, s => s.documents.push(s.documents[0]), s => s.repositories.pop(),
    s => delete s.repositories[0].dirty, s => delete s.documents[0].sources,
    s => s.links.push({ from: s.documents[0].id, to: 'missing', environment: 'prod', relation: 'uses', evidence: 'x' })
  ]) {
    const data = structuredClone(snapshot)
    mutate(data)
    save(data)
    for (const cmd of ['find', 'trace', 'export'])
      assert.match(run([cmd, 'snapshot.json'], 1).error, /Rebuild/)
  }
})

test('clean exports require matching config presence and exact bytes even when Git status is clean', t => {
  const { p, file } = fixture(t)
  const hub = fixture(t, 'hub')
  const config = 'contextrake.config.json'
  fs.writeFileSync(hub.file('hub.json'), JSON.stringify({ version: 1, repositories: [p.root] }))
  function check(dirty) {
    assert.equal(git(p.root, 'status', '--porcelain'), '')
    const data = hub.run(['combine', 'hub.json'])
    assert.equal(data.repositories[0].dirty, dirty)
    fs.writeFileSync(hub.file('snapshot.json'), JSON.stringify(data))
    if (dirty) assert.match(hub.run(['export', 'snapshot.json'], 1).error, /clean/)
    else assert.match(shared('export', hub.file('snapshot.json'), [], {}), /payment-validation/)
  }
  check(false)
  git(p.root, 'update-index', '--assume-unchanged', config)
  fs.writeFileSync(file(config), '{"service":"billing"}')
  check(true)
  fs.writeFileSync(file(config), '{"service":"payment"}\n')
  check(true)
  fs.unlinkSync(file(config))
  check(true)
  git(p.root, 'update-index', '--no-assume-unchanged', config)
  fs.writeFileSync(file('.gitignore'), config + '\n')
  commit(p.root)
  check(false)
  fs.writeFileSync(file(config), '{"service":"billing"}')
  check(true)
})

test('saved snapshots enforce local paths, exact pins and local related topics without a checkout', t => {
  const { p } = fixture(t)
  const { run, file } = fixture(t, 'hub')
  const external = { id: 'payment/router', title: 'Gateway', summary: 'Routes requests',
    owner: 'Operations', reviewed: '2025-01-01', reference: 'OPS-1' }
  fs.writeFileSync(file('fleet.json'), JSON.stringify({ version: 1, repositories: [p.root], external: [external] }))
  const snapshot = run(['combine', 'fleet.json'])
  const topic = snapshot.documents[0]
  topic.skill = 'payment-rule@1.0.0'
  topic.skillDigest = 'a'.repeat(64)
  topic.sources[0].path = 'other/validator.js'
  const save = data => fs.writeFileSync(file('snapshot.json'), JSON.stringify(data))
  save(snapshot)
  assert.match(shared('export', file('snapshot.json'), [], {}), /other\/validator.js/)
  for (const mutate of [
    d => { d.skill = 'payment-rule@latest' },
    d => { d.file = '../topic.md' },
    d => { d.sources[0].path = '/private/validator.js' },
    d => { d.sources[0].path = 'C:/private/validator.js' },
    d => { d.related = [external.id] }
  ]) {
    const data = structuredClone(snapshot)
    mutate(data.documents[0])
    save(data)
    for (const args of [['find', 'snapshot.json', 'payment'], ['trace', 'snapshot.json', topic.id, '--env', 'prod'],
      ['export', 'snapshot.json']]) assert.match(run(args, 1).error, /Rebuild/)
  }
})

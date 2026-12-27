// Compare export with the original per-document filter on a deterministic fleet.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { shared } from '../src/shared.mjs'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rake-bench-'))
try {
  const file = path.join(dir, 'fleet.json')
  const repositories = Array.from({ length: 20 }, (_, i) =>
    ({ service: 'svc' + i, revision: 'a'.repeat(40), dirty: false }))
  const documents = repositories.flatMap(({ service }) => Array.from({ length: 100 }, (_, i) => ({
    id: service + '/topic' + i, kind: 'business', file: 'docs/' + i + '.md', title: 'Example',
    summary: 'Example summary', headings: ['Details'], aliases: [], related: [], events: [],
    sources: [{ path: 'example.js', sha256: 'a'.repeat(64) }], digest: 'b'.repeat(64)
  })))
  const links = documents.flatMap((d, i) => Array.from({ length: 5 }, (_, j) => ({
    from: d.id, to: documents[(i + j + 1) % documents.length].id,
    relation: 'uses', environment: 'prod', evidence: 'ref-' + j
  })))
  const built = new Date().toISOString()
  fs.writeFileSync(file, JSON.stringify({ format: 'contextrake/shared-v1', built, repositories,
    documents, links, relationships: [], skipped: [] }))
  console.time('reference render')
  const lines = ['ContextRake snapshot ' + built]
  for (const d of documents) {
    lines.push('', d.id + ' — Example', d.summary, d.file + ' @ ' + repositories[0].revision, 'Details', 'example.js ')
    for (const e of links.filter(e => e.from === d.id))
      lines.push('[prod] ' + e.from + ' uses -> ' + e.to + ' (' + e.evidence + ')')
  }
  const expected = lines.join('\n') + '\n'
  console.timeEnd('reference render')
  console.time('read, validate and export')
  const output = shared('export', file, [], {})
  console.timeEnd('read, validate and export')
  assert.equal(output, expected)
  console.log('Identical output for 2,000 topics and 10,000 links')
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}

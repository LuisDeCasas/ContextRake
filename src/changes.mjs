import { scan } from './scan.mjs'
import { build, loadIndex, serialize } from './index.mjs'

export function changes(p, index) {
  const report = {}
  if (!index) {
    index = loadIndex(p)
    try {
      if (serialize(build(p)) !== serialize(index))
        report.warning = 'Topics changed. Review Markdown and run contextrake index.'
    } catch (error) {
      report.warning = 'Check context topics before reindexing. ' + error.message
    }
  }
  const current = new Map(scan(p).map(s => [s.path, s.sha256]))
  const known = new Set()
  const affected = []
  for (const doc of index.documents) {
    for (const source of doc.sources) {
      known.add(source.path)
      if (current.get(source.path) !== source.sha256)
        affected.push({ id: doc.id, path: source.path,
          reason: current.has(source.path) ? 'modified' : 'missing or excluded' })
    }
  }
  return { ...report, affected, uncovered: [...current.keys()].filter(file => !known.has(file)) }
}

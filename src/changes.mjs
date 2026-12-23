import { scan } from './scan.mjs'
import { loadIndex } from './index.mjs'

export function changes(p, index = loadIndex(p)) {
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
  return { affected, uncovered: [...current.keys()].filter(file => !known.has(file)) }
}

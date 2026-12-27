import { git, project } from './scan.mjs'
import { validate } from './validate.mjs'
import { build } from './index.mjs'
import { relationships } from './relationships.mjs'

export function catalog(dirs) {
  if (!dirs.length) throw Error('Specify one or more local repository roots')
  const repositories = [], documents = [], skipped = []
  for (const dir of dirs) {
    try {
      const p = project(dir)
      if (repositories.some(r => r.service === p.service)) throw Error('Duplicate service ' + p.service)
      const index = build(p)
      const { valid, errors } = validate(p, index)
      if (!valid) throw Error(errors.join(', '))
      const revision = git(p.root, 'rev-parse', 'HEAD').trim()
      const entries = index.documents
      const dirty = !!git(p.root, 'status', '--porcelain', '--untracked-files=normal').trim() ||
        !matchesRevision(p, revision, index)
      repositories.push({ service: p.service, revision, dirty })
      const qualify = id => p.service + '/' + id
      for (const d of entries) documents.push({ ...d, id: qualify(d.id), related: d.related.map(qualify) })
    } catch (error) {
      skipped.push({ dir, error: error.message })
    }
  }
  return { repositories, skipped, documents, relationships: relationships(documents) }
}

// status can miss ignored files and content hidden by Git filters or index flags.
function matchesRevision(p, revision, index) {
  const paths = new Set([p.output + '/index.json'])
  for (const doc of index.documents) {
    paths.add(doc.file)
    for (const source of doc.sources) paths.add(source.path)
  }
  const config = 'contextrake.config.json'
  if (p.hasConfig) paths.add(config)
  const blobs = new Map()
  for (const record of git(p.root, 'ls-tree', '-rz', revision).split('\0')) {
    const tab = record.indexOf('\t')
    const name = record.slice(tab + 1)
    if (name === config && !p.hasConfig) return false
    if (paths.has(name) && record.startsWith('100')) blobs.set(name, record.slice(0, tab).split(' ')[2])
  }
  if (blobs.size !== paths.size) return false
  const names = [...paths]
  for (let i = 0; i < names.length; i += 64) {
    const batch = names.slice(i, i + 64)
    const hashes = git(p.root, 'hash-object', '--no-filters', '--', ...batch).trim().split('\n')
    if (batch.some((name, j) => blobs.get(name) !== hashes[j])) return false
  }
  return true
}

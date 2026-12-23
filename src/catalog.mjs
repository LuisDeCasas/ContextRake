import { git, project } from './scan.mjs'
import { validate } from './validate.mjs'
import { loadIndex } from './index.mjs'
import { relationships } from './relationships.mjs'

export function catalog(dirs) {
  if (!dirs.length) throw Error('Specify one or more local repository roots')
  const repositories = [], documents = [], skipped = []
  for (const dir of dirs) {
    try {
      const p = project(dir)
      if (repositories.some(r => r.service === p.service)) throw Error('Duplicate service ' + p.service)
      const { valid, errors } = validate(p)
      if (!valid) throw Error(errors.join(', '))
      const revision = git(p.root, 'rev-parse', 'HEAD').trim()
      const dirty = !!git(p.root, 'status', '--porcelain').trim()
      const entries = loadIndex(p).documents
      repositories.push({ service: p.service, revision, dirty })
      const qualify = id => p.service + '/' + id
      for (const d of entries) documents.push({ ...d, id: qualify(d.id), related: d.related.map(qualify) })
    } catch (error) {
      skipped.push({ dir, error: error.message })
    }
  }
  return { repositories, skipped, documents, relationships: relationships(documents) }
}

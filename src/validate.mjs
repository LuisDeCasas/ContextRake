import fs from 'node:fs'
import { build, indexFile, serialize } from './index.mjs'
import { changes } from './changes.mjs'

export function validate(p) {
  const index = build(p)
  const errors = []
  if (!index.documents.length) errors.push('No context documents')
  if (!fs.existsSync(indexFile(p)) || fs.readFileSync(indexFile(p), 'utf8') !== serialize(index))
    errors.push('Index missing or out of date. Run contextrake index.')
  const { affected } = changes(p, index)
  for (const { id, path, reason } of affected) errors.push(id + ': ' + reason + ' source ' + path)
  return { valid: !errors.length, errors }
}

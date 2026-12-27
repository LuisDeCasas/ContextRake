import fs from 'node:fs'
import { compare, local } from './scan.mjs'
import { readDocument, validEntry } from './document.mjs'

export const indexFile = p => local(p.root, p.output + '/index.json')
export const serialize = data => JSON.stringify(data, null, 2) + '\n'

function markdown(dir, prefix) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => {
    const file = prefix + '/' + item.name
    if (item.isSymbolicLink()) throw Error('Symlink in context: ' + file)
    if (item.isDirectory()) return markdown(dir + '/' + item.name, file)
    return item.isFile() && file.endsWith('.md') ? [file] : []
  })
}

export function build(p) {
  if (!fs.existsSync(p.dir)) throw Error('Create a Markdown topic under ' + p.output + ' before indexing')
  const ids = new Set()
  const documents = markdown(p.dir, p.output).sort(compare).map(file => {
    try {
      const { entry } = readDocument(p, file)
      if (ids.has(entry.id)) throw Error('Duplicate ID ' + entry.id)
      ids.add(entry.id)
      return entry
    } catch (error) {
      throw Error(file + ': ' + error.message)
    }
  })
  for (const doc of documents)
    for (const ref of doc.related)
      if (!ids.has(ref)) throw Error(doc.file + ': Broken reference ' + ref)
  return documents.length ? { version: 1, documents } : { version: 1, format: 'contextrake/index', documents }
}

export function loadIndex(p) {
  const file = indexFile(p)
  if (!fs.existsSync(file)) throw Error('Missing ' + file + '. Run contextrake index.')
  try {
    if (!fs.lstatSync(file).isFile()) throw Error()
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (data?.version !== 1 || !Array.isArray(data.documents)) throw Error()
    const empty = !data.documents.length
    if (Object.keys(data).length !== (empty ? 3 : 2) ||
        (empty && data.format !== 'contextrake/index') ||
        !data.documents.every(d => validEntry(d) && d.file.startsWith(p.output + '/'))) throw Error()
    const ids = new Set(data.documents.map(d => d.id))
    if (ids.size !== data.documents.length || data.documents.some(d => d.related.some(id => !ids.has(id))))
      throw Error()
    return data
  } catch {
    throw Error('Unrecognized or damaged ' + file + '. Back it up and move it aside, verify output and run contextrake index.')
  }
}

export function writeIndex(p) {
  const data = build(p)
  const target = indexFile(p)
  const existing = fs.lstatSync(target, { throwIfNoEntry: false })
  if (existing) loadIndex(p)
  const tmp = fs.mkdtempSync(p.dir + '/.index-')
  try {
    const staged = tmp + '/index.json'
    fs.writeFileSync(staged, serialize(data), { flag: 'wx', mode: existing ? 0o600 : undefined, flush: true })
    if (existing) {
      // Creation applies the process umask. Restore access bits before the atomic swap.
      fs.chmodSync(staged, existing.mode & 0o777)
      fs.renameSync(staged, target)
    } else fs.linkSync(staged, target)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  return { documents: data.documents.length, file: p.output + '/index.json' }
}

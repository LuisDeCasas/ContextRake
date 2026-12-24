import fs from 'node:fs'
import { compare, local } from './scan.mjs'
import { readDocument } from './document.mjs'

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
  return { version: 1, documents }
}

export function loadIndex(p) {
  const data = JSON.parse(fs.readFileSync(indexFile(p), 'utf8'))
  if (data.version !== 1 || !Array.isArray(data.documents)) throw Error('Unsupported index')
  return data
}

export function writeIndex(p) {
  const data = build(p)
  fs.writeFileSync(indexFile(p), serialize(data))
  return { documents: data.documents.length, file: p.output + '/index.json' }
}

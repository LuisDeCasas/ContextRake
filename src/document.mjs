import fs from 'node:fs'
import { hash, local } from './scan.mjs'

const id = /^[a-z0-9][a-z0-9._-]*$/
const nonempty = value => typeof value === 'string' && value.trim().length > 0

export function readDocument(project, file) {
  const bytes = fs.readFileSync(local(project.root, file))
  const text = bytes.toString('utf8').replaceAll('\r\n', '\n')
  const match = /^~~~json\n([\s\S]*?)\n~~~\n([\s\S]+)$/.exec(text)
  if (!match) throw Error('Expected a leading ~~~json metadata block')
  const { id: key, kind, title, summary, aliases = [], related = [], sources, events = [] } = JSON.parse(match[1])
  if (![key, title, summary].every(nonempty) || !id.test(key) ||
      !['overview', 'business', 'technical', 'contract'].includes(kind))
    throw Error('Invalid id, kind, title or summary')
  for (const list of [aliases, related])
    if (!Array.isArray(list) || !list.every(nonempty)) throw Error('Expected string arrays')
  if (!Array.isArray(sources) || !sources.length) throw Error('Missing source evidence')
  for (const source of sources) {
    if (!nonempty(source.path) || !/^[a-f0-9]{64}$/.test(source.sha256) ||
        (source.symbol !== undefined && !nonempty(source.symbol))) throw Error('Invalid source evidence')
    local(project.root, source.path)
  }
  if (!Array.isArray(events) || !events.every(e => nonempty(e.topic) &&
      nonempty(e.environment) && ['producer', 'consumer'].includes(e.role)))
    throw Error('Invalid event binding')
  const body = match[2].trim()
  const headings = [...body.matchAll(/^#{1,6} (.+)$/gm)].map(m => m[1])
  if (!headings.length) throw Error('Missing Markdown heading')
  return { body, entry: { id: key, file, kind, title, summary, aliases, related,
    sources, events, headings, digest: hash(bytes) } }
}

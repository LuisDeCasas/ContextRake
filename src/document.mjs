import { checkSkill, validPin } from './skills.mjs'
import fs from 'node:fs'
import { hash, local, validPath } from './scan.mjs'

const id = /^[a-z0-9][a-z0-9._-]*$/
const nonempty = value => typeof value === 'string' && value.trim().length > 0

// Parse once so indexing and excerpt selection agree on section boundaries.
function parseSections(body) {
  const headings = []
  const lines = []
  let fence = ''
  for (const line of body.split('\n')) {
    if (fence) {
      // Only the same marker, at least as long as the opener, closes a block.
      const close = /^ {0,3}(`+|~+)[ \t]*$/.exec(line)
      if (close?.[1].startsWith(fence)) {
        fence = ''
        continue
      }
    } else {
      const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
      if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
        fence = open[1]
        continue
      }
      const heading = /^ {0,3}#{1,6}[ \t]+(.+)$/.exec(line)?.[1].trim()
      if (heading) {
        headings.push(heading)
        continue
      }
    }
    if (line.trim()) lines.push({ section: headings.at(-1), text: line.trim() })
  }
  return { headings, lines }
}

export function readDocument(project, file) {
  const bytes = fs.readFileSync(local(project.root, file))
  const text = bytes.toString('utf8').replaceAll('\r\n', '\n')
  const match = /^~~~json\n([\s\S]*?)\n~~~\n([\s\S]+)$/.exec(text)
  if (!match) throw Error('Expected a leading ~~~json metadata block')
  const { id: key, kind, title, summary, aliases = [], related = [], sources, skill, events = [] } = JSON.parse(match[1])
  if (![key, title, summary].every(nonempty) || !id.test(key) ||
      !['overview', 'business', 'technical', 'contract'].includes(kind))
    throw Error('Invalid id, kind, title or summary')
  for (const list of [aliases, related])
    if (!Array.isArray(list) || !list.every(nonempty)) throw Error('Expected string arrays')
  if (!Array.isArray(sources) || !sources.length) throw Error('Missing source evidence')
  for (const source of sources) {
    if (!nonempty(source.path) || !nonempty(source.sha256) || !/^[a-f0-9]{64}$/.test(source.sha256) ||
        (source.symbol !== undefined && !nonempty(source.symbol))) throw Error('Invalid source evidence')
    local(project.root, source.path)
  }
  if (!Array.isArray(events) || !events.every(e => nonempty(e.topic) &&
      nonempty(e.environment) && ['producer', 'consumer'].includes(e.role)))
    throw Error('Invalid event binding')
  const body = match[2].trimEnd()
  const { headings, lines } = parseSections(body)
  if (!headings.length) throw Error('Missing Markdown heading')
  return { body, lines, entry: { id: key, file, kind, title, summary, aliases, related,
    sources: sources.map(({ path, symbol, sha256 }) => ({ path, symbol, sha256 })),
    events: events.map(({ topic, environment, role }) => ({ topic, environment, role })),
    headings, digest: hash(bytes),
    ...(skill === undefined ? {} : checkSkill(project, skill, { kind, headings, sources })) } }
}

const digest = s => nonempty(s) && /^[a-f0-9]{64}$/.test(s)
const strings = a => Array.isArray(a) && a.every(nonempty)
const only = (obj, keys) => Object.keys(obj).every(k => keys.includes(k))

// Saved entries must have the same closed set of fields as generated entries.
export function validEntry(d, qualified = false) {
  const topic = key => nonempty(key) && (qualified ? /^[\w.-]+\/[a-z0-9][a-z0-9._-]*$/.test(key) : id.test(key))
  return topic(d?.id) && nonempty(d.title) && nonempty(d.summary) && validPath(d.file) && d.file.endsWith('.md') &&
    ['overview', 'business', 'technical', 'contract'].includes(d.kind) && digest(d.digest) &&
    strings(d.aliases) && strings(d.headings) && d.headings.length &&
    Array.isArray(d.related) && d.related.every(topic) &&
    Array.isArray(d.sources) && d.sources.length && d.sources.every(s =>
      validPath(s?.path) && digest(s.sha256) && (s.symbol === undefined || nonempty(s.symbol)) &&
      only(s, ['path', 'symbol', 'sha256'])) &&
    Array.isArray(d.events) && d.events.every(e => nonempty(e?.topic) && nonempty(e.environment) &&
      ['producer', 'consumer'].includes(e.role) && only(e, ['topic', 'environment', 'role'])) &&
    (d.skill === undefined ? d.skillDigest === undefined : validPin(d.skill) && digest(d.skillDigest)) &&
    only(d, ['id', 'file', 'kind', 'title', 'summary', 'aliases', 'related', 'sources', 'events',
      'headings', 'digest', 'skill', 'skillDigest'])
}

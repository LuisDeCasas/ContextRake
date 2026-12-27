import { isDeepStrictEqual } from 'node:util'
import { validEntry } from './document.mjs'
import { relationships } from './relationships.mjs'
import fs from 'node:fs'
import { dirname, resolve } from 'node:path'
import { catalog } from './catalog.mjs'
import { compare } from './scan.mjs'

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const filled = s => typeof s === 'string' && !!s.trim()

function validExternal(d) {
  return d && [d.id, d.title, d.summary, d.owner, d.reference, d.reviewed].every(filled) &&
    /^[\w.-]+\/[a-z0-9][a-z0-9._-]*$/.test(d.id) &&
    /^\d{4}-\d\d-\d\d$/.test(d.reviewed) && Number.isFinite(Date.parse(d.reviewed)) &&
    new Date(d.reviewed).toISOString().slice(0, 10) === d.reviewed
}

// Keep cross-team declarations separate from version 1 repository indexes.
export function combine(file) {
  const { version, repositories, external = [], links = [] } = read(file)
  if (version !== 1 || !Array.isArray(repositories) || !repositories.every(filled) ||
      !Array.isArray(external) || !Array.isArray(links)) throw Error('Invalid shared manifest')
  const data = repositories.length ? catalog(repositories.map(p => resolve(dirname(file), p))) :
    { repositories: [], documents: [], relationships: [], skipped: [] }
  if (data.skipped.length) throw Error('Incomplete catalog: ' + JSON.stringify(data.skipped))
  const ids = new Set(data.documents.map(d => d.id))
  for (const d of external) {
    if (!validExternal(d))
      throw Error('Invalid external record ' + d?.id)
    if (ids.has(d.id)) throw Error('Duplicate ID ' + d.id)
    ids.add(d.id)
    const { id, title, summary, owner, reference, reviewed } = d
    data.documents.push({ id, title, summary, kind: 'external', owner, reference, reviewed })
  }
  if (!ids.size) throw Error('Empty catalog')
  const edges = links.map(({ from, to, relation, environment, evidence }) => {
    if (!ids.has(from) || !ids.has(to) || ![relation, environment, evidence].every(filled))
      throw Error('Invalid link ' + from + ' -> ' + to)
    return { from, to, relation, environment, evidence }
  })
  return { format: 'contextrake/shared-v1', built: new Date().toISOString(), ...data, links: edges }
}

export function shared(command, file, args, options) {
  if (command === 'combine' && !args.length) return combine(file)
  const data = loadSnapshot(file)
  const { documents, links, repositories, built } = data
  const dirty = repositories.filter(r => r.dirty).map(r => r.service)
  if (command === 'find') {
    const limit = Number(options.limit)
    const query = args.join(' ').trim().toLowerCase()
    const terms = [...new Set(query.match(/[\p{L}\p{N}_]+/gu))]
    if (!terms.length || !Number.isInteger(limit) || limit < 1 || limit > 50)
      throw Error('Provide search terms and limit 1–50')
    const results = []
    for (const d of documents) {
      const fields = [d.id, d.title, d.summary, d.owner, d.reference, ...d.aliases ?? [],
        ...d.headings ?? [], ...d.sources?.flatMap(s => [s.path, s.symbol]) ?? [],
        ...d.events?.map(e => e.topic) ?? []].join(' ').toLowerCase()
      const rank = terms.filter(t => fields.includes(t)).length + (d.id.toLowerCase() === query ? terms.length : 0)
      if (rank) results.push({ ...d, rank })
    }
    results.sort((a, b) => b.rank - a.rank || compare(a.id, b.id))
    return { built, dirty, total: results.length, results: results.slice(0, limit) }
  }
  if (command === 'trace') {
    const [start] = args
    const environment = options.env
    const nodes = new Map(documents.map(d => [d.id, d]))
    if (args.length !== 1 || !nodes.has(start) || !filled(environment))
      throw Error('Provide a known service/topic and --env NAME')
    const outgoing = new Map()
    for (const edge of links) {
      if (edge.environment !== environment) continue
      if (!outgoing.has(edge.from)) outgoing.set(edge.from, [])
      outgoing.get(edge.from).push(edge)
    }
    const seen = new Set([start]), edges = [], stops = []
    for (const id of seen) {
      if (!outgoing.has(id)) stops.push(id)
      for (const edge of outgoing.get(id) ?? []) {
        edges.push(edge)
        seen.add(edge.to)
      }
    }
    return { built, dirty, start, environment, edges, stops, documents: [...seen].map(id => nodes.get(id)) }
  }
  if (command === 'export' && !args.length) {
    if (dirty.length) throw Error('Rebuild from clean checkouts before export')
    const lines = ['ContextRake snapshot ' + built]
    const outgoing = Map.groupBy(links, e => e.from)
    const revisions = new Map(repositories.map(r => [r.service, r.revision]))
    for (const d of documents) {
      lines.push('', d.id + ' — ' + d.title, d.summary)
      if (d.kind === 'external') lines.push('External declaration by ' + d.owner + ' reviewed ' + d.reviewed + ' via ' + d.reference)
      else {
        const revision = revisions.get(d.id.split('/')[0])
        lines.push(d.file + ' @ ' + revision, ...d.aliases, ...d.headings,
          ...d.sources.map(s => s.path + ' ' + (s.symbol ?? '')))
      }
      for (const e of outgoing.get(d.id) ?? [])
        lines.push('[' + e.environment + '] ' + e.from + ' ' + e.relation + ' -> ' + e.to + ' (' + e.evidence + ')')
    }
    return lines.join('\n') + '\n'
  }
  throw Error('Unexpected arguments. See --help')
}

function loadSnapshot(file) {
  let data
  try {
    data = read(file)
  } catch (error) {
    throw Error('Cannot read snapshot. Check the path or rerun combine. ' + error.message)
  }
  function invalid(field) {
    throw Error('Invalid snapshot ' + field + '. Rebuild with contextrake combine.')
  }
  if (data?.format !== 'contextrake/shared-v1') invalid('format')
  const { built, repositories, documents, links, skipped } = data
  if (!filled(built) || !Number.isFinite(Date.parse(built)) || new Date(built).toISOString() !== built)
    invalid('build time')
  if (![repositories, documents, links, skipped].every(Array.isArray) || skipped.length || !documents.length)
    invalid('collections')
  const services = new Set()
  for (const r of repositories) {
    if (!filled(r?.service) || !/^[\w.-]+$/.test(r.service) || services.has(r.service) ||
        !filled(r.revision) || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(r.revision) ||
        typeof r.dirty !== 'boolean') invalid('repository')
    services.add(r.service)
  }
  const ids = new Set(), local = []
  for (const d of documents) {
    if (!filled(d?.id) || ids.has(d.id)) invalid('document ID')
    ids.add(d.id)
    if (d.kind === 'external') {
      if (!validExternal(d) || Object.keys(d).length !== 7) invalid('external record')
    } else {
      if (!validEntry(d, true) || !services.has(d.id.split('/')[0])) invalid('repository document')
      local.push(d)
    }
  }
  const localIds = new Set(local.map(d => d.id))
  if (local.some(d => d.related.some(id => !localIds.has(id) || id.split('/')[0] !== d.id.split('/')[0])))
    invalid('related topic')
  if (!isDeepStrictEqual(data.relationships, relationships(local))) invalid('relationships')
  for (const e of links)
    if (!ids.has(e?.from) || !ids.has(e.to) || ![e.relation, e.environment, e.evidence].every(filled) ||
        Object.keys(e).length !== 5) invalid('link')
  return data
}

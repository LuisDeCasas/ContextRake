import { loadIndex } from './index.mjs'
import { readDocument } from './document.mjs'
import { compare } from './scan.mjs'

export function search(p, query, limit = 5) {
  const q = query.trim().toLowerCase()
  const terms = [...new Set(q.match(/[\p{L}\p{N}_]+/gu))]
  if (!terms.length) throw Error('Provide search terms')
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw Error('Limit must be 1–50')
  const results = []
  for (const record of loadIndex(p).documents) {
    if (!record.file.startsWith(p.output + '/') || !record.file.endsWith('.md'))
      throw Error('Unexpected index path')
    const { entry, body } = readDocument(p, record.file)
    if (entry.digest !== record.digest) throw Error('Reindex changed document ' + record.file)
    const { id, title, aliases, headings, summary, sources, file } = entry
    const identifiers = [id, ...sources.map(s => s.symbol).filter(Boolean)]
    const exact = identifiers.some(s => s.toLowerCase() === q)
    function score(strings) {
      const text = strings.join(' ').toLowerCase()
      return terms.filter(t => text.includes(t)).length / terms.length
    }
    const rank = (exact ? 100 : 0) + 20 * score(identifiers) + 10 * score([title]) +
      8 * score(aliases) + 5 * score(headings) + 3 * score([summary]) + score([body])
    if (!rank) continue
    let heading = headings[0]
    let best = -1
    let excerpt = summary
    let section = heading
    for (const line of body.split('\n')) {
      if (/^#{1,6} /.test(line)) section = line.replace(/^#+ /, '')
      else if (line.trim() && score([section, line]) > best) {
        best = score([section, line])
        excerpt = line.trim()
        heading = section
      }
    }
    results.push({ id, title, file, heading, excerpt: excerpt.slice(0, 320), rank })
  }
  return results.sort((a, b) => b.rank - a.rank || compare(a.id, b.id)).slice(0, limit)
}

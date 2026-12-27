import fs from 'node:fs'
import path from 'node:path'
import { hash, local } from './scan.mjs'

const registry = '.contextrake/skills'
const namePattern = /^[a-z][a-z0-9-]{0,63}$/
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const allowed = ['schemaVersion', 'name', 'version', 'description', 'instructions',
  'kind', 'requiredHeadings', 'requireSymbols']
const filled = s => typeof s === 'string' && s.trim() !== ''
const strings = a => Array.isArray(a) && a.length && a.every(filled)

function parse(bytes) {
  const d = JSON.parse(bytes)
  if (d?.schemaVersion !== 1) throw Error('Unsupported skill schemaVersion (expected 1)')
  const unknown = Object.keys(d).filter(k => !allowed.includes(k))
  if (unknown.length) throw Error('Unknown skill fields: ' + unknown.join(', '))
  if (!filled(d.name) || !namePattern.test(d.name) || !filled(d.version) || !versionPattern.test(d.version))
    throw Error('Expected lowercase skill name and exact major.minor.patch version')
  if (!filled(d.description) || !strings(d.instructions) || !strings(d.requiredHeadings) ||
      new Set(d.requiredHeadings).size !== d.requiredHeadings.length ||
      d.requiredHeadings.some(h => h.trim() !== h || /[\r\n]/.test(h)) ||
      !['overview', 'business', 'technical', 'contract'].includes(d.kind) ||
      typeof d.requireSymbols !== 'boolean') throw Error('Invalid skill rules or instructions')
  return d
}

const key = d => d.name + '@' + d.version
const digest = d => hash(JSON.stringify(d, allowed))

export function validPin(ref) {
  if (typeof ref !== 'string') return false
  const [name, version, ...extra] = ref.split('@')
  return namePattern.test(name) && versionPattern.test(version) && !extra.length
}

export function readSkill(p, ref) {
  if (!validPin(ref)) throw Error('Expected exact skill name@version')
  const file = local(p.root, registry + '/' + ref + '.json')
  if (!fs.existsSync(file)) throw Error('Missing skill ' + ref)
  const skill = parse(fs.readFileSync(file))
  if (key(skill) !== ref) throw Error('Skill identity mismatch: ' + ref)
  return skill
}

export function checkSkill(p, ref, { kind, headings, sources }) {
  const skill = readSkill(p, ref)
  if (kind !== skill.kind) throw Error(ref + ' requires kind ' + skill.kind)
  // Strip optional ATX closing hashes only for skill comparisons.
  const titles = new Set(headings.map(h => h.replace(/[ \t]#+$/, '').trimEnd()))
  for (const heading of skill.requiredHeadings)
    if (!titles.has(heading)) throw Error(ref + ' requires heading ' + heading)
  if (skill.requireSymbols && sources.some(s => !s.symbol))
    throw Error(ref + ' requires a symbol for every source')
  return { skill: ref, skillDigest: digest(skill) }
}

function add(p, source, dryRun) {
  let file
  if (source.startsWith('example:')) {
    const name = source.slice(8)
    if (!namePattern.test(name)) throw Error('Invalid example name')
    file = new URL('../examples/skills/' + name + '.json', import.meta.url)
  } else {
    file = path.resolve(p.root, source)
    if (fs.lstatSync(file).isDirectory()) file = path.join(file, 'skill.json')
  }
  if (!fs.lstatSync(file).isFile()) throw Error('Expected a regular skill file')
  const skill = parse(fs.readFileSync(file))
  const ref = key(skill)
  const target = registry + '/' + ref + '.json'
  const dest = local(p.root, target)
  const exists = fs.existsSync(dest)
  if (exists && digest(readSkill(p, ref)) !== digest(skill))
    throw Error(ref + ' already exists with different content. Bump the version.')
  if (!exists && !dryRun) {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, JSON.stringify(skill, null, 2) + '\n', { flag: 'wx' })
  }
  return { ref, target, dryRun, status: exists ? 'preserved' : dryRun ? 'planned' : 'added' }
}

export function skills(p, [action, ...args], dryRun) {
  if (action === 'add' && args.length === 1) return add(p, args[0], dryRun)
  if (dryRun) throw Error('Use --dry-run with skills add')
  if (action === 'show' && args.length === 1) return readSkill(p, args[0])
  if (['list', 'validate'].includes(action) && !args.length) {
    const dir = local(p.root, registry)
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : []
    const installed = files.map(file => {
      const ref = file.slice(0, -5)
      const d = readSkill(p, ref)
      return { ref, description: d.description, digest: digest(d) }
    })
    return { valid: true, skills: installed }
  }
  throw Error('Expected skills add FILE, list, show NAME@VERSION or validate')
}

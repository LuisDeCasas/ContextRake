import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

export const hash = bytes => createHash('sha256').update(bytes).digest('hex')
export const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0
export const git = (root, ...args) => execFileSync('git', args, {
  cwd: root, stdio: 'pipe', encoding: 'utf8', maxBuffer: 128 * 1024 * 1024
})

export function validPath(relative) {
  return typeof relative === 'string' && !relative.split('/').some(part =>
    !part || part === '.' || part === '..' || /[\\:\x00-\x1f]/.test(part) || /^\.git$/i.test(part))
}

// Check each ancestor before reading or creating a file, including init targets.
export function local(root, relative) {
  if (!validPath(relative)) throw Error('Unsafe repository path: ' + relative)
  let file = root
  for (const part of relative.split('/')) {
    file = path.join(file, part)
    if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error('Symlink not allowed: ' + relative)
  }
  return file
}

export function project(dir) {
  const root = fs.realpathSync(dir)
  // Git and Windows can spell the same directory differently (short names, casing).
  let atRoot
  try {
    atRoot = git(root, 'rev-parse', '--is-inside-work-tree', '--show-prefix').trim() === 'true'
  } catch {
    throw Error('Install Git 2.31+ and run from a Git repository or run git init first')
  }
  if (!atRoot) throw Error('Use the Git repository root')
  const file = local(root, 'contextrake.config.json')
  try {
    const raw = fs.existsSync(file) ? fs.readFileSync(file) : undefined
    const config = raw ? JSON.parse(raw) : {}
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw Error('Expected a JSON object')
    return configure(root, config, raw !== undefined)
  } catch (error) {
    const detail = error instanceof SyntaxError ? 'Invalid JSON' : error.message
    throw Error('Fix or restore contextrake.config.json. ' + detail)
  }
}

function configure(root, config, hasConfig) {
  const { service = path.basename(root).replace(/[^\w.-]+/g, '-'), output = 'docs/context', include = ['.'],
    exclude = [], maxBytes = 1048576 } = config
  if (typeof service !== 'string' || !/^[\w.-]+$/.test(service) ||
      !Number.isSafeInteger(maxBytes) || maxBytes < 1 || !Array.isArray(include) ||
      !Array.isArray(exclude) || !include.length) throw Error('Invalid ContextRake configuration. Set a simple service ID.')
  if (![output, ...include, ...exclude].every(p => typeof p === 'string'))
    throw Error('Set repository paths to strings')
  for (const p of include) if (p !== '.') local(root, p)
  for (const p of exclude) if (p !== '.' && !validPath(p)) throw Error('Unsafe repository path: ' + p)
  return { root, hasConfig, service, output, dir: local(root, output), include, exclude, maxBytes }
}

const ignored = /(^|\/)(node_modules|vendor|build|dist|target|coverage|\.next|\.venv|__pycache__|\.github\/(agents|skills))\//i
const sensitive = /(^|\/)(\.env[^/]*|\.npmrc|\.netrc|id_(rsa|ed25519|ecdsa|dsa)(?:_sk)?|[^/]*(secret|credential)[^/]*|[^/]*\.(pem|key|p12|pfx|jks))$/i
const under = (file, prefix) => prefix === '.' || file === prefix || file.startsWith(prefix + '/')

export function scan({ root, include, exclude, output, maxBytes }) {
  const sources = []
  for (const file of git(root, 'ls-files', '-z', '--cached', '--deduplicate').split('\0')) {
    if (!file || under(file, '.contextrake/skills') || !include.some(p => under(file, p)) || exclude.some(p => under(file, p)) ||
        under(file, output) || ignored.test(file) || sensitive.test(file) ||
        file === '.github/workflows/context-check.yml' || file === 'contextrake.config.json') continue
    let name
    try {
      name = local(root, file)
    } catch (error) {
      if (/^(Unsafe repository path|Symlink not allowed): /.test(error.message)) continue
      throw error
    }
    const stat = fs.statSync(name, { throwIfNoEntry: false })
    if (!stat?.isFile() || stat.size > maxBytes) continue
    const bytes = fs.readFileSync(name)
    if (bytes.includes(0)) continue
    sources.push({ path: file, sha256: hash(bytes) })
  }
  return sources
}

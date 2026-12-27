#!/usr/bin/env node
import { skills } from '../src/skills.mjs'
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { project, scan } from '../src/scan.mjs'
import { serialize, writeIndex } from '../src/index.mjs'
import { validate } from '../src/validate.mjs'
import { search } from '../src/search.mjs'
import { changes } from '../src/changes.mjs'
import { catalog } from '../src/catalog.mjs'
import { shared } from '../src/shared.mjs'
import { init } from '../scripts/init.mjs'

const help = `contextrake <command> [--root DIR] [--json]
  init [--skill NAME] [--dry-run] [--agents] [--workflow]   Install without overwriting
  --version                                 Print CLI version
  skills add FILE|DIR|example:NAME [--dry-run]
  skills list | skills validate             Inspect custom skill definitions
  skills show NAME@VERSION                  Read instructions and rules
  scan                                      List tracked sources and SHA-256
  index                                     Rebuild the Markdown index
  validate                                  Check index and evidence
  changes                                   Show stale and uncovered paths
  search QUERY [--limit N]                  Find matching sections
  catalog DIR...                            Combine local indexes
  combine MANIFEST                          Build a shared JSON snapshot
  find SNAPSHOT QUERY [--limit N]            Search shared metadata
  trace SNAPSHOT SERVICE/ID --env NAME       Follow declared upstream links
  export SNAPSHOT                           Render plain text for review
All commands except export and --version emit JSON. Paths are relative to --root (default cwd).`

function main() {
  const flag = { type: 'boolean' }
  const { values, positionals: [command, ...args] } = parseArgs({
    allowPositionals: true,
    options: { skill: { type: 'string' }, env: { type: 'string' }, root: { type: 'string', default: '.' }, limit: { type: 'string' },
      version: { ...flag, short: 'v' }, help: { ...flag, short: 'h' }, json: flag, 'dry-run': flag, agents: flag, workflow: flag }
  })
  if (values.version) return console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version)
  if (values.help || !command) return console.log(help)
  const allowed = { env: ['trace'], limit: ['search', 'find'], skill: ['init'],
    agents: ['init'], workflow: ['init'], 'dry-run': ['init', 'skills'] }
  for (const [key, commands] of Object.entries(allowed))
    if (values[key] !== undefined && !commands.includes(command))
      throw Error('--' + key + ' requires ' + commands.join(' or '))
  if (command === 'export' && values.json) throw Error('export produces text. Remove --json')
  values.limit ??= '5'
  if (command === 'skills') return process.stdout.write(serialize(skills(project(values.root), args, !!values['dry-run'])))
  if (['combine', 'find', 'trace', 'export'].includes(command)) {
    if (!args.length) throw Error('Specify a file. See --help')
    const result = shared(command, resolve(values.root, args.shift()), args, values)
    return process.stdout.write(command === 'export' ? result : serialize(result))
  }
  if (command === 'catalog') {
    const result = catalog(args.map(dir => resolve(values.root, dir)))
    if (result.skipped.length) process.exitCode = 1
    return process.stdout.write(serialize(result))
  }
  const actions = { init, scan, index: writeIndex, validate: p => validate(p), changes: p => changes(p),
    search: p => search(p, args.join(' '), Number(values.limit)) }
  if (!Object.hasOwn(actions, command)) throw Error('Unknown command. See --help')
  if (args.length && command !== 'search') throw Error('Unexpected argument. See --help')
  const result = actions[command](project(values.root), values)
  if (result.valid === false) process.exitCode = 1
  process.stdout.write(serialize(result))
}

try {
  main()
} catch (error) {
  console.error(JSON.stringify({ error: error.message }))
  process.exitCode = 1
}

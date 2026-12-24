#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { project, scan } from '../src/scan.mjs'
import { serialize, writeIndex } from '../src/index.mjs'
import { validate } from '../src/validate.mjs'
import { search } from '../src/search.mjs'
import { changes } from '../src/changes.mjs'
import { catalog } from '../src/catalog.mjs'
import { init } from '../scripts/init.mjs'

const help = `contextrake <command> [--root DIR] [--json]
  init [--dry-run] [--agents] [--workflow]   Install without overwriting
  scan                                      List tracked sources and SHA-256
  index                                     Rebuild the Markdown index
  validate                                  Check index and evidence
  changes                                   Show stale and uncovered paths
  search QUERY [--limit N]                  Find matching sections
  catalog DIR...                            Combine local indexes
All commands emit JSON. Paths are relative to --root (default cwd).`

function main() {
  const flag = { type: 'boolean' }
  const { values, positionals: [command, ...args] } = parseArgs({
    allowPositionals: true,
    options: { root: { type: 'string', default: '.' }, limit: { type: 'string', default: '5' },
      help: { ...flag, short: 'h' }, json: flag, 'dry-run': flag, agents: flag, workflow: flag }
  })
  if (values.help || !command) return console.log(help)
  if (values['dry-run'] && command !== 'init') throw Error('--dry-run is only available for init')
  if (command === 'catalog') {
    const result = catalog(args.map(dir => resolve(values.root, dir)))
    if (result.skipped.length) process.exitCode = 1
    return process.stdout.write(serialize(result))
  }
  const actions = { init, scan, index: writeIndex, validate, changes: p => changes(p),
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

import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { local } from '../src/scan.mjs'

export function init(p, options) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const skills = '.github/skills/contextrake-'
  const files = new Map()
  for (const name of ['generate', 'search', 'refresh', 'impact']) {
    const file = skills + name + '/SKILL.md'
    files.set(file, file)
  }
  files.set(skills + 'generate/templates/context.md', 'templates/context.md')
  if (options.agents) {
    for (const role of ['reader', 'author']) {
      const file = '.github/agents/contextrake-' + role + '.agent.md'
      files.set(file, file)
    }
  }
  if (options.workflow) files.set('.github/workflows/context-check.yml', 'templates/context-check.yml')
  const planned = [], preserved = []
  for (const [target, source] of files) {
    const dest = local(p.root, target)
    if (fs.existsSync(dest)) preserved.push(target)
    else planned.push({ target, dest, bytes: fs.readFileSync(path.join(root, source)) })
  }
  if (!options['dry-run']) {
    for (const { dest, bytes } of planned) {
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, bytes, { flag: 'wx' })
    }
  }
  return { dryRun: !!options['dry-run'], files: planned.map(f => f.target), preserved }
}

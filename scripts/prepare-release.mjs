import fs from 'node:fs'

// Only stable releases are published to latest. Fail closed on a stale checkout.
function prepareRelease(bump, latest, date = new Date().toISOString().slice(0, 10)) {
  const index = ['major', 'minor', 'patch'].indexOf(bump)
  if (index < 0) throw Error('Choose patch, minor or major')
  const manifest = fs.readFileSync('package.json', 'utf8')
  const { name, version } = JSON.parse(manifest)
  if (name !== 'contextrake' || typeof version !== 'string' || !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version))
    throw Error('Expected a stable contextrake version')
  if (version !== latest) throw Error('Reconcile package.json with npm latest before releasing')
  const parts = version.split('.').map(BigInt)
  parts[index] += 1n
  parts.fill(0n, index + 1)
  const next = parts.join('.')
  const updated = manifest.replace(/("version"\s*:\s*")[^"]+"/, '$1' + next + '"')
  if (JSON.parse(updated).version !== next) throw Error('Could not update package.json')

  const readme = fs.readFileSync('README.md', 'utf8')
    .replaceAll('contextrake@' + version, 'contextrake@' + next)
    .replaceAll('contextrake-' + version + '.tgz', 'contextrake-' + next + '.tgz')
  const log = fs.readFileSync('CHANGELOG.md', 'utf8')
  const heading = '## ' + next + ' (' + date + ')'
  const notes = /^## Unreleased$/m.test(log)
    ? log.replace(/^## Unreleased$/m, heading)
    : log.replace(/^# Changelog$/m, '# Changelog\n\n' + heading +
      '\n\n- [Changes since ' + version + '](https://github.com/LuisDeCasas/ContextRake/compare/v' + version + '...v' + next + ')')
  if (notes === log) throw Error('Expected a Changelog heading')

  fs.writeFileSync('package.json', updated)
  fs.writeFileSync('README.md', readme)
  fs.writeFileSync('CHANGELOG.md', notes)
  return next
}

console.log(prepareRelease(process.argv[2], process.argv[3]))

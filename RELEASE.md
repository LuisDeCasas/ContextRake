# Releasing ContextRake

## Publish from GitHub Actions

After the first npm release and setup below, open **Actions → Publish to npm → Run workflow**. Select `main` and choose the version increment. Each run publishes to the public npm registry under `latest`. Merging a pull request alone does not publish.

| Increment | Example from 0.1.0 |
| --- | --- |
| Patch (default) | 0.1.1 |
| Minor | 0.2.0 |
| Major | 1.0.0 |

Review the changes and confirm [CI](.github/workflows/test.yml) passed before dispatching. Add release notes under `## Unreleased` in [CHANGELOG.md](CHANGELOG.md) if desired. Otherwise the workflow links to the GitHub comparison between tags.

The [workflow](.github/workflows/publish.yml) checks that the version on main matches npm's latest version, updates the manifest, README and changelog, and runs the full tests and installed CLI checks. It publishes first, then pushes the release commit and matching `vX.Y.Z` tag together. Avoid merging other changes during the run.

### One-time setup

1. Publish and tag the initial version manually using the steps below. The automated workflow expects an existing npm package.
2. Create a GitHub environment named `npm`. Restrict deployments to `main` and configure release approvals as needed. The repository must allow the Actions token to push the release commit and tag. Check branch and tag rules first.
3. Under **npmjs.com → contextrake → Settings → Trusted publishing**, add GitHub Actions with owner `LuisDeCasas`, repository `ContextRake`, workflow filename `publish.yml` and environment `npm`. Allow direct publishing. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) uses short-lived credentials without a stored npm token. Configure it within two days of the first automated release.

### Recover from a failed run

Check the registry before retrying. If npm accepted the version but the Git push failed, download the run's `release-patch` artifact. Apply `release.patch` with `git am` on a clean branch based on the dispatch commit. Review and merge the changes, then tag the matching release commit. Verify the published version before starting another release. Never republish the same version.

## First release or manual fallback

For a manual release, use a clean checkout of the approved commit on `main`. Run the commands from the repository root in one POSIX shell with Node.js 22+, npm and Git 2.31+. Stop if a check fails.

### 1. Review the release

- Confirm [CI](.github/workflows/test.yml) passed on Linux and Windows with Node 22 and 24.
- Check that [package.json](package.json), the [README](README.md) install commands and the dated [changelog](CHANGELOG.md) agree on the version.
- Check the public documentation, issue tracker and [private reporting form](https://github.com/LuisDeCasas/ContextRake/security/advisories/new).

```sh
commit=$(git rev-parse HEAD)
version=$(node -p "require('./package.json').version")
registry=https://registry.npmjs.org/
echo "Releasing contextrake@$version from $commit"
git status --short
```

Git status must be empty. If the commit changes, restart the review.

### 2. Test and inspect the package

```sh
RAKE_SCALE=1 npm publish --dry-run --offline --foreground-scripts
stage=$(mktemp -d)
npm pack --json --pack-destination "$stage" > "$stage/pack.json"
tar -tvzf "$stage/contextrake-$version.tgz"
node -p "require(process.argv[1])[0].integrity" "$stage/pack.json"
```

The rehearsal runs the full test suite and installs the packed CLI through `prepublishOnly`. Confirm the output includes `Verified contextrake-` and a dry-run notice for public access with the `latest` tag.

Review the archive against the package file list. Check that the CLI is executable and that examples, templates and assistant files contain no credentials or private material. Save the integrity value with the commit ID.

### 3. Publish after owner approval

Sign in with the intended npm account using two-factor authentication. Check ownership and version availability immediately before publishing.

```sh
npm whoami --registry="$registry"
npm view contextrake versions maintainers --json --registry="$registry"
```

A 404 is expected only for the first publication. Stop on an unexpected owner, an existing version, or an authentication or network error.

**The next command publishes publicly.** Confirm approval, a clean working tree and the same reviewed commit before running it.

```sh
npm publish --access public --tag latest --registry="$registry"
```

### 4. Verify and tag

```sh
npm view "contextrake@$version" version dist-tags bin dist.integrity --json --registry="$registry"
demo=$(mktemp -d)
git -C "$demo" init -q
npm install --prefix "$demo" --ignore-scripts --registry="$registry" "contextrake@$version"
cli="$demo/node_modules/.bin/contextrake"
"$cli" --version
"$cli" init --root "$demo" --dry-run
cp -R "$demo/node_modules/contextrake/examples/payment/." "$demo/"
git -C "$demo" add validator.js docs
"$cli" index --root "$demo"
"$cli" validate --root "$demo"
"$cli" search "insufficient funds" --root "$demo"
```

Confirm the CLI version and `latest` match the release, the registry integrity matches the saved value, validation passes and search cites **Overdraft exception**.

Tag the reviewed commit as `v$version`, push the tag and publish the release notes. If a correction is needed, issue a new patch version.

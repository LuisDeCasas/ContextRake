# Releasing ContextRake

Use a clean checkout of the approved commit on `main`. Run the commands from the repository root in one POSIX shell with Node.js 22+, npm and Git 2.31+. Stop if a check fails.

## 1. Review the release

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

## 2. Test and inspect the package

```sh
RAKE_SCALE=1 npm publish --dry-run --offline --foreground-scripts
stage=$(mktemp -d)
npm pack --json --pack-destination "$stage" > "$stage/pack.json"
tar -tvzf "$stage/contextrake-$version.tgz"
node -p "require(process.argv[1])[0].integrity" "$stage/pack.json"
```

The rehearsal runs the full test suite and installs the packed CLI through `prepublishOnly`. Confirm the output includes `Verified contextrake-` and a dry-run notice for public access with the `latest` tag.

Review the archive against the package file list. Check that the CLI is executable and that examples, templates and assistant files contain no credentials or private material. Save the integrity value with the commit ID.

## 3. Publish after owner approval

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

## 4. Verify and tag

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

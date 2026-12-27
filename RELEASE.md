# Publishing ContextRake 0.1.0

Use this page for the final release from a clean checkout. The commands below assume a POSIX shell, Node 22+ and [Git 2.31+](https://raw.githubusercontent.com/git/git/master/Documentation/RelNotes/2.31.0.adoc).

## Verify the candidate

- [ ] Resolve the release blockers, approve the public contents and commit the final README, dated changelog and package metadata. Confirm the reviewed commit is on updated `main` and its Node 22 and 24 CI jobs passed.
- [ ] Record the commit and tool versions. Confirm `git status --short` is empty and the package is `contextrake@0.1.0` with public access on `https://registry.npmjs.org/`.

```sh
git rev-parse HEAD
git status --short
node --version
npm --version
git --version
npm pkg get name version publishConfig bin
```

- [ ] Run each check below. Stop on failure. The offline publish rehearsal must run the lifecycle scripts and print the installed CLI verification and a dry-run notice.

```sh
RAKE_SCALE=1 npm test
npm run test:package
npm pack --dry-run
stage=$(mktemp -d)
npm pack --json --pack-destination "$stage" > "$stage/pack.json"
cat "$stage/pack.json"
tar -tzf "$stage/contextrake-0.1.0.tgz"
npm publish --dry-run --offline --foreground-scripts
```

- [ ] Review the contents of every packed file, including examples, templates and hidden directories. Check for credentials, private context, internal paths and private skill definitions. Confirm the CLI is executable and the preview shows the intended registry, version, public access and `latest`. Save the `integrity` value from `pack.json`.

## Distribution decisions

- Confirm public documentation, support and private vulnerability reporting channels before release. Verify that the [Report a vulnerability](https://github.com/LuisDeCasas/ContextRake/security/advisories/new) form is available for sensitive reports. Do not include private repositories or credentials in public issues.
- For a later release, evaluate [trusted publishing](https://docs.npmjs.com/trusted-publishers/) with a reviewed GitHub Actions workflow and protected release environment. Keep the first release manual until the publisher and workflow are configured and tested.

## Confirm identity and publish

- [ ] For a manual release, sign in to the intended [npm publisher account with two-factor authentication](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/). Confirm the username and recheck the name immediately before publishing.

```sh
npm whoami --registry=https://registry.npmjs.org/
npm view contextrake versions maintainers --json --registry=https://registry.npmjs.org/
```

- [ ] Expect a registry 404 for a new name. A lookup cannot reserve it. Stop for an unexpected owner, an existing version, authentication problems or a network error. Reconfirm the commit and clean working tree. Repeat verification after any edits.
- [ ] **Only after approval**, run `npm publish --access public --tag latest --registry=https://registry.npmjs.org/` from that checkout. Leave lifecycle scripts enabled.

## Verify the public release

- [ ] Confirm the version, `latest` tag, executable and tarball integrity. Match `dist.integrity` to the recorded value and inspect the npm package page and documentation links.

```sh
npm view contextrake@0.1.0 version dist-tags bin dist.integrity --json --registry=https://registry.npmjs.org/
```

- [ ] Install the registry version in a new temporary Git repository. Check `--version` prints `0.1.0`, preview initialization and complete the published README example through validation and search.

```sh
demo=$(mktemp -d)
git -C "$demo" init -q
npm install --prefix "$demo" --save-dev --ignore-scripts --registry=https://registry.npmjs.org/ contextrake@0.1.0
"$demo/node_modules/.bin/contextrake" --version
"$demo/node_modules/.bin/contextrake" init --root "$demo" --dry-run
```

- [ ] Tag the verified commit `v0.1.0`, push that tag and publish release notes. If a defect appears, assess the impact, deprecate a broken version when appropriate and issue a patch. [npm never reuses a published name and version](https://docs.npmjs.com/cli/v11/commands/npm-publish/).

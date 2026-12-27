# Publishing ContextRake

Release from a clean checkout of the reviewed public commit. Use Node 22+ and Git. Check the repository URL, package version and changelog. Confirm the public npm name and your publisher account immediately before publishing. A registry lookup cannot reserve the name.

```sh
git status --short
npm whoami --registry=https://registry.npmjs.org
npm view contextrake versions --registry=https://registry.npmjs.org
RAKE_SCALE=1 npm test
npm run test:package
npm pack --dry-run
npm publish --dry-run --ignore-scripts
```

For the first release a missing package is expected. Stop if another publisher owns the name. Review every packed file for private context, custom definitions, paths and credentials, including example data. The package uses an explicit file list. The offline installation check exercises the packed CLI. CI runs on Node 22 and 24.

After approval, date the changelog, update the README installation instructions, commit and rerun checks. Publish the reviewed version with `npm publish --access public` from the clean checkout. Verify the version with npm view, test an installation in a disposable repository and tag the released commit. Use a new version for subsequent fixes.

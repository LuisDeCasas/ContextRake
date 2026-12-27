# ContextRake

ContextRake is a local CLI for documenting business rules and tracing them back to code. Write a Markdown topic, cite the files and symbols that explain it, and commit the topic with its search index. When the code changes, ContextRake tells you which topics to review.

[Payment example](#try-the-example-without-a-model) · [Commands](#commands) · [Custom skills](SKILLS.md) · [Multi-repository guide](MULTI-REPO.md) · [Changelog](CHANGELOG.md)

## Install

You need **Node.js 22+**, **Git 2.31+** and npm. ContextRake has no runtime package dependencies. You can write and search topics without an AI assistant.

```sh
npm install -g contextrake@0.1.1
contextrake --version
```

To preview setup without a global install, run `npx --yes contextrake@0.1.1 init --dry-run` at the root of a Git repository.

## Try the example without a model

**Can a payment exceed the available balance?** The package includes a validator and a [topic that explains its rules](examples/payment/docs/context/business/payment-validation.md). After the global install, run this in a POSIX shell to search them in a temporary repository.

```sh
demo=$(mktemp -d)
git -C "$demo" init -q
cp -R "$(npm root -g)/contextrake/examples/payment/." "$demo/"
git -C "$demo" add validator.js docs
contextrake index --root "$demo"
contextrake validate --root "$demo"
contextrake search "insufficient funds" --root "$demo"
```

Validation should return `"valid": true`. Search cites **Overdraft exception**. The [validator](examples/payment/validator.js) allows a payment above the balance when `overdraftEnabled` is true. The amount must still be positive.

Try the [custom skill walkthrough](SKILLS.md#try-a-skill) now, or change the source in the same shell.

```sh
printf '\n// implementation changed\n' >> "$demo/validator.js"
contextrake changes --root "$demo"
```

The result lists `payment-validation` as affected because the bytes of `validator.js` changed. Even a comment triggers a review. Rebuilding the index preserves the original evidence hash until you update the topic.

## Document your repository

Start at the root of your application's Git checkout. Stage any new source files you want to cite.

```sh
contextrake init --dry-run
contextrake init
contextrake scan
```

Choose one feature and document it by hand or with an assistant.

- **By hand**, copy `.github/skills/contextrake-generate/templates/context.md` to a new Markdown file under `docs/context/`. Give it a unique ID. Copy the source paths and SHA-256 values from `scan`, then describe the behavior, exceptions and relevant symbols.
- **With Copilot**, open the checkout in agent mode and ask it to use `contextrake-generate` to document the feature from its implementation and tests. Review the claims and citations before committing.

Build the index, check the evidence and search for a term from your topic.

```sh
contextrake index
contextrake validate
contextrake search "payment" --limit 3
```

Commit the reviewed topics and `docs/context/index.json` together. After a source change, run `contextrake changes`, inspect the affected code and update the relevant topics before running `index` and `validate` again.

### Assistant skills

The default `init` installs four skills and preserves existing files. Add `--agents` to install the author and reader profiles.

| Skill | Use it to |
| --- | --- |
| `contextrake-generate` | Write a topic from code and tests. |
| `contextrake-search` | Answer a question with citations to the relevant sections. |
| `contextrake-refresh` | Review affected topics after a code change. |
| `contextrake-impact` | Trace event producers and consumers across selected checkouts. |

For a selective install, use `contextrake init --skill search` or another short skill name. Refresh relies on generate, the author profile uses generate and refresh, and the reader uses search. Install each needed skill separately or run `contextrake init --agents` for the complete set.

### Check pull requests

For an npm project with GitHub Actions, install the CLI in the project and generate the optional validation workflow.

```sh
npm install --save-dev --save-exact contextrake@0.1.1
npx contextrake init --workflow
```

Review and commit `package.json`, `package-lock.json` and `.github/workflows/context-check.yml`. The workflow runs `npm ci` and validates the committed topics with the project CLI.

## Commands

Use `--root DIR` to run against another checkout. Commands return JSON except for help, version and plain-text export. A failed validation or partial catalog exits with status 1. Read structured results on stdout and command errors on stderr.

| Command | Behavior |
| --- | --- |
| `init [--skill NAME] [--dry-run] [--agents] [--workflow]` | Preview or install skills, profiles and the PR check. The `different` list identifies customized copies. |
| `skills add FILE_OR_DIR [--dry-run]` | Register a local definition or a bundled example such as `example:payment-rule`. |
| `skills list` / `skills show NAME@VERSION` | Find installed versions and read their rules. |
| `skills validate` | Check all installed custom definitions. |
| `scan` | Hash working copies of tracked files, including staged additions. |
| `index` | Build the index and reject duplicate IDs or broken topic references. |
| `validate` | Check the index against Markdown and compare evidence hashes with current source files. |
| `changes` | Warn about topic drift and list affected topics and uncovered files. A rename can appear as a missing path and an uncovered path. |
| `search QUERY [--limit N]` | Find local passages. Exact symbols and IDs rank highest. The default limit is 5, with a range of 1–50. |
| `catalog DIR...` | Combine local indexes and group events by topic and environment. |
| `combine MANIFEST` | Build a shared snapshot from validated checkouts and external declarations. |
| `find SNAPSHOT QUERY [--limit N]` | Search metadata across services. |
| `trace SNAPSHOT SERVICE/ID --env NAME` | Follow declared upstream links in one environment. |
| `export SNAPSHOT` | Render a clean snapshot as plain text for review. |

See the [multi-repository guide](MULTI-REPO.md) for a working trace from a web application to an external data provider.

## Context format

Each topic starts with a fenced JSON block followed by Markdown headings and prose. Use the [template](templates/context.md) or the [payment topic](examples/payment/docs/context/business/payment-validation.md) as a starting point.

- Give each topic a unique lowercase `id`, a `title`, a `summary` and a `kind` of `overview`, `business`, `technical` or `contract`.
- Include at least one entry in `sources`. Each needs a repository-relative `path`, the exact `sha256` from `scan` and optionally a `symbol`.
- Add synonyms in `aliases` and local topic IDs in `related`. A `skill` such as `payment-rule@1.0.0` pins a [custom definition](SKILLS.md).
- Declare event bindings in `events`, for example `[{"topic":"payment-created","environment":"prod","role":"producer"}]`. The other role is `consumer`.

Validation checks file consistency. Review the implementation yourself to confirm that the documented rule is correct.

### Keep evidence consistent

Hashes cover exact bytes. To keep line endings consistent across machines, set an appropriate policy in `.gitattributes` for every cited path. For the payment example, use these rules.

```gitattributes
validator.js text eol=lf
docs/context/**/*.md text eol=lf
docs/context/index.json text eol=lf
```

### Upgrade an earlier version 1 index

Run `contextrake validate` first. If only the order of source fields changed, run `contextrake index` and review the diff.

If ContextRake refuses to overwrite an index, check the output path. Older indexes with extra fields such as `note` or unmarked empty indexes may need manual recovery. Back up the file privately, move it outside the checkout and review the Markdown for sensitive metadata. Rebuild with `contextrake index`, run `contextrake validate` and review the changes before committing. Rebuild shared snapshots from the reviewed commit.

## Configuration and privacy

The optional [configuration file](contextrake.config.json) sets the output directory, literal `include` and `exclude` path prefixes, and `maxBytes` (default 1 MiB per file). Use forward slashes and repository-relative paths. For catalogs, set a stable, unique `service` name using letters, digits, dots, underscores or hyphens. The default is the checkout folder name.

The scanner skips common generated directories, likely credential filenames, symlinks and files containing NUL bytes. These filters can miss sensitive content. Limit the scan scope, review generated text and share snapshots only with authorized readers. ContextRake runs locally. An editor assistant may send content to its configured model provider.

Run `validate` before relying on a search result. Check catalogs for skipped repositories, dirty checkouts and unresolved events before drawing conclusions about dependencies.

## Mission and goals

ContextRake helps teams preserve business rules, exceptions and architecture decisions alongside the code that implements them. Small, searchable topics give contributors and assistants a way to find relevant evidence, check claims and trace changes across services. Git, Markdown and a local index keep that knowledge reviewable without an external search service.

## Contributing and maintenance

From a toolkit checkout, run `npm test` and `npm run test:package`. To try the local build, run `npm pack` followed by `npm install -g ./contextrake-0.1.1.tgz` and follow the payment example.

After upgrading, use `contextrake init --dry-run` to identify customized skills and merge changes manually. To uninstall, remove the skills, profiles and workflow you added, then run `npm uninstall -g contextrake` for a global installation. Your Markdown remains usable on its own.

[Report a bug](https://github.com/LuisDeCasas/ContextRake/issues) · [Report a vulnerability privately](https://github.com/LuisDeCasas/ContextRake/security/advisories/new) · [Apache 2.0 license](LICENSE)

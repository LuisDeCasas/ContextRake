# ContextRake
ContextRake extracts business logic, technical specifications, and architectural knowledge from existing codebases into version-controlled, AI-readable Markdown files. No external infrastructure required.

## Quick start

Requirements are Git and Node.js 22 or later. The CLI has no runtime dependencies. Copilot skills generate prose from source evidence. The CLI handles scanning, indexing, validation and retrieval without calling a model or service.

From this checkout, create a local npm package and point the CLI at an application Git root.

```sh
npm test
npm pack
npm install -g ./contextrake-0.1.0.tgz
cd /path/to/application
contextrake init --dry-run
contextrake init
contextrake scan
```

Alternatively run `node /path/to/ContextRake/bin/contextrake.mjs` directly. Make the CLI available on PATH for Copilot, or tell Copilot the absolute path. Use your own build of this repository. No public registry install is needed.

Open the application in Copilot agent mode. Ask it to **use contextrake-generate to document one feature**, including the implementation and tests. Review its claims, source references and exceptions before committing. The skill writes Markdown and runs index and validate. You can also author documents by hand using the installed template.

```sh
contextrake index
contextrake validate
contextrake search "insufficient funds" --limit 3
contextrake changes
```

Commit the reviewed Markdown and index together. Ask Copilot to use **contextrake-search** for questions and **contextrake-refresh** after changes. Use **contextrake-impact** with a list of local repositories for event impact analysis.

## Try the example without a model

From this checkout, copy the sample into a temporary Git repository. Only the files in this example are staged.

```sh
demo=$(mktemp -d)
cp -R test/fixtures/payment/. "$demo/"
git -C "$demo" init -q
git -C "$demo" add .
node bin/contextrake.mjs index --root "$demo"
node bin/contextrake.mjs validate --root "$demo"
node bin/contextrake.mjs search "insufficient funds" --root "$demo"
printf '\n// implementation changed\n' >> "$demo/validator.js"
node bin/contextrake.mjs changes --root "$demo"
```

The search points to the overdraft exception in the payment rule. The last command flags the rule for review. Rebuilding the index cannot update the evidence hash in the Markdown.

## Commands

All commands accept `--root DIR` and emit JSON by default. A validation failure or partial catalog exits with status 1. Check stdout for structured results and stderr for command errors.

| Command | Behavior |
| --- | --- |
| `init [--dry-run] [--agents] [--workflow]` | Copy four skills and the Markdown template. Optional flags add author and reader profiles or a PR check. Existing files are always preserved. |
| `scan` | Hash the working copies of tracked files, including staged additions. Stage new sources first. |
| `index` | Parse Markdown under the output directory and replace index.json. Detect duplicate IDs and dangling references. |
| `validate` | Compare the index against Markdown and source hashes. This does not establish the truth of a business rule. |
| `changes` | Report modified or missing evidence and all uncovered eligible files. A rename appears as a missing path plus an uncovered path. |
| `search QUERY [--limit N]` | Rank exact symbols and IDs above title, alias, heading, summary and body matches. Accepts limits from 1 to 50, default 5. |
| `catalog DIR...` | Combine explicitly selected local repositories with commits. Save stdout to a private file outside the repositories if needed. |

For the optional workflow, install the packed toolkit as a dev dependency accessible to CI and commit the npm lockfile. For example, vendor the tarball at a stable relative path and use `npm install --save-dev ./vendor/contextrake-0.1.0.tgz`. Adapt the template for other package managers. Global installation alone is insufficient for this workflow.

## Context format

Each topic is a Markdown file starting with a fenced JSON block. See [the template](templates/context.md) and [a complete example](test/fixtures/payment/docs/context/business/payment-validation.md). Use one subject per file with ATX headings. The output directory is reserved for context documents.

- Required fields are a unique lowercase `id`, `title`, `summary`, `kind` (overview, business, technical or contract) and nonempty `sources`. Each source needs a repository-relative `path`, the exact `sha256` from scan and optionally a `symbol`.
- Optional `aliases` contain synonyms. Use local topic IDs in `related`. Use `events` for cross-service links, for example `[{"topic":"payment-created","environment":"prod","role":"producer"}]`. The other supported role is `consumer`.
- Review the implementation before updating hashes. Hashes reflect exact bytes, so use consistent checkout line endings across developers and CI.

## Configuration and boundaries

An optional [contextrake.config.json](contextrake.config.json) controls output, include and exclude path prefixes and maxBytes (default 1 MiB per file). Prefixes are literal repository-relative paths using forward slashes. Set `service` to a stable unique identifier for catalogs. It defaults to the checkout folder name. Use letters, digits, dots, underscores and hyphens.

The scanner skips common generated directories, likely credential filenames, symlinks and NUL-containing files. These heuristics cannot identify every sensitive file. Use explicit include paths, review generated text, and keep catalogs within the permissions of their source repositories. The CLI is local. Your editor's AI features still use their configured model provider.

Search reads each indexed document locally to score body matches. Run validate before relying on results. Catalogs group declared events by exact topic and environment, qualify IDs by service and report skipped repositories. Dirty worktrees may differ from the recorded HEAD. Missing bindings do not prove absence of a dependency.

## Maintenance

Run `npm test` and `npm pack --dry-run` before distributing a change. To upgrade installed skills, compare the existing copies against the new package and merge intentional customizations manually. To remove ContextRake, remove only the installed skills, optional agents and workflow you added, then uninstall the CLI with `npm uninstall -g contextrake` for a global install. Keep the Markdown as ordinary documentation if desired.

Licensed under [Apache 2.0](LICENSE).

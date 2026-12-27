# ContextRake

Trace a UI field back to its source, find business rules and see which documentation needs review after a code change. ContextRake stores evidence in Git as Markdown and JSON. The CLI runs locally with Git and Node.js 22+ and has no runtime dependencies. Author topics by hand or with an assistant.

- [Custom skills](SKILLS.md) let you pin rules for a specific stack or workflow without migrating older topics.
- [Multi-repository guide](MULTI-REPO.md) covers a shared catalog, field-level traces, infrastructure records and AI retrieval.
- [Release notes](CHANGELOG.md) describe the first public release candidate.

## Mission

Turn source code into a living, version-controlled knowledge base that people and AI assistants can understand, verify and reuse.

## Goals

1. **Extract business knowledge from code.** Capture business rules, exceptions, technical specifications and architectural decisions alongside the code that implements them.
2. **Make codebases easier for AI assistants to understand.** Organize knowledge into searchable Markdown topics with summaries, aliases and links to related topics.
3. **Reduce AI hallucinations.** Ground answers in reviewed documentation and give readers source references to check each claim.
4. **Reduce token usage.** Retrieve the topics relevant to a question so assistants can avoid repeatedly reading the entire codebase.
5. **Keep documentation current.** Flag topics for review when their source files change or disappear.
6. **Trace dependencies across repositories.** Follow data flows and service relationships to assess how a change could affect other applications.
7. **Preserve institutional knowledge.** Give teams a shared record they can review, update and pass on to new contributors.
8. **Keep infrastructure requirements minimal.** Use Git, Markdown and a local index so teams can search their knowledge without a vector database or external service.

## Quick start

Before the first npm publication, run these commands from a checkout of this project.

```sh
npm test
npm run test:package
npm pack
npm install -g ./contextrake-0.1.0.tgz
```

Once 0.1.0 is published, use `npm install -g contextrake@0.1.0` or run individual commands with `npx contextrake@0.1.0 init`. From the root of your application's Git repository, run

```sh
contextrake --version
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

Commands accept `--root DIR`. Results are JSON except for help, version and plain-text export. A validation failure or partial catalog exits with status 1. Check stdout for structured results and stderr for command errors.

| Command | Behavior |
| --- | --- |
| `init [--skill NAME] [--dry-run] [--agents] [--workflow]` | Copy all skills or select generate, search, refresh or impact. Report differing installed copies in different. Optional flags add author and reader profiles or a PR check. Existing files are always preserved. |
| `skills add FILE_OR_DIR [--dry-run]` | Register a local JSON skill or try `example:api-field` or `example:payment-rule`. |
| `skills list` / `skills show NAME@VERSION` | Discover custom versions and read their rules. |
| `skills validate` | Check every installed custom definition. |
| `scan` | Hash the working copies of tracked files, including staged additions. Stage new sources first. |
| `index` | Parse Markdown under the output directory and replace index.json. Detect duplicate IDs and dangling references. |
| `validate` | Compare the index against Markdown and source hashes. This does not establish the truth of a business rule. |
| `changes` | Report modified or missing evidence and all uncovered eligible files. A rename appears as a missing path plus an uncovered path. |
| `search QUERY [--limit N]` | Rank exact symbols and IDs above title, alias, heading, summary and body matches. Accepts limits from 1 to 50, default 5. |
| `combine MANIFEST` | Build a shared snapshot from validated repositories and external declarations. |
| `find SNAPSHOT QUERY [--limit N]` | Search shared metadata across services. |
| `trace SNAPSHOT SERVICE/ID --env NAME` | Follow explicit upstream links in one environment. |
| `export SNAPSHOT` | Render a clean snapshot as plain text for review. |
| `catalog DIR...` | Combine explicitly selected local repositories with commits. Save stdout to a private file outside the repositories if needed. |

For the optional workflow, install the packed toolkit as a dev dependency accessible to CI and commit the npm lockfile. For example, vendor the tarball at a stable relative path and use `npm install --save-dev ./vendor/contextrake-0.1.0.tgz`. Adapt the template for other package managers. Global installation alone is insufficient for this workflow.

## Context format

Each topic is a Markdown file starting with a fenced JSON block. See [the template](templates/context.md) and [a complete example](test/fixtures/payment/docs/context/business/payment-validation.md). Use one subject per file with ATX headings. The output directory is reserved for context documents.

- Required fields are a unique lowercase `id`, `title`, `summary`, `kind` (overview, business, technical or contract) and nonempty `sources`. Each source needs a repository-relative `path`, the exact `sha256` from scan and optionally a `symbol`.
- Optional `skill` pins a [custom definition](SKILLS.md) such as `payment-rule@1.0.0`.
- Optional `aliases` contain synonyms. Use local topic IDs in `related`. Use `events` for cross-service links, for example `[{"topic":"payment-created","environment":"prod","role":"producer"}]`. The other supported role is `consumer`.
- Review the implementation before updating hashes. Hashes reflect exact bytes, so use consistent checkout line endings across developers and CI.

## Configuration and boundaries

An optional [contextrake.config.json](contextrake.config.json) controls output, include and exclude path prefixes and maxBytes (default 1 MiB per file). Prefixes are literal repository-relative paths using forward slashes. Set `service` to a stable unique identifier for catalogs. It defaults to the checkout folder name. Use letters, digits, dots, underscores and hyphens.

The scanner skips common generated directories, likely credential filenames, symlinks and NUL-containing files. These heuristics cannot identify every sensitive file. Use explicit include paths, review generated text, and keep catalogs within the permissions of their source repositories. The CLI is local. Your editor's AI features still use their configured model provider.

Search reads each indexed document locally to score body matches. Run validate before relying on results. Catalogs group declared events by exact topic and environment, qualify IDs by service and report skipped repositories. Dirty worktrees may differ from the recorded HEAD. Missing bindings do not prove absence of a dependency.

## Maintenance

Run `npm test` and `npm run test:package` before distributing a change. To upgrade installed skills, compare the existing copies against the new package and merge intentional customizations manually. To remove ContextRake, remove only the installed skills, optional agents and workflow you added, then uninstall the CLI with `npm uninstall -g contextrake` for a global install. Keep the Markdown as ordinary documentation if desired.

Licensed under [Apache 2.0](LICENSE).

# ContextRake

Trace a UI field back to its source, find business rules and see which documentation needs review after a code change. ContextRake stores evidence in Git as Markdown and JSON. The CLI runs locally with Git 2.31+ and Node.js 22+ and has no runtime dependencies. Author topics by hand or with an assistant.

## Install

After 0.1.0 is published, install the pinned CLI globally with npm.

```sh
npm install -g contextrake@0.1.0
contextrake --version
```

For a single command in a Git checkout, use `npx --yes contextrake@0.1.0 init --dry-run`.

## Try the example without a model

With the global install above, use a POSIX shell to create a disposable Git repository. The example includes the validator and a complete topic.

```sh
demo=$(mktemp -d)
git -C "$demo" init -q
cp -R "$(npm root -g)/contextrake/examples/payment/." "$demo/"
git -C "$demo" add validator.js docs
contextrake index --root "$demo"
contextrake validate --root "$demo"
contextrake search "insufficient funds" --root "$demo"
```

The search cites **Overdraft exception**. A positive payment can exceed the balance when `overdraftEnabled` is true. Try the [custom skill](SKILLS.md#try-a-skill) now or simulate a source edit.

```sh
printf '\n// implementation changed\n' >> "$demo/validator.js"
contextrake changes --root "$demo"
```

The payment rule now needs review. Rebuilding the index alone leaves its evidence hash unchanged.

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

## Document your repository

Run these commands at the root of your application's Git checkout with the global CLI on PATH.

```sh
contextrake --version
contextrake init --dry-run
contextrake init
contextrake scan
```

Open the application in Copilot agent mode. Ask it to **use contextrake-generate to document one feature**, including the implementation and tests. Review its claims, source references and exceptions before committing. The skill writes Markdown and runs index and validate. You can also author documents by hand using the installed template.

```sh
contextrake index
contextrake validate
contextrake search "insufficient funds" --limit 3
contextrake changes
```

Commit the reviewed Markdown and index together. Ask Copilot to use **contextrake-search** for questions and **contextrake-refresh** after changes. Use **contextrake-impact** with a list of local repositories for event impact analysis.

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
| `changes` | Warn about changed topics and report modified or missing evidence and all uncovered eligible files. A rename appears as a missing path plus an uncovered path. |
| `search QUERY [--limit N]` | Rank exact symbols and IDs above title, alias, heading, summary and body matches. Accepts limits from 1 to 50, default 5. |
| `combine MANIFEST` | Build a shared snapshot from validated repositories and external declarations. |
| `find SNAPSHOT QUERY [--limit N]` | Search shared metadata across services. |
| `trace SNAPSHOT SERVICE/ID --env NAME` | Follow explicit upstream links in one environment. |
| `export SNAPSHOT` | Render a clean snapshot as plain text for review. |
| `catalog DIR...` | Combine explicitly selected local repositories with commits. Save stdout to a private file outside the repositories if needed. |

For the optional workflow, install the packed toolkit as a dev dependency accessible to CI and commit the npm lockfile. For example, vendor the tarball at a stable relative path and use `npm install --save-dev ./vendor/contextrake-0.1.0.tgz`. Adapt the template for other package managers. Global installation alone is insufficient for this workflow.

## Context format

Each topic is a Markdown file starting with a fenced JSON block. See [the template](templates/context.md) and [a complete example](examples/payment/docs/context/business/payment-validation.md). Use one subject per file with ATX headings. The output directory is reserved for context documents.

- Required fields are a unique lowercase `id`, `title`, `summary`, `kind` (overview, business, technical or contract) and nonempty `sources`. Each source needs a repository-relative `path`, the exact `sha256` from scan and optionally a `symbol`.
- Optional `skill` pins a [custom definition](SKILLS.md) such as `payment-rule@1.0.0`.
- Optional `aliases` contain synonyms. Use local topic IDs in `related`. Use `events` for cross-service links, for example `[{"topic":"payment-created","environment":"prod","role":"producer"}]`. The other supported role is `consumer`.
- Review the implementation before updating hashes. Hashes reflect exact bytes, so use consistent checkout line endings across developers and CI.

For example, add these lines to the application's `.gitattributes` before staging the demo. Apply the same policy to other evidence paths. Review any normalization changes before updating hashes.

```gitattributes
validator.js text eol=lf
docs/context/**/*.md text eol=lf
docs/context/index.json text eol=lf
```

If the CLI refuses an existing index, check the output path first. Back up the file and move it outside the output folder before rebuilding. This also applies to unmarked empty indexes from older builds.

### Upgrade an earlier version 1 index

Run `contextrake validate` first. An unchanged payment example from commit `94186cb` keeps the same index bytes. Two older formats need attention.

- If the only difference is field order, such as a source with `symbol` before `path`, run `contextrake index` and review the diff. The writer now emits source fields in a fixed order.
- If the index contains extra fields such as a source or event `note`, the CLI refuses to overwrite it. Verify the output folder, back up the index privately and move it outside the checkout. Review the original Markdown for sensitive metadata before sharing. Run `contextrake index` to rebuild with only the documented fields. Keep any needed notes in an appropriate private location.

Run `contextrake validate` again and review the changes before committing. Rebuild shared snapshots from the reviewed commit.

## Configuration and boundaries

An optional [contextrake.config.json](contextrake.config.json) controls output, include and exclude path prefixes and maxBytes (default 1 MiB per file). Prefixes are literal repository-relative paths using forward slashes. Set `service` to a stable unique identifier for catalogs. It defaults to the checkout folder name. Use letters, digits, dots, underscores and hyphens.

The scanner skips common generated directories, likely credential filenames, symlinks and NUL-containing files. These heuristics cannot identify every sensitive file. Use explicit include paths, review generated text, and keep catalogs within the permissions of their source repositories. The CLI is local. Your editor's AI features still use their configured model provider.

Search reads each indexed document locally to score body matches. Run validate before relying on results. Catalogs group declared events by exact topic and environment, qualify IDs by service and report skipped repositories. Dirty worktrees may differ from the recorded HEAD. Missing bindings do not prove absence of a dependency.

## Contributor setup

From the toolkit checkout, run `npm test`, `npm run test:package` and `npm pack`. To try the candidate before publication, install it with `npm install -g ./contextrake-0.1.0.tgz` and follow the demo above.

## Maintenance

Run `npm test` and `npm run test:package` before distributing a change. To upgrade installed skills, compare the existing copies against the new package and merge intentional customizations manually. To remove ContextRake, remove only the installed skills, optional agents and workflow you added, then uninstall the CLI with `npm uninstall -g contextrake` for a global install. Keep the Markdown as ordinary documentation if desired.

For questions and bug reports, use [GitHub Issues](https://github.com/LuisDeCasas/ContextRake/issues). Keep private code and sensitive details out of public reports. [Report a vulnerability](https://github.com/LuisDeCasas/ContextRake/security/advisories/new) privately through GitHub Security Advisories.

Licensed under [Apache 2.0](LICENSE).

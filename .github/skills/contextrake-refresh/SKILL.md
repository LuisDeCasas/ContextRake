---
name: contextrake-refresh
description: Refresh outdated ContextRake topics after code changes, renames or deletions.
---

Run `contextrake validate` first. If the index is stale, review added, changed and deleted Markdown topics and report the drift. Even when validation fails, run `contextrake changes` from the repository root. Group affected records by document ID. Uncovered paths include all eligible unreferenced files, so use Git history to distinguish new files and renames. Review callers, contracts and related topics for indirect effects.

Follow contextrake-generate for the affected scope. Compare the implementation and tests with each documented rule before replacing its hash. Never bulk-stamp hashes. Preserve human annotations. For deleted sources, locate replacement evidence or flag obsolete topics for review. Update incoming references when retiring a topic. Run index, validate and changes again. Report remaining gaps.

Preserve each topic's exact skill pin. Read its instructions with `contextrake skills show NAME@VERSION` before editing. If missing, report the missing definition. Never silently substitute another version or add a pin during routine refresh.

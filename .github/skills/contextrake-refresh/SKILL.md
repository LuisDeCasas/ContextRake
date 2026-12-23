---
name: contextrake-refresh
description: Refresh outdated ContextRake topics after code changes, renames or deletions.
---

Run `contextrake changes` from the repository root. Group affected records by document ID. Uncovered paths include all eligible unreferenced files, so use Git history to distinguish new files and renames. Review callers, contracts and related topics for indirect effects.

Follow contextrake-generate for the affected scope. Compare the implementation and tests with each documented rule before replacing its hash. Never bulk-stamp hashes. Preserve human annotations. For deleted sources, locate replacement evidence or flag obsolete topics for review. Update incoming references when retiring a topic. Run index, validate and changes again. Report remaining gaps.

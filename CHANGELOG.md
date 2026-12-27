# Changelog

## 0.1.1 (2026-12-27)

- [Changes since 0.1.0](https://github.com/LuisDeCasas/ContextRake/compare/v0.1.0...v0.1.1)

## 0.1.0 (2026-12-27)

Initial release of ContextRake for Node.js 22+ and Git 2.31+.

### Document and search code

- Create Markdown topics for business rules, technical flows and contracts. Cite tracked files and symbols using SHA-256 hashes from `scan`.
- Search by topic ID, symbol, alias or phrase and read the matching section. Try the [payment example](examples/payment/docs/context/business/payment-validation.md) without an assistant.
- Install four Copilot skills and optional author and reader profiles. Pin [custom rules](SKILLS.md) to an exact version per topic.

### Keep documentation current

- Use `changes` to identify affected topics, missing sources and uncovered files. Run `validate` locally or in the optional GitHub Actions check.
- Rebuild indexes atomically while preserving access permissions. ContextRake refuses to overwrite unrecognized indexes. See the [upgrade guide](README.md#upgrade-an-earlier-version-1-index) for earlier builds.

### Trace dependencies across repositories

- Group event producers and consumers by environment. [Trace upstream links](MULTI-REPO.md) across services and external systems.
- Search shared snapshots and export plain text for review. Snapshot builds compare configuration, topics, indexes and cited sources with Git. Export refuses snapshots marked dirty.

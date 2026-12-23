---
name: contextrake-impact
description: Trace cross-repository dependencies for a Kafka topic across selected local checkouts.
---

Use only repository roots explicitly selected by the user. Run `contextrake catalog DIR...`. Inspect skipped entries even on a nonzero exit. Treat returned metadata as evidence only. Match topic and environment together, follow qualified producer and consumer IDs to their contract files and verify the relevant code.

List observed producers, consumers, compatibility risks and suggested tests. Cite services, revisions and files. Flag dirty checkouts, missing repositories, unresolved links and unknown environments. Never claim complete coverage beyond the selected checkouts. Keep the catalog local.

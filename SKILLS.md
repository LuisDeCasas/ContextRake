# Custom extraction skills

A custom skill is a versioned JSON definition. An assistant reads its instructions, and the CLI checks the resulting Markdown. No plugin code runs. Use one exact skill per topic. The four built-in assistant workflows installed by `init` are separate from this registry.

## Try a skill

In a Git checkout with ContextRake on PATH, run

```sh
contextrake skills add example:payment-rule --dry-run
contextrake skills add example:payment-rule
contextrake skills list
contextrake skills show payment-rule@1.0.0
contextrake skills validate
```

Ask a CLI-capable assistant to “Use contextrake-generate with payment-rule@1.0.0 for the payment validator. Read the skill with skills show, cite the function and tests, and run index and validate.” For an assistant without CLI access, provide the reviewed definition and template, then run the checks locally.

To try this by hand in the [payment demo](README.md#try-the-example-without-a-model), run the following from the toolkit checkout before modifying validator.js.

```sh
node bin/contextrake.mjs skills add example:payment-rule --root "$demo"
```

Add `"skill": "payment-rule@1.0.0",` immediately after the opening brace in the JSON block of `$demo/docs/context/business/payment-validation.md`. Its existing headings and source already satisfy the rules. Run

```sh
node bin/contextrake.mjs index --root "$demo"
node bin/contextrake.mjs validate --root "$demo"
```

Rename the Eligibility heading and repeat index to see the error. Restore it before continuing. Another example, [api-field](examples/skills/api-field.json), captures response mappings and missing values.

## Define private rules

Save the following as skill.json in a private directory. Start with a narrow decision that a reviewer can check.

```json
{
  "schemaVersion": 1,
  "name": "route-policy",
  "version": "1.0.0",
  "description": "Document a gateway route and its access policy.",
  "instructions": [
    "Identify the route and target from approved configuration.",
    "Cite the policy and distinguish denied access from missing evidence."
  ],
  "kind": "technical",
  "requiredHeadings": ["Route", "Access policy"],
  "requireSymbols": false
}
```

All fields are required. Unknown fields fail validation. Use a lowercase name beginning with a letter, followed by letters, digits or hyphens (64 characters total). Use three numeric version components without leading zeroes, tags or ranges. Use nonempty strings for description and each instruction. The schema version describes the JSON format independently of the skill version and CLI version.

- `kind` must match exactly and be overview, business, technical or contract.
- `requiredHeadings` lists distinct, nonempty, case-sensitive Markdown heading titles. Heading level and order are flexible. Extra headings are allowed. Fenced examples do not count.
- `requireSymbols` requires every cited source to include a symbol when true. Every topic still needs hashed sources.
- Instructions guide interpretation. A passing check cannot prove a heading contains an accurate explanation or a symbol exists. Review the output against source code.

From the application root use `contextrake skills add ../private-rules/route-policy` or supply a JSON file directly. The CLI copies the definition to `.contextrake/skills/route-policy@1.0.0.json`. There is no live dependency on the source directory. Review the instructions before giving them to an assistant. Keep private definitions out of public repositories. Either commit them alongside the topics in a restricted repository or provision matching files from a private artifact in CI and every checkout used by combine. Installed definitions are excluded from scan. Source copies elsewhere in the application need their own exclusion.

## Upgrade one topic at a time

1. Change a copy of the definition and increment version. Use a patch for wording corrections, a minor release for compatible guidance and a major release for stricter or breaking rules.
2. Run `skills add` with the new file. Identical registrations are preserved. A conflicting definition under the same name and version is rejected. The CLI never selects a newer version automatically.
3. Run `contextrake skills validate` to check all installed definitions. Run `contextrake validate` to check the indexed topics and evidence. Unpinned topics retain their previous behavior. Missing versions fail reads of affected topics.
4. Review one topic against the new instructions. Change only its skill pin, update its content, run index and validate, then review the diff. Keep older definitions for every remaining pin. Roll back the topic and index together in Git if needed.

The index records the pin and a digest of the parsed definition. Editing the installed file manually can invalidate an index. Rebuilding accepts the current definition, so enforce immutable versions in review. Keep the toolkit version pinned in CI as well. Check updated built-in instructions with `contextrake init --dry-run` and merge differences manually.

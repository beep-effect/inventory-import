---
type: Research
title: What a scoped Oxlint import rule catches
description: A trial on Oxlint 1.95.0 and the boundary cases to compare with the repository law.
---

# What a scoped Oxlint import rule catches

Oxlint can reject a named dependency for files matching a glob. Its native rule accepts exact module names and patterns, and can attach a message telling the author which entry to use. [Oxlint rule reference](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-restricted-imports.html)

## Trial on 1.95.0

In a temporary directory, use this root configuration and run the pinned `oxlint packages` from that directory.

```json
{
  "categories": { "correctness": "off" },
  "overrides": [
    {
      "files": ["packages/*/domain/**/*.ts"],
      "rules": {
        "no-restricted-imports": ["error", { "patterns": ["@demo/host", "@demo/host/*"] }]
      }
    }
  ]
}
```

Put the following five lines in both `packages/demo/domain/trial.ts` and `packages/demo/host/control.ts`.

```ts
import "@demo/host"
export * from "@demo/host/sub"
import type { T } from "@demo/host"
void import("@demo/host")
import "../host/sub"
```

Oxlint reported four errors in the domain file, one on each named import or re-export. The relative spelling on line five passed. The host control produced zero diagnostics. This trial used synthetic specifiers and measured matching without resolving a workspace.

## What the existing gate knows

The [boundary law](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts) and its [tests](../../../packages/tooling/tool/cli/test/Boundaries.test.ts) supply the comparison cases.

| Boundary | Allowed control | Forbidden case |
| --- | --- | --- |
| Context ownership | The model Worker imports two contexts' domains | One context's domain imports the other's domain |
| Dependency declarations | A test uses a workspace's declared test dependency | Production source uses that test-only dependency |
| Public exports | A screen loads an allowed web component | A screen loads a port through a wildcard export key |
| Relative paths | A local import stays in its package | A relative import reaches another package's source |

For each pair, record the diagnostic, where its policy comes from, and whether the editor, package lint, and root check agree. Compare a handwritten override with deriving the restrictions from the existing law. Include a newly added workspace to expose configurations that require updating a second package list.

Use the current gate as the fallback candidate for rules that need manifest metadata or export resolution. If a required case still lacks coverage, trial Fallow's boundary configuration against that same pair and record the maintenance cost before proposing another dependency. The [Fallow decision log](../../fallow/DECISIONS.md) assigns boundaries to the current law and keeps Fallow's boundary rules off. Changing ownership would require a decision.

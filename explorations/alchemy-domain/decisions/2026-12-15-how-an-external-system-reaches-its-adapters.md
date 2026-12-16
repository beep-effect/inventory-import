---
type: Decision
title: "How an external system reaches its adapters"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Domain exports it"
  - "Adapters behind a port"
  - "Contract holds them"
recommended: "Domain exports it"
answer: "Domain exports it"
---

Asked in #1879 (move 5, the suggestion pass), which adds the repository's first `Domain.ExternalSystem` files:
`Suggester`, `SuggesterStatus` and `CallAllowance`, in `packages/catalog/domain`. The adapters in `packages/catalog/host`
implement them, and the apps name them in their store types.

**Question:** the kinds table of the boundaries law (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`)
lets a host or an app import the `external` kind from another package, but lists no layer that may export it, so the
domain's `./*.external` key fails `boundaries:check`. How should an external system reach its adapters?

- **Domain exports it** (recommended): add `exportedBy: ["domain"]` to the `external` kind, matching its `importedBy`.
  The adapters and the apps keep importing `@inventory/catalog-domain/….external`. This changes one line of the law
  and no data.
- **Adapters behind a port:** keep the kind unexported. The domain builds each system's layer over a new `.port.ts`
  service that the host implements, and the apps read the requirement types from `Catalog.model.ts`. The law does not
  change, but about fifteen files move, and every later external system follows the same pattern.
- **Contract holds them:** move the declarations to `packages/catalog/contract`, and give the kind
  `exportedBy: ["contract"]`. This also changes the law, and it moves the declarations away from the saga that calls
  them.

**Answer:** I chose that the domain exports it; the agent recommended the same. The `external` kind gains
`exportedBy: ["domain"]`, and the domain's `./*.external` key opens each system to its adapters.

Sagas and policies are not affected: only the domain's own tests read them, from its source.

---
type: Capture
title: "Folder structure for the knowledge domain"
description: "Generated and proposed files of the package, copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Folder structure for the knowledge domain

**Proposed package:** `@inventory/knowledge-domain` in `packages/knowledge/domain/`. This package owns the rules for proposing and publishing an evidenced blocker disposition. The first caller needs to answer “what is blocking this work, who can resolve it, and which evidence may I open?” Capture, identity, work tracking and storage already have owners. Their boundaries determine which files belong here.

## Start with the repository generator

From an installed checkout of `beep-effect/inventory-import`, the implementation commands would be:

```sh
bun run beep create-package knowledge --family context --layer domain --dry-run
bun run beep create-package knowledge --family context --layer domain
```

The source inspection used target main `585c002b65667b7fa01506ec2567f164b49cec96`. Its `packages/` listing had no `knowledge/` directory. The standard gives the form `create-package <name> --family context --layer domain`. A fresh checkout first needs `bun install --frozen-lockfile`. A domain takes no `--module` argument. These commands are instructions for the eventual implementation. The generator was not run for this design. [Package directory](https://github.com/beep-effect/inventory-import/tree/585c002b65667b7fa01506ec2567f164b49cec96/packages) · [Package standard](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/docs/standards/new-packages.md)

| Generated relative path | Purpose |
| --- | --- |
| `LICENSE` | Package licence |
| `package.json` | Private ESM package, context `knowledge`, layer `domain`; initial public entry is `./package.json`. Runtime dependencies at creation are `@beep/identity` and `effect`. |
| `tsconfig.json`, `tsconfig.test.json` | Source and test projects |
| `vitest.config.ts` | Fast, prove and verify projects |
| `turbo.json` | Inputs for proof and verification tasks |
| `src/internal/identity.ts` | Package identity composer |
| `test/Identity.test.ts` | Smoke test for the identity `@inventory/knowledge-domain/Smoke` |

The command also handles workspace registration where needed, Fallow project entries, formatting, config sync and installation. Implementation adds a meaningful package description, actual model dependencies, proof scripts when the first matching tests exist, and the architecture layout entry. The new package has eight files before product code. [Generator templates](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts) · [Registration and follow-ups](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/docs/standards/new-packages.md)

## Proposed product files

Each table row names a directory relative to `packages/knowledge/domain/`. Each filename is a separate proposed file. The first three root modules assemble the package. The noun directories own the data and rules. These domain folders do not require registration in `beep.modules`. [Context module kinds](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/explorations/module-taxonomy/BRIEF.md) · [Catalog domain example](https://github.com/beep-effect/inventory-import/tree/585c002b65667b7fa01506ec2567f164b49cec96/packages/catalog/domain/src)

| Directory | Files | Reason for placement |
| --- | --- | --- |
| `src/` | `Knowledge.model.ts`, `Knowledge.handlers.ts`, `Knowledge.ports.ts` | Declare the model, run its application handlers, limit which services those handlers may require. |
| `src/Access/values/` | `Scope.value.ts`, `Actor.value.ts` | Publication scope and a reference to an externally authenticated principal. |
| `src/Access/` | `KnowledgeAccess.port.ts` | Authority to propose, ratify, withdraw and read in a scope. |
| `src/WorkItem/values/` | `WorkItem.value.ts`, `BlockerDisposition.value.ts` | Scoped reference to a work item and the proposed `Blocked` or `Cleared` disposition. |
| `src/WorkItem/` | `WorkItemDirectory.port.ts`, `GetWorkItemHistory.query.ts`, `ListOpenBlockers.query.ts`, `BlockerViews.projection.ts`, `BlockerReadStore.port.ts` | Bind external items and owners, project accepted publications and serve role-specific history and workstream reads. |
| `src/Evidence/values/` | `SourceRevision.value.ts`, `EvidenceSpan.value.ts`, `SupportMember.value.ts`, `SupportSet.value.ts` | Reference the exact released representation, its selector, and the grouping of evidence required to support a team-facing version. |
| `src/Evidence/` | `EvidenceAccess.port.ts`, `SupportVisibility.rules.ts`, `OpenEvidence.query.ts` | Resolve evidence and verify usable support at the read or publication boundary. |
| `src/Proposal/values/` | `Proposal.value.ts`, `Decision.value.ts` | Immutable submitted content, digest and base, plus the immutable decision on the reviewed wording and released support. |
| `src/Proposal/` | `Proposal.aggregate.ts`, `Proposal.state.ts`, `Proposal.rejection.ts` | Proposal stream lifecycle, shape and shared rejections. |
| `src/Proposal/commands/` | `SubmitProposal.command.ts`, `AcceptProposal.command.ts`, `RejectProposal.command.ts` | One command per file, with its decision rule. |
| `src/Proposal/events/` | `ProposalSubmitted.event.ts`, `ProposalAccepted.event.ts`, `ProposalRejected.event.ts` | One schema and corresponding state evolution per event. |
| `src/Publication/values/` | `Publication.value.ts`, `PublicationVersion.value.ts` | Stable scoped publication identity and immutable decided content over valid time. |
| `src/Publication/` | `Publication.aggregate.ts`, `Publication.state.ts`, `Publication.rejection.ts` | Current publication head, version progression and withdrawal rules. |
| `src/Publication/commands/` | `WithdrawPublication.command.ts` | Withdraw visibility of a published assertion under the responsible authority. |
| `src/Publication/events/` | `PublicationVersionPublished.event.ts`, `PublicationWithdrawn.event.ts` | Record each accepted version and each withdrawal with its own effective and recorded context. |
| `src/Journal/values/` | `CommandReceipt.value.ts`, `OutboxEntry.value.ts`, `ProjectionCheckpoint.value.ts` | Durable outcomes, post-commit delivery records and versioned projection watermarks. |
| `src/Journal/` | `DomainEvent.union.ts`, `KnowledgeJournal.port.ts` | Versioned envelopes for the five event types and the atomic conditional commit contract. |

**Read surface.** A workstream lead can request `ListOpenBlockers`. A team member with item access can request `GetWorkItemHistory`. A person following an authorized citation requests `OpenEvidence`; opening the span rechecks the source policy. Submit and review clients invoke separate write capabilities. The package may be consumed by more than one client without exposing its internal readers as general-purpose SQL.

**Public imports.** Add one export pattern per role that an actual external caller needs, following the context-domain rule. For example, a query-consuming host would import `@inventory/knowledge-domain/WorkItem/ListOpenBlockers.query` through `"./*.query": "./src/*.query.ts"`. A host implementing `KnowledgeJournal` would import its `.port` path. Close `"./internal/*"` with a null key once patterns are introduced, and do the same for any future nested private directory. Inside the package use relative imports with `.ts` endings. A package-wide barrel and an unrestricted star export would defeat these boundaries. Check the registry against each new kind before adding its patterned export. [Internals standard](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/docs/standards/internals.md) · [Catalog domain manifest](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/packages/catalog/domain/package.json)

## Proposed test homes

| Relative paths | Acceptance evidence |
| --- | --- |
| `test/Proposal/Proposal.test.ts`, `test/Publication/Publication.test.ts` | Exact revision and digest, approver authority, stale publication base, valid-time correction, terminal withdrawal. |
| `test/Evidence/SupportVisibility.test.ts` | Partial and alternative support sets, source revision mismatch, revoked source access, concealed identifiers. |
| `test/Journal/JournalContract.test.ts` | Reusable contract suite. A memory test double can exercise replay and key/payload mismatch; the host must also run it against its real transaction implementation, including restart and concurrent writers. |
| `test/WorkItem/BlockerViews.test.ts` | Distinct scoped items, effective/known cutoffs, current access, withdrawal, delayed events and resettable projections. |
| `test/Knowledge.prove.test.ts`, `test/Knowledge.verify.test.ts` | Decidable aggregate rules and bounded multi-command histories, including approval followed by withdrawal. Add matching scripts only with real tests. |

## Work owned outside this folder

The capture service retains scrubbed native artifacts, issue tracker resolves a work item, identity service authenticates the caller, client keeps encrypted offline intents according to device policy, and a host supplies the transaction, authorization, evidence, outbox and read-store implementations. Existing CLI, MCP or HTTP hosts can wire the model when the first feature is implemented. This packet introduces one context layer. A later need for a host, transport contract, worker deployment, database or browser package should have its own owner and acceptance case.

At inspection, draft [PR #1509](https://github.com/beep-effect/inventory-import/pull/1509) planned owned ports of `@beep/epistemics` and portions of `@beep/text`; the pinned branch [plan](https://github.com/beep-effect/inventory-import/blob/6534b28e0f02d0a60d99ecd8a53ac4e427aa74e1/goals/knowledge-substrate-ports/PLAN.md) listed the port steps as pending. Grounding contracts can be designed against their upstream semantics. Add concrete imports or dependencies only after the required exports land and a caller exercises them. The companion module design identifies where that reuse belongs.

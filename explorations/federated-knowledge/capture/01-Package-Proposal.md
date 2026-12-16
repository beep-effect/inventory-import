---
type: Capture
title: "Package proposal, @inventory/knowledge-domain"
description: "The proposed domain package, its operations and events, copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Package proposal · @inventory/knowledge-domain

**Decision requested:** adopt one domain package in `inventory-import` to govern the publication, correction and withdrawal of evidence-backed work-item claims. **Status:** proposed design, 9 December 2026. **First consumer:** a team member reviewing a blocker and a lead reading the team's open-blocker list.

## A concrete use case

A developer investigating ticket T-17 saves a private session offline. A ticket excerpt can be shared with the team. The developer proposes “T-17 is blocked” using that excerpt. An authorized reviewer accepts it. The team sees one blocker regardless of how many agents reported the ticket. On December 3 the team accepts a correction effective December 2. Asked what it knew on December 2, the system can still answer “Blocked.” Asked what it now knows about December 2, it answers “Cleared.” Both answers require current access. The private session stays with its owner.

That workflow needs a durable owner for the decision to publish. Capture, retrieval and a language model cannot each own part of the publication rule without risking a different answer in the Markdown, MCP and dashboard views.

## Package identity and ownership

| Property | Proposed value |
|---|---|
| Workspace package | `@inventory/knowledge-domain` |
| Repository location | `packages/knowledge/domain/` in `beep-effect/inventory-import` |
| Package family and layer | `context`, context `knowledge`, layer `domain` |
| Package role | Effect/Alchemy domain model and typed application-facing contracts for scoped claim publication |
| Authority unit | One shared commit authority per team scope and one publication head per work item. Each item has at most one stable publication in that scope during the pilot. Competing candidate proposals retain separate identities. |
| Owns | Decision rules, proposal and publication lifecycles, expected-revision checks, event and receipt meaning, evidence-admission conditions, and authorized read contracts |
| Integrates with | Existing source/agent-record and identity services, planned text and epistemics ports, local queues, the shared command host, Witness/DuckDB, and the existing read-only briefing host |
| Proposed interfaces | Four command operations, three named reads, and five event types. The domain exports typed entry points. The host binds authenticated actors, transactions and storage. |
| Delivery unit | A product integration proposal separate from the 36-package owned-port effort. Initial reviewer scope remains one team. |

The name and path follow the repository's context-layer generator. For a future implementation, preview the shell from the repository root with `bun run beep create-package knowledge --family context --layer domain --dry-run`. The existing `@inventory/catalog-domain` package is a pattern for keeping business rules independent of SQL and HTTP. The folder document distinguishes generator output from files proposed here. [New-package convention](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/docs/standards/new-packages.md) · [Catalog domain manifest](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/packages/catalog/domain/package.json)

The proposed manifest identity below is the part that selects the correct workspace family. Let the generator supply the version, tooling and initial export map. Add kind-specific public exports with the implemented modules.

```json
{
  "name": "@inventory/knowledge-domain",
  "private": true,
  "type": "module",
  "beep": {
    "family": "context",
    "context": "knowledge",
    "layer": "domain"
  }
}
```

## Why introduce this package?

| Alternative | Where it fits | Cost for this workflow |
|---|---|---|
| Extend `agent-briefings-host` to accept writes | Local, intentionally read-only access to prepared evidence and briefings | Makes a personal read surface responsible for team-level authentication, concurrency and multi-record commits. Keep it as a reader. [Existing briefing mandate](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/agent-briefings/SPEC.md) |
| Put the complete workflow in `@beep/epistemics` | Reusable claims, verified source bindings, admission and supersession | Couples a general foundation package to the organization's work-item identity, approver policy and publication lifecycle. Supply those policies in the new context and reuse the verification primitives. [Upstream admission contracts](https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/packages/foundation/modeling/epistemics/src/Admission.ts) |
| Put the rules in an Obsidian plugin or MCP tool | Convenient ways to edit a proposed revision or read a result | Each additional client would need to reproduce the authority rules. Route their proposals and reads to the same domain contracts. |
| Introduce the proposed domain package | One owner for team publication with several capture and display clients | Adds one workspace dependency boundary and requires a host that can commit both proposal and publication changes atomically. Validate that transaction before committing to a production host. |

## Public behavior

The names below define proposed behavior. The module document maps them to source files and dependencies. Actual wire serialization belongs to a consuming contract or host.

| Operation | Who uses it | Contract |
|---|---|---|
| `SubmitProposal` | An authenticated contributor or delegated agent | Submit immutable proposed content, target scope/item, effective time, base publication revision and shareable evidence. The authority records a pending proposal or returns a typed refusal. A local queued intent does not alter the team view. |
| `AcceptProposal` | A principal authorized to publish this exact revision | Check reviewed content, expected proposal revision, base publication revision, release permission and source evidence at commit. Make the accepted decision and publication version visible together. |
| `RejectProposal` | An authorized reviewer | Record the decision against the pending revision and give the contributor an actionable reason at an authorized level of detail. A revised submission gets a new proposal ID. |
| `WithdrawPublication` | A principal authorized to withdraw the publication | Compare the publication head, record the withdrawal and suppress the publication in ordinary reads, including historical views. Withdrawal is terminal in the pilot. |
| `GetWorkItemHistory`, `ListOpenBlockers`, `OpenEvidence` | A reader acting within a current permission scope | Resolve the requested time(s), verify the publication and support permissions, report coverage, and disclose only permitted evidence. Counts refer to distinct work items. |

An accepted command can generate more than one event. `AcceptProposal` records `ProposalAccepted` and `PublicationVersionPublished` within one commit. `SubmitProposal`, `RejectProposal` and `WithdrawPublication` produce `ProposalSubmitted`, `ProposalRejected` and `PublicationWithdrawn` respectively. Identical command retries return their original authorized receipt. Reusing the same command identity with changed content raises a conflict. A receipt proves the authority's recorded outcome; it does not grant a new reader access.

## Integrations and sequencing

1. **Use what already exists.** Connect one scoped work item to the existing scrubbed source and briefing conventions. Supply actor identity and organizational policy at the host boundary. Do not introduce raw session capture into this domain. [Agent-record contract](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/agent-record/SPEC.md)
2. **Use the owned ports when their contracts are available.** The attached architecture review identified a draft package effort and upstream claim/anchor code. At the inspected PR head, #1509 plans 36 owned ports across six waves and keeps callers in later work. Model the adoption seam now. The integration should consume the landed API or use a small test double during design verification. [Owned-port plan](https://github.com/beep-effect/inventory-import/blob/6534b28e0f02d0a60d99ecd8a53ac4e427aa74e1/goals/knowledge-substrate-ports/PLAN.md) · [Source-bound anchors](https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/packages/foundation/modeling/text/src/VerifiedTextAnchor.ts)
3. **Give the write host one commit boundary.** Accepting a proposal against a stale publication head must fail even when the proposal itself is still pending. Publish committed groups to rebuildable views. The pilot can operate without choosing a new shared graph store.
4. **Keep the Alchemy ontology experiment independent.** Compare its model and permission semantics on the same examples. A draft ontology adapter is optional for the first release. The existing release-migration goal and any future repin need a reconciled decision. [Release migration](https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/alchemy-off-the-pin/SPEC.md) · [Ontology PR](https://github.com/alchemy-run/alchemy/pull/3873)

## Acceptance and decision points

Approve the package boundary when a developer, a reviewer and a read-host owner agree on the T-17 example and on who decides a correction. Advance to a pilot when a cold replay matches the accepted history, concurrent approvals produce one valid head, and denied or withdrawn material stays out of ordinary results, model context, counts and citation opens. Record the deployment choice only after its transaction and revocation behavior pass those cases.

The first owner decisions are the participating team, who can ratify on its behalf, which source it may release, and which material may be cached offline. Organization-wide publication, automated ratification policy, multilingual extraction and additional reasoning engines can be reviewed independently once the team workflow works.

## Companion specifications

| Document | Question it answers |
|---|---|
| [Folder structure](02-Folder-Structure.md) | What is generated, what is added, and where does each file live? |
| [Module design](03-Module-Design.md) | What does each module export, consume, decide and return on failure? |
| [Data dictionary](04-Data-Dictionary.md) | What does each stored field mean and how is it keyed or validated? |
| [Taxonomy](05-Taxonomy.md) | Which terms and classifications are admissible and what can they establish? |
| [Entity-relationship diagram](06-Entity-Relationship-Diagram.md) | How do scopes, sources, decisions, versions and events relate? |
| [Product requirements](07-Product-Requirements.md) | Whose problem is being solved and what proves the pilot delivers value? |
| [Architecture reference](08-Architecture-Reference.md) | Where do authority, state, projections, permissions and failure recovery live? |

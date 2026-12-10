---
type: Research
title: "Lane report, Opus 5.5: the repository and Alchemy"
description: "The documents' claims against this repository's code and the installed Alchemy blocks, the host, and a build and vendor map. The lane's own report, unedited and unchecked here; report 07 says which of its claims held."
---

# OPUS lane: the federated-knowledge design against this repository and Alchemy as installed

Corpus: this repository at `main` e978425b8c (packet read from the `federated-knowledge` worktree at 4212456bd5), `@alchemy.run/domain` 2.0.0-beta.88 as installed in the primary clone's `node_modules` (the vendored pin `bd9d55b`), beep-effect at 4ea81404b8e (read only), and the Alchemy, npm and arXiv pages in §4. I ran reads, `rg`, `git log` and `git show`, and fetched web pages. I ran no check, test or build.

Packet paths below are relative to `explorations/federated-knowledge/`; `01` to `08` are the files in `capture/` with those prefixes, and "the seed" is `capture/federated-agent-knowledge-architecture.md`.

## 1. Verdict

- The pilot's domain is small and right: a work item, proposals about it, accept or reject, one published head with versions, withdrawal, and two time coordinates.
- Documents 01 to 04 and 08 wrap that domain in an event store of their own: a `Journal/` module with receipts, an outbox, projection checkpoints and a scope-wide `position`, written by a hand-built `KnowledgeJournal.commit`.
- `@alchemy.run/domain`, which this repository already hosts on Durable Objects in `apps/model`, already provides each of those parts. The documents also require a total order across the team scope, which the library does not give, but no must-have of the pilot needs that order.
- Build one `WorkItem` aggregate per (scope, item). `AcceptProposal` becomes one command on one instance, with no two-phase commit, no journal port and no outbox. Keep a Proposal-plus-Publication `Domain.Decision` as the fallback if a proposal must span items.
- Delete offline capture, the evidence classes, OR-of-AND support sets and erasure from the pilot.
- Add the agent write path, in which an agent run proposes and never decides, and evidence bound to this repository's commits and pull requests.
- Depend only on blocks that are both at the pin and in npm 2.0.0-beta.88. Nothing should come from the ontology pull request or from the unmerged beep-effect ports.

## 2. Answers A to E

### A. The single most damaging flaw

The documents hand-build a journal and impose a scope-wide total order on themselves.

03 line 51 says: "Use one scoped journal that can allocate ordered positions and commit both logical streams, their receipt and outbox atomically. A per-item actor arrangement would also need an atomic scope-wide ordering mechanism before it could satisfy this pilot contract." 08 line 57 repeats the condition for the host: a Worker or database may host the boundary "if it can allocate ordered scope positions and commit both affected logical streams atomically". 04 lines 63 to 66 then define `CommandReceipt`, `DomainEvent` (with a scope-wide `position`), `OutboxEntry` and `ProjectionCheckpoint` as entities of the domain, and 02 gives them a `Journal/` folder with a `KnowledgeJournal.port.ts`.

The flaw does damage in four ways.

1. **It duplicates the library this repository already runs.** In the installed library, each aggregate instance is one Durable Object, "one writer, which commits its events, state, idempotency receipt and outbox in a single transaction" (`skills/alchemy-domain/references/hosting.md`). A resend with the same `commandId` returns the original receipt, and different input under the same key fails with `CommandIdReused` (`src/Aggregate.ts:252-258`, `src/Command.ts:94`). Projections track input positions per key and carry a `version` for replay and backfill (`src/Projection.ts:106`, `:159-173`). Reads can wait for a write with `atLeast: { stream, version }` (`src/View.ts:335-338`). `apps/model` already keeps receipts forever (`apps/model/src/Retention.data.ts`, decision `2026-11-27-retain-command-receipts`).
2. **It forces a single writer per scope.** Either one Durable Object serialises every write of a whole team, which defeats the per-instance model, or a "transactional server database" sits outside the platform the repository has. Both choices produce a second event store to qualify, back up and recover; 08's recovery drill exists only because of this.
3. **It has no home in the kinds registry.** Receipts, outbox rows and checkpoints are storage rows, not domain values. Writing them as `.value.ts` and `.port.ts` hides an infrastructure contract inside the domain package.
4. **It takes over goal one.** Under decision 4, goal one writes schema, events, commands and queries test first. With the journal in place, the first tests become `JournalContract.test.ts` (02 line 68) instead of the T-17 rules.

The order itself is the overreach. Every read the pilot needs is per work item. Per-stream `seq` gives the order within an item. The envelope's commit time `at` (`src/Aggregate.ts:57-73`) gives "recorded at" for the bitemporal read. The pulse and the open-blockers list are projections, which are already at-least-once and per-key ordered.

**What would change my mind:** a must-have read whose answer, on a realistic fixture, differs between per-item commit times and a global sequence. An example would be an audit cut across items that must be exactly consistent, when two items were accepted within clock skew of each other. Neither the PRD (07) nor the T-17 fixture (04) asks for one.

### B. The part to delete from the pilot

Delete **offline capture and the offline queue**: 07's P-01 ("Personal capture and authorized offline reading work with the network disconnected", line 38), the SQLite queue (08 line 35), the `Queued` state of the offline command buffer (04 line 75), the p95-under-one-second offline target on a 16 GB laptop with 10,000 items (07 line 60), and the offline retention questions (07 lines 48 and 74).

The pilot's people are Benjamin and his coding agents (decision 2). They work in sessions and in CI, which are online by construction. The library's own local-first model is server-decides: the client "records what the user asked for, an intent", and a device that decides on its own "calls for a different tool" (alchemy.run/domain/local-first). An offline queue built for the pilot would fight that model, and it brings device policy, encrypted caches and retention decisions that belong to a team that does not exist yet.

Runners-up, in order:

- the `Private | Released` evidence classes (04 line 26);
- OR-of-AND support sets, where any one of several sets is sufficient and every member of a set is necessary (04 lines 36 and 37); keep one set of one or more members;
- withdrawal as permanent erasure across historical queries (07 P-07, line 44); keep withdrawal as a flag (finding F21).

### C. The part missing that the pilot cannot ship without

The missing part is **the agent write path with separation of duties**: how a coding agent authenticates, proposes, and is prevented from accepting.

Decision 2 says agents propose and Benjamin reviews, but the documents' `Access/values/Actor.value.ts` and `KnowledgeAccess.port.ts` (02) never say how an agent gets a credential that can write. Today every machine credential in `packages/access` is read only:

- the MCP OAuth issuer, `packages/access/host/src/McpIssuer.config.ts`;
- the device grant, which is "bound ... to the same read-only items scope as MCP" (`DeviceGrant.config.ts`);
- the API keys, which have role ceilings (`KeyRules.config.ts`).

The model needed to enforce the rule is already there. The catalog's `Actor` carries an optional `agent: AgentRun` (`packages/catalog/domain/src/Actor/Actor.context.ts`), and the kernel's `AgentRun { agent, maxRole }` with `asAgent(run)` exists (`packages/kernel/src/AgentRun.schema.ts:24`, `Agent.context.ts`). The pilot needs four things:

- a propose scope on one machine credential;
- the session middleware mapping it to `Actor` with `agent` set;
- a rejection `AgentMayNotDecide` on Accept, Reject and Withdraw;
- a story proving it.

A close second is **evidence bound to this repository's sources**. The documents' `SourceRevision` and `EvidenceSpan` are generic. For the pilot, evidence should be a file range at a commit SHA with its digest, a pull request at a head SHA, a check run, or a goal step. A work item should be named the way the repository already names one in a decision's `decides:` field (`goals/<slug>#<step>`), plus `pr/<n>`.

### D. What changes in the PRD with one human and many agents

1. **The roles collapse.** Contributors are agent runs, and Benjamin is both reviewer and lead. P-02 and P-09, the two-person permission cases, become fixtures only (decision 2 says so). The PRD should state that no screen or flow exists for a second human in the pilot.
2. **The bottleneck moves to the review queue.** Many agents produce near-duplicate proposals about the same item. The PRD needs:
   - deduplication on submit, by work item, claimed state and the same evidence;
   - grouping in the queue by work item;
   - a stale rule: a pending proposal whose `basePublicationRevision` is behind the head is shown as stale, not silently accepted;
   - one-keystroke accept and reject.

   Its measure "80% reviewed within 2 days" (07) should become a queue-age measure on Benjamin's real load.
3. **Self-review.** When Benjamin proposes directly, without an agent, someone has to say whether he may accept his own proposal. This is a product rule (Needs Benjamin, Q3).
4. **Agents read more than they write.** The MCP read side (open blockers, history of an item, open evidence) is what agents use every session. It should be a must-have with its own measure: an agent's session brief cites the accepted state instead of re-deriving it. The 20 paired tasks (07) can be replaced by agent-record outcomes: rework counts and Witness results on goal steps with and without the pulse. `agent-record` and `agent-outcomes` are done goals (`goals/agent-record/SPEC.md`, `goals/agent-outcomes/SPEC.md` both `status: done`).
5. **Policies may propose, never accept.** A policy that proposes "Cleared" when a pull request merges is safe under the separation rule and removes most of the agents' clerical proposals.
6. **Drop the human-team questions.** Offline retention, data owner, security lead and organisation rollups (07 lines 48, 74 and 82) wait for the gate "later, when a second human joins".

### E. The order of work for the first three goals

| # | Goal | Builds | Definition of done |
|---|------|--------|--------------------|
| 1 | `knowledge-model` | `packages/knowledge/domain` made by `bun run beep create-package knowledge --family context --layer domain`. Ids and values, then events, then commands with rejections, then the `WorkItem` aggregate, then views and queries, then stories, Prove and Verify, each test first (§6). | Every T-17 clock case, concurrent accepts, idempotent resend, "an agent cannot decide" and "withdrawn is hidden" are stories that pass on hosted CI. One `Prove` invariant holds: at most one active head per item, and accept requires a pending proposal at the head's revision. The package has no host import. `bun run beep goals done knowledge-model` prints `complete`. |
| 2 | `knowledge-surfaces` | `packages/knowledge/host` (`--layer host`): `Knowledge.host.ts` on Durable Objects, registered in `apps/model`'s `Models.host.ts` (or a new model Worker, Needs Benjamin Q1); `Knowledge.cli.ts` via `toCli`; `Knowledge.mcp.ts` via `toMcp` with read tools only; the session middleware layer; the GitHub evidence adapter behind `GitHubEvidence.external.ts`; the propose scope in `packages/access`. | Api tests pass in process, plus one slow Durable Object test on hosted CI. The model is deployed to staging. One real agent session proposes a real goal step's state, Benjamin accepts it through the CLI, and another agent reads it back through MCP; all three are written in the goal's history. An agent credential's Accept is refused on staging. `goals done` prints `complete`. |
| 3 | `knowledge-app` | `apps/knowledge`: its Worker in `packages/infra/src/Inventory.stack.ts`, a review queue and the lead's pulse from `@inventory/ui`, sign-in through `packages/access`. | Seen on screen on staging, with what was typed and read recorded (accept a pending proposal, then the pulse shows the new state with its recorded and effective times). The pull request preview deploys. The release document covers the second app. `goals done` prints `complete`. |

## 3. Findings on the documents

Each finding gives the document and section, the claim, what I checked, the source, and what to do. They are ranked by harm.

**F1. A scope-wide order the pilot does not need.**
- Claim: 03, Contracts (line 51), "A per-item actor arrangement would also need an atomic scope-wide ordering mechanism…"; 08 line 57, "if it can allocate ordered scope positions".
- Checked: the envelope is `id, stream, seq, at, commandId, correlationId`, with `seq` per stream from 1 and no scope position (`node_modules/@alchemy.run/domain/src/Aggregate.ts:57-73`). Projections keep per-key input log positions and a `version` (`src/Projection.ts:106`, `:159-173`).
- Do: delete `position` from `DomainEvent` and the scope-ordering requirement. Read order from per-item `seq` and "recorded at" from `at`.

**F2. Atomic acceptance across two aggregates, with no decision file.**
- Claim: 01 line 55, "requires a host that can commit both proposal and publication changes atomically"; 08 line 82, "Acceptance emits both … in the same transaction."
- Checked: atomic change across two aggregate instances is a `Domain.Decision`, a two-phase commit in which the primary is "the first instance the command reads, in stream order" (`src/TwoPhase.ts:5-6`). The catalog's `Review/Deciding.decision.ts` is the example ("recorded on both or on neither"). A decision has costs: "A command a decision implements can't be scheduled, and it has no predict for optimistic updates" (alchemy.run/domain/decision). It also waits about 13 s when the primary cannot be reached, and a decision that loses a race fails after about 20 s (same page).
- 02 lists no `.decision.ts` or `.transition.ts`.
- 04 line 46 makes `Publication` unique per `workItemId`, and 01 line 25 allows "at most one stable publication" per item in a scope. Publication and work item are therefore one consistency boundary already.
- Do: one `WorkItem` aggregate holding the pending proposals, the head and the versions. If proposals must stay separate aggregates, add `Proposal/Accepting.decision.ts` and its `.transition.ts`.

**F3. The journal entities the library provides.**
- Claim: 04 lines 63 to 66, `CommandReceipt`, `DomainEvent`, `OutboxEntry`, `ProjectionCheckpoint`; 02 `src/Journal/`.
- Checked: per-instance transaction (hosting.md), receipts by `commandId` (`Aggregate.ts:252-258`, `Command.ts:94`), projection positions (`Projection.ts`), receipts kept forever here (`apps/model/src/Retention.data.ts`).
- Do: delete the `Journal/` module and these four entities. State once that the platform provides them, and test the behaviour through stories (resend returns the same receipt; a changed input under the same key is refused).

**F4. Idempotency is keyed on input only, not on the caller.**
- Claim: 03 line 43, "A successful command retry with the same scoped key and canonical digest returns its original permitted receipt"; 04 line 63, `CommandReceipt` has `actorId` and a digest.
- Checked: `reusedBy` compares a fingerprint of the encoded command only (`src/Platform.ts:418`). The request context, and so the actor, is not in it, and "A rejection is decided again on a resend". A second principal resending the same `commandId` with the same input would receive the first principal's receipt.
- Do: put the actor's member id in the command's input, or have the session middleware namespace `commandId` by actor. Write a story in which a different actor uses the same key.

**F5. `reviewedContentDigest` is redundant.**
- Claim: 04 line 45, `Decision.reviewedContentDigest`.
- Checked: proposals are immutable after submit (04 Proposal row), and acceptance already names `proposalId` and checks `basePublicationRevision` against the head (08 line 79).
- Do: drop the digest from the pilot, or keep it only if a proposal can be amended in place. Confidence medium.

**F6. The generator commands are correct.**
- Claim: 02 lines 16 and 17, and line 20: `create-package knowledge --family context --layer domain` makes eight files with runtime dependencies `@beep/identity` and `effect`.
- Checked: `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts:108, 253, 369, 496` and `docs/standards/new-packages.md`. Layers offered are `contract, domain, host, web, review, library` (`CreatePackage.schema.ts:62`). The document read `main` 585c002b65; the claims still hold at e978425b8c.
- Do: keep the commands, and add the host layer for goal 2.

**F7. The tree misses the repository's module kinds.**
- Claim: 02, the tree.
- Checked: the registry in `packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts` (rendered in `docs/map.md`) has `.id.ts`, `.decision.ts`, `.transition.ts`, `.context.ts`, `.middleware.ts`, `.api.ts`, `.memory.ts`, `.external.ts` and `.model.ts`. The catalog uses them: `values/ImportKey.id.ts`, `Actor/Actor.context.ts`, `Actor/Session.middleware.ts`, `Catalog.api.ts`, nine `.memory.ts` twins, four `.decision.ts`.
- 02 folds ids into `.value.ts` and has none of the others.
- Do: rewrite the tree in kinds (§5).

**F8. The `Access/` folder duplicates the actor model.**
- Claim: 02, `Access/values/{Scope,Actor}.value.ts` and `Access/KnowledgeAccess.port.ts`.
- Checked: the catalog's actor is `Actor/Actor.context.ts`, with `memberId`, `role`, `agent: AgentRun`, and is provided by `Actor/Session.middleware.ts` (an `RpcMiddleware` that provides `CurrentActor`). The name `Access` collides with the `packages/access` context.
- Do: copy the catalog's `Actor/` pair. Authorization becomes rejections in `decide`, not a port.

**F9. The test layout does not follow the catalog.**
- Claim: 02 tests, `test/Proposal/Proposal.test.ts`, `test/Journal/JournalContract.test.ts` and others.
- Checked: catalog tests are flat in `test/`, named by kind: `*.story.test.ts`, `*.prove.test.ts`, `*.verify.test.ts`, `*.api.test.ts`, `*.property.test.ts`, with `Catalog.lock.json`.
- Do: follow the catalog's names. I found no law that requires them, so this is the pattern rather than a rule; confidence medium.

**F10. A public import pattern the catalog does not have.**
- Claim: 02 line 60, a host importing `@inventory/knowledge-domain/WorkItem/ListOpenBlockers…query`.
- Checked: the catalog domain's `exports` has a pattern per kind (`./*.aggregate` … `./*.view`, `./internal/*: null`) and no `./*.query`.
- Do: host code reads through the model (`Knowledge.model.ts`), or add the pattern deliberately.

**F11. The host is promised but never laid out.**
- Claim: 02 line 74, "a host supplies the transaction, authorization, evidence, outbox and read-store implementations".
- Checked: the CLI, MCP and host kinds (`.cli.ts`, `.mcp.ts`, `.host.ts`, `.adapter.ts`, `.table.ts`) are host-only in the registry, and the catalog has `packages/catalog/host`. Decision 3 needs CLI and MCP proven before the app.
- Do: name `packages/knowledge/host` as goal 2's package.

**F12. The offset-unit names do not match the reuse target.**
- Claim: 04 line 27, `unit: Utf16CodeUnit | UnicodeCodePoint`; 03, reuse `@beep/text` `VerifiedTextAnchor`.
- Checked: upstream `OffsetUnit` is `LiteralKit(["utf16-code-unit","unicode-code-point","utf8-byte"])` (beep-effect `packages/foundation/modeling/text/src/OffsetUnit.ts`). That is three units, spelled in lowercase with hyphens, which this repository's literal-case law refuses.
- Do: the pilot uses one unit (line ranges for repository files, UTF-16 for text). Reuse waits for the port to rename the literals.

**F13. The documents reuse packages that do not exist here yet.**
- Claim: 03, reuse `@beep/epistemics` (Admission, ClaimLog) and `@beep/text`.
- Checked:
  - `goals/knowledge-substrate-ports` is not on `main`; it is on `origin/knowledge-substrate-ports/packet` (8efb715687, draft PR #1509), and its SPEC "carries no port commit until modeling-ports' porting PR merged";
  - `goals/modeling-ports/PLAN.md` has step 1 doing and steps 2 to 9 to do;
  - upstream `ClaimLog.claimsAt` already implements half-open knowledge intervals.
- Do: depend on neither. Mirror the concepts (stance as proposal state, `claimsAt` as the known-at query) so a later swap is one adapter.

**F14. The ontology experiment stays out of the dependency graph.**
- Claim: 01 line 76, "Keep the Alchemy ontology experiment independent."
- Checked: the experiment merged as `scratchpad/experiments/ontology/` (#1392, 79668c14d), with dependencies from `pkg.alchemy.run/...pr:3873:f57a919`. Upstream PR #3873 is still a draft (head 62821d8, 7 December, "feat(ontology)!: remove Mention"). `alchemy-off-the-pin` forbids `pkg.alchemy.run` in `bun.lock`.
- Do: agreed. Say it as a rule: no package of the knowledge context imports the ontology.

**F15. New Alchemy imports are outside the ceiling off-the-pin read.**
- Claim: 01 cites `alchemy-off-the-pin` as the release migration.
- Checked: its step 1 is done (beta.88 holds all 208 imported blocks at `main` 1ac8f3083), and steps 2 to 5 are to do. No package or app imports `Ai`, `Cli`, `Rewrite`, `Vault` or `ExternalSystem`, or calls `toMcp`, `toCli` or `toToolkit` (`rg` across `packages/` and `apps/`).
- Do: goal 2 lists each new import and confirms it is in npm 2.0.0-beta.88 before use.

**F16. Offline is over-built for the pilot.**
- Claim: 07 P-01 (line 38) and line 60; 08 line 35.
- Checked: decision 2 (pilot people), and alchemy.run/domain/local-first (server decides).
- Do: delete it from the pilot (answer B).

**F17. Withdrawal also erases history.**
- Claim: 07 P-07 (line 44) and 08 line 80, withdrawal "permanently removes that publication from all ordinary shared reads, including historical queries".
- Checked: the library offers `Rewrite` (history rewrite and erasure) and `Vault` (crypto-shredding) for real erasure. A state flag suffices to hide a publication from reads.
- Do: in the pilot, a flag hides the publication from ordinary reads, and the history stays for audit. Erasure comes later, when a source needs it.

**F18. The MCP design must settle an open decision.**
- Claim: decision 3 and 07 (agents read and propose through MCP).
- Checked: `explorations/alchemy-domain/DECISIONS.md` decisions 50 ("What may the assistant's tools and an MCP server read?", recommended "Reads only", open) and 51 ("Who may call the MCP server?", recommended "Admins", open). `.claude/agents/domain.md` repeats both.
- Do: proposals go through the CLI and the MCP stays read only, unless Benjamin answers 50 otherwise (Needs Benjamin, Q4).

**F19. The seed's census of subsystems is accurate.**
- Claim: the seed, Part II §2.1, a census of subsystems.
- Checked: every cited path exists: redaction, the DuckDB driver, `agent-record-ingest`, vocabulary, ontology, `apps/taxonomy`, knowledge-format, the frozen decisions, terms, `traits.ts`, `.fallowrc.jsonc`, the Hook commands, `agent-record-model`, `agent-metrics/BRIEF.md`, and the kernel's `Terms.rules.ts` and `Terms.vocab.ts`. Its claim that Prove uses Z3 is right (`src/Prove.ts:7`, `z3-solver`).
- Do: nothing.

**F20. The cited studies exist, with one unchecked.**
- Claim: 07 line 81, studies motivating matched comparisons.
- Checked: VibeMemBench (arXiv 2609.23570) exists: 111 targets, and "eleven of twelve solver and system pairings fail to exceed the matched memory-off baseline". PULSE (arXiv 2611.28374, cited in the seed) exists: 1,573 questions over 30 project histories, where a state oracle beats a citation oracle (66.9). I did not open MemDev-Bench (2610.27524).
- Do: the citations are apt. Mark MemDev-Bench unverified until a lane opens it.

**F21. The withdrawal authority is undefined for one human.**
- Claim: 04 line 73, Withdraw "requires independently authorized withdrawal".
- Checked: with one human, "independently" has no second person to mean.
- Do: Withdraw is Benjamin's only, refused for agents. Two-person withdrawal is a fixture.

## 4. Lane research with sources

### 4.1 The documents' claims about this repository and beep-effect

| Claim | Verdict | Source |
|---|---|---|
| `create-package ... --family context --layer domain` makes eight files: LICENSE, package.json, two tsconfigs, vitest config, turbo.json, `src/internal/identity.ts`, `test/Identity.test.ts` | True | `CreatePackage.data.ts:108,253,369,496`; `docs/standards/new-packages.md` |
| `packages/` has no `knowledge/` | True at e978425b8c | `ls packages` |
| The catalog domain is the pattern | True, but the documents miss most of its kinds | `packages/catalog/domain/src/Catalog.model.ts` (aggregates Import, Row, Group, Item; four decisions; views, streams, projections, sagas, policies, queries) |
| `agent-record`, `agent-briefings`, `agent-outcomes`, `documents-graph` exist | True, all `status: done` | `goals/*/SPEC.md` |
| `modeling-ports` | Active; step 1 doing, porting on branch `modeling-ports/port` (draft PR #1516) | `goals/modeling-ports/PLAN.md` |
| `knowledge-substrate-ports` | Not on `main`; on a branch, 36 packages in six waves, "No caller" | `git show origin/knowledge-substrate-ports/packet:goals/knowledge-substrate-ports/SPEC.md` |
| `ClaimCore`, `Admission`, `ClaimLog` upstream | Exist: `ClaimId` is a SHA-256 content hash, `Stance` is `verbatim / proposed / admitted`, `claimsAt` uses half-open knowledge bounds through `supersedes`, and `Admission.ts` (954 lines) has `TrustedClaimBinding`, `AdmissionPorts` and `makeAdmissionArrows` | beep-effect `packages/foundation/modeling/epistemics/src/{ClaimCore.schema.ts,ClaimLog.ts,Admission.ts}` |
| `VerifiedTextAnchor` upstream | Exists; fails closed, brands snapshots with a `WeakMap`, checks UTF-16 well-formedness, and has a `SourceTextIdentity` with extractor, locator and normalization version | beep-effect `packages/foundation/modeling/text/src/VerifiedTextAnchor.ts` |

The upstream modeling code uses plain `S.Struct`, which is not opaque, and `@since` tags. When it is ported it will meet this repository's opaque-structs, literal-case and documentation laws. That is `modeling-ports`' job, and it is another reason the pilot must not wait on it.

### 4.2 The proposed files as blocks of `@alchemy.run/domain`

| Proposed file (02) | Block it is | Verdict |
|---|---|---|
| `Knowledge.model.ts` | `Domain.Model` | Right |
| `Knowledge.handlers.ts`, `Knowledge.ports.ts` | the handler Layer and the `handlersOf` check, as `Catalog.handlers.ts` and `Catalog.ports.ts` | Right |
| `Access/values/{Scope,Actor}.value.ts`, `Access/KnowledgeAccess.port.ts` | `RequestContext`, as `.context.ts`, plus `Middleware` as `.middleware.ts` | Wrong kinds; use `Actor/Actor.context.ts` and `Actor/Session.middleware.ts` |
| `WorkItem/values/*.value.ts` | values | Right; ids go to `.id.ts` |
| `WorkItem/WorkItemDirectory.port.ts` | `ExternalSystem` (`.external.ts`) if it calls GitHub; a port if it is a lookup in D1 | Decide by what it calls |
| `WorkItem/GetWorkItemHistory.query.ts`, `ListOpenBlockers.query.ts` | `Query` | Right |
| `WorkItem/BlockerViews.projection.ts` + `BlockerReadStore.port.ts` | `Projection` with a D1 adapter in the host | Right; the port is the read store, so name it `BlockerRows.port.ts` and add its `.memory.ts` twin |
| `Evidence/values/*.value.ts` | values | Right; the pilot needs fewer |
| `Evidence/EvidenceAccess.port.ts` | `ExternalSystem` (GitHub raw at a SHA) | Use `.external.ts` |
| `Evidence/SupportVisibility.rules.ts` | `.rules.ts`, pure | Right, but over-built for the pilot |
| `Evidence/OpenEvidence.query.ts` | a `Query`, or an `Api` call through the external system | Medium confidence either way |
| `Proposal/Proposal.aggregate.ts`, `.state.ts`, `.rejection.ts` | `Aggregate` | Folds into `WorkItem.aggregate.ts` (F2) |
| `Proposal/commands/*.command.ts`, `Proposal/events/*.event.ts` | `Command`, `Event` | Right; they move under `WorkItem/` |
| `Publication/Publication.aggregate.ts` etc. | `Aggregate` | Folds into `WorkItem`; withdrawal is a command on it |
| `Journal/DomainEvent.union.ts` | derived by `Domain.Model` from the aggregates' events | Delete |
| `Journal/values/{CommandReceipt,OutboxEntry,ProjectionCheckpoint}.value.ts` | provided by the platform | Delete |
| `Journal/KnowledgeJournal.port.ts` | the host's per-instance transaction | Delete |
| (missing) `.decision.ts`, `.transition.ts` | `Decision` | Needed only if two aggregates are kept |
| (missing) `.api.ts` | `Api` | Needed for the CLI, MCP and app (`Knowledge.api.ts`) |
| (missing) `*.story.test.ts` | `Story` | The T-17 stories |
| `test/Knowledge.prove.test.ts`, `Knowledge.verify.test.ts` | `Prove` (Z3), `Verify` | Right |
| (missing) `Policy` | `.policy.ts` | Later: propose "Cleared" when a pull request merges |

### 4.3 Where the proposal fights the library, and what the library gives

**Two aggregates committed atomically.** With Proposal and Publication as separate aggregates, `AcceptProposal` must be a `Domain.Decision`, a two-phase commit with a primary chosen by stream order (`src/TwoPhase.ts:5-42`). It works and the catalog uses it. But it gives up `predict` (optimistic update in the app) and scheduling, it waits about 13 s if the primary is unreachable, and a decision that loses a race fails after about 20 s (alchemy.run/domain/decision). The documents' own invariant ("one publication head per work item", 01 line 25; unique `workItemId`, 04 line 46) makes the work item the natural boundary. One aggregate per item gives atomic acceptance as one command emitting `ProposalAccepted` and `PublicationVersionPublished` in one stream and one transaction, which is the documents' own event pair, unchanged.

The single aggregate has two costs:

- **Contention.** Two agents proposing on the same item serialise on one instance. That is fine at pilot scale and is the correct semantics for "one head".
- **State size.** Pending proposals accumulate on the item. Cap them: dedupe on submit, and drop withdrawn or rejected proposals from state while keeping them in events.

**The hand-built journal, outbox and receipts.** The library provides all three per instance (§2A). The documents' 03 line 62 ("Each committed event has one `OutboxEntry`… The receiver deduplicates") restates the library's at-least-once delivery to projections, which dedupe by input position.

**Bitemporal reads.** The library has one time, the commit time `at`. The effective time is a domain field. The documents' two coordinates map as:

| Coordinate | Field |
|---|---|
| recorded at | `envelope.at` of the accepting commit |
| effective from | `validFrom` on the proposal, carried to the version |

An as-of query filters the item's versions by `recordedAt <= knownAt`, takes the latest version recorded by then, and resolves the valid-time interval by `validFrom`. That is a pure `.rules.ts` function, tested without a host, and it is upstream's `claimsAt` in miniature. The pulse needs "now", which a projection gives. History of one item is the aggregate's view, read with `atLeast` after a write (`src/View.ts:335-338`) so the reviewer sees their own accept.

**Idempotency.** It is given, with one difference (F4): the fingerprint excludes the actor.

**What the library gives that the documents do not use:**

| Library part | What it gives |
|---|---|
| `toCli` (`src/Cli.ts:486`) | A CLI from the Api |
| `toMcp` (`src/Ai.ts:224`) and `toToolkit` (`:137`) | An MCP server and tools from the Api |
| `Story` | The fixtures as executable stories |
| `Prove` | SMT proofs of invariants |
| `ExternalSystem` | Evidence fetch with retries outside the transaction |
| `Rewrite` and `Vault` | Erasure when it is needed |
| `Policy` | Automatic proposals |

These are the CLI, MCP and review surfaces decision 3 asks for, almost for free.

### 4.4 The host

The model's Worker exists. `apps/model` hosts Usage, Usernames (the access domain) and Catalog on Durable Objects. It has no public address. It is bound to the site Worker as `MODEL`, the site forwards `/api/model/<model>/member`, and it recognises the site session through the shared D1 database and sign-in secret (`apps/model/src/Session.layer.ts`, `SessionLookup`). `Models.host.ts` builds each model in its own context, and `Catalog.host.ts` uses D1 adapters for projections (decision `2026-11-22-start-model-storage-empty`). The stack is one D1 database and two Workers (`packages/infra/src/Inventory.stack.ts`, `DomainCloudflare.providers()`; decision 29 "Two Workers").

A knowledge model needs:

- **Durable Objects** for the `WorkItem` aggregate. The commit boundary is one instance per (scope, item); no D1 transaction spans items.
- **D1** for the projections behind `ListOpenBlockers` and the pulse, through `.table.ts` and `.adapter.ts` in `packages/knowledge/host`.
- **Sign-in** through the existing session lookup for Benjamin, plus a machine credential with a propose scope for agents (answer C). The device grant fits a CLI on a workstation best, because the agent signs in once per machine and the grant is revocable.
- **The app** (`apps/knowledge`, goal 3) as a screens Worker that reaches the model through a service binding, the way the site reaches `MODEL`. It needs its hostname decided. If it is a separate host, the session cookie must be valid there, or the app sits under the site's host on a route. I did not settle this, and it does not block goals 1 or 2.
- **The release process:** `docs/releasing.md` assumes one app version (`apps/inventory/package.json`), pull request previews `pr-<n>`, staging after cutover, and production by release branch and tag with Benjamin's approval. Goal 3 must extend this to a second app, or keep `apps/knowledge` deployed by the same stack and version.

Hosting the knowledge model in `apps/model` (Needs Benjamin, Q1) reuses all of this and adds no Worker until goal 3.

### 4.5 alchemy-off-the-pin against the ontology pull request

`alchemy-off-the-pin` moves the repository from the vendored Alchemy (`vendor/alchemy/sources.json`, pinned 8 December 2026 at `bd9d55b`; package versions `2.0.0-beta.88-bd9d55b` in `packages/catalog/domain/package.json`) to npm releases. Its rule is that `bun.lock` names nothing in `vendor/alchemy` or `pkg.alchemy.run`. Step 1 is done; steps 2 to 5 are to do, after `reference-grade`. npm's latest is 2.0.0-beta.88, published 3 December 2026 (npm registry), and versions 84 to 88 are listed.

The ontology experiment depends on `pkg.alchemy.run/...pr:3873:f57a919` builds of `@alchemy.run/aws` and `@alchemy.run/gcp`, plus `neo4j-driver`, inside `scratchpad/`, which CI does not run (`scratchpad/package.json`; #1392). Upstream #3873 is a draft and still changing.

The conflict: anything that imports ontology code puts a `pkg.alchemy.run` URL into the lockfile, which is exactly what off-the-pin removes. And a knowledge model built on the ontology would chase a draft that removed `Mention` on 7 December.

What is safe to depend on:

1. Blocks already imported on `main`; off-the-pin's step 1 proved they hold at npm beta.88.
2. New imports (`toCli`, `toMcp`, `ExternalSystem`, possibly `Policy`), after checking that each exists with the same signature in npm beta.88.

What is not safe: the ontology, `Mention` (`.claude/agents/domain.md` says it needs `@alchemy.run/ai`, which is not installed), and any `pkg.alchemy.run` build.

### 4.6 Standards and laws the folder structure breaks as written

| Law or standard | Breach in 02 | Source |
|---|---|---|
| block-files | Each command and event is its own file under the module's `commands/` and `events/`, and exports `Command` with `decide` or `Event` with `evolve`, read as a namespace. 02 follows the folder half. The journal's `DomainEvent.union.ts` would be a union of events the model already derives, and `KnowledgeJournal.port.ts` has no block to sit beside. | `docs/laws.md:919-955` |
| The kinds registry, enforced by laws | Ids as `.value.ts` instead of `.id.ts`; storage records as `.value.ts`; no `.decision.ts` for a two-aggregate change; no `.memory.ts` twin for each `.port.ts` (the catalog pairs them) | `Kinds.schema.ts`, `docs/map.md` |
| boundaries | 02 line 60 imports a `.query` path the export map has no pattern for. The domain must not import host code, so the documents' "host supplies the transaction" port is fine, but only if it is not needed (F3). | `docs/laws.md:958-977` |
| literal-case | Reusing upstream `OffsetUnit` as is would bring in lowercase-hyphen literals | `docs/laws.md` (literal-case) |
| collections | Any `Map` or `Set` in state (support-set membership, pending proposals) must be `HashMap` or `HashSet`; `WeakMap` stays only where an entry dies with its key (upstream `VerifiedTextAnchor`'s use is allowed) | `packages/tooling/tool/cli/src/commands/Laws/Collections.check.ts:26` |
| module-folders | Does not apply to a domain package. It covers web, review and app `src/web` only, so 02's folders are legal. | `docs/laws.md:848-860` |
| new-packages | Respected (F6) | `docs/standards/new-packages.md` |
| schema-first SF rules | Not checkable without code. The sketches in §5 use opaque classes and `LiteralKit`. | `docs/standards/schema-first.md` |

## 5. The design I would build

### 5.1 Modules and files (goal one)

| Folder | Files | Block |
|---|---|---|
| `src/` | `Knowledge.model.ts`, `Knowledge.handlers.ts`, `Knowledge.ports.ts`, `Knowledge.api.ts`, `Knowledge.memory.ts` | Model, handlers, port check, Api, in-memory host |
| `src/values/` | `ScopeId.id.ts`, `ProposalId.id.ts`, `WorkItemRef.value.ts`, `BlockerState.value.ts`, `EvidenceRef.value.ts`, `Effective.value.ts` | ids and values |
| `src/Actor/` | `Actor.context.ts`, `Session.middleware.ts` | RequestContext and Middleware, copied from the catalog |
| `src/WorkItem/` | `WorkItem.aggregate.ts`, `WorkItem.state.ts`, `WorkItem.rejection.ts`, `AsOf.rules.ts`, `Separation.rules.ts` | the aggregate, its rejections, and pure rules |
| `src/WorkItem/commands/` | `SubmitProposal.command.ts`, `AcceptProposal.command.ts`, `RejectProposal.command.ts`, `WithdrawPublication.command.ts` | commands |
| `src/WorkItem/events/` | `ProposalSubmitted.event.ts`, `ProposalAccepted.event.ts`, `PublicationVersionPublished.event.ts`, `ProposalRejected.event.ts`, `PublicationWithdrawn.event.ts` | the documents' five events, unchanged |
| `src/WorkItem/` | `WorkItemHistory.view.ts`, `GetWorkItemHistory.query.ts` | the view of one item, read with `atLeast` |
| `src/Blockers/` | `OpenBlockers.projection.ts`, `BlockerRows.port.ts`, `BlockerRows.memory.ts`, `ListOpenBlockers.query.ts` | the pulse's read model |
| `src/Evidence/` | `GitHubEvidence.external.ts` | the evidence fetch at a SHA, with a digest check |
| `test/` | `Knowledge.story.test.ts` (T-17 and more), `Knowledge.prove.test.ts`, `Knowledge.verify.test.ts`, `AsOf.property.test.ts`, `Knowledge.api.test.ts`, `Knowledge.lock.json` | proofs |

### 5.2 Schema sketches (unchecked: not type-checked, and Effect v4 names to verify against `.repos/effect`)

```ts
// UNCHECKED sketch. Verify every S.* name against Effect 4.2.1 before use.
import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema"

// values/WorkItemRef.value.ts: the repository's own names for work
export const WorkItemRef = S.Union([
  S.TemplateLiteral(["goals/", S.String, "#", S.Number]), // goals/<slug>#<step>, as in decides:
  S.TemplateLiteral(["pr/", S.Number]),
  S.TemplateLiteral(["fixture/", S.String])               // T-17 and other fixtures
])

// values/BlockerState.value.ts
export const BlockerState = LiteralKit(["Blocked", "Cleared"])

// values/EvidenceRef.value.ts: what a claim rests on, bound to an exact revision
export class GitRange extends S.Class<GitRange>("GitRange")({
  _tag: S.tag("GitRange"),
  repo: S.String, commit: S.String /* 40-hex check */, path: S.String,
  lines: S.Struct({ start: S.Int, end: S.Int }), digest: S.String /* sha256 of the bytes */
}) {}
export class PullRequestAt extends S.Class<PullRequestAt>("PullRequestAt")({
  _tag: S.tag("PullRequestAt"), repo: S.String, number: S.Int, headSha: S.String
}) {}
export class CheckRunRef extends S.Class<CheckRunRef>("CheckRunRef")({
  _tag: S.tag("CheckRunRef"), repo: S.String, runId: S.Int
}) {}
export const EvidenceRef = S.Union([GitRange, PullRequestAt, CheckRunRef])

// WorkItem/commands/SubmitProposal.command.ts (Command input)
export class SubmitProposalInput extends S.Class<SubmitProposalInput>("SubmitProposalInput")({
  proposalId: S.String,             // ProposalId.id.ts
  proposer: S.String,               // memberId, in the input so a commandId resend is per actor (F4)
  state: BlockerState,
  validFrom: S.DateTimeUtc,         // effective time; recorded time is envelope.at
  basePublicationRevision: S.Int,   // 0 when nothing is published
  evidence: S.NonEmptyArray(EvidenceRef),
  wording: S.String
}) {}

// WorkItem/WorkItem.state.ts
export class PublishedVersion extends S.Class<PublishedVersion>("PublishedVersion")({
  revision: S.Int, proposalId: S.String, state: BlockerState,
  validFrom: S.DateTimeUtc, recordedAt: S.DateTimeUtc, acceptedBy: S.String
}) {}
export class WorkItemState extends S.Class<WorkItemState>("WorkItemState")({
  pending: S.Array(SubmitProposalInput),  // deduped on submit; HashMap if keyed access is needed
  versions: S.Array(PublishedVersion),    // head = last; revision = length
  withdrawn: S.Boolean
}) {}

// WorkItem/WorkItem.rejection.ts
// NotPending | StaleBase { head } | AgentMayNotDecide | Withdrawn | EvidenceUnverified | DuplicateProposal
```

`AcceptProposal.decide`, written in prose:

1. Refuse when the actor has `agent` set (`Separation.rules.ts`).
2. Refuse when the item is withdrawn.
3. Find the pending proposal, or refuse `NotPending`.
4. Refuse `StaleBase` unless `basePublicationRevision` equals the number of versions.
5. Emit `ProposalAccepted` and `PublicationVersionPublished { revision: n + 1, validFrom, recordedAt: envelope.at }`.

The `PublicationVersionPublished` event's `evolve` must take `recordedAt` from the envelope, not from the input, or the "recorded" coordinate becomes a client's claim. Checking that the envelope is reachable in `evolve` is the first unknown for goal one (§8, What I could not do).

`AsOf.rules.ts` is a pure function, `(versions, withdrawn, knownAt, validAt) => Option<BlockerState>`:

1. If withdrawn, return None.
2. Let `known` be the versions with `recordedAt <= knownAt`.
3. Take, in `known`, the version recorded last whose `validFrom <= validAt`. A later-recorded version supersedes an earlier one for every valid time at or after its own `validFrom`.

The T-17 fixture becomes four stories:

| Known at | Valid at | Expected |
|---|---|---|
| 1 Dec, end of day | 2 Dec 12:00 | Blocked: Cleared was not yet known |
| 3 Dec, after accept | 2 Dec 12:00 | Cleared |
| 3 Dec | 2 Dec 09:00 | Blocked: before Cleared's effective time |
| 4 Dec, after withdrawal | any | nothing |

### 5.3 Flows

```mermaid
sequenceDiagram
  participant A as Agent session (CLI, propose scope)
  participant M as apps/model Worker
  participant W as WorkItem DO (scope, goals/x#3)
  participant P as OpenBlockers projection (D1)
  participant B as Benjamin (CLI or apps/knowledge)
  A->>M: SubmitProposal (commandId, actor.agent set)
  M->>W: send: decide + evidence verified by GitHubEvidence.external
  W-->>M: receipt (events, state, receipt, outbox: one DO transaction)
  W--)P: ProposalSubmitted (at-least-once, per-key position)
  B->>M: AcceptProposal (actor.agent unset)
  M->>W: send: Separation + StaleBase checks
  W-->>M: receipt: ProposalAccepted + PublicationVersionPublished, same stream, same commit
  W--)P: events, then the pulse row updates
  B->>M: GetWorkItemHistory atLeast {stream, version}
  M-->>B: versions with recordedAt and validFrom
```

```mermaid
flowchart LR
  subgraph goal1[goal 1: packages/knowledge/domain]
    V[values and ids] --> E[events] --> C[commands and rejections] --> AG[WorkItem.aggregate]
    AG --> VW[WorkItemHistory.view] --> Q[queries]
    AG --> PR[OpenBlockers.projection]
    R[AsOf.rules / Separation.rules] --> C
  end
  subgraph goal2[goal 2: packages/knowledge/host + access]
    H[Knowledge.host.ts in apps/model] --> CLI[Knowledge.cli.ts via toCli]
    H --> MCP[Knowledge.mcp.ts via toMcp, reads]
    H --> GH[GitHubEvidence adapter]
    ACC[propose scope on device grant] --> MW[session middleware: Actor with AgentRun]
  end
  subgraph goal3[goal 3: apps/knowledge]
    UI[review queue + pulse] --> SB[service binding to MODEL]
  end
  goal1 --> goal2 --> goal3
```

## 6. Build and vendor before the core, and the test-first order

### 6.1 What each of the first three goals needs

| Goal | Here (exists) | Here (new) | beep-effect | knowledge-substrate ports |
|---|---|---|---|---|
| 1 | `@alchemy.run/domain` at the pin, `effect` 4.2.1, `@beep/identity`, `@beep/schema` (`LiteralKit`), `@inventory/kernel` (`AgentRun`, `Role`), the catalog's `Actor/` pair as the model to copy | `packages/knowledge/domain` from the generator | none | none |
| 2 | `apps/model` (`Models.host.ts`, `Session.layer.ts`, `Retention.data.ts`), `packages/access` (device grant, key rules), the D1 database | `packages/knowledge/host`; a propose scope in access; the new Alchemy imports `toCli`, `toMcp`, `ExternalSystem`, each checked against npm beta.88 | none | none |
| 3 | `@inventory/ui`, `packages/infra/src/Inventory.stack.ts`, `docs/releasing.md` | `apps/knowledge`, its Worker in the stack, the release document's second app | none | none |
| Later, when the ports merge | | | `@beep/epistemics` (`claimsAt`, `Admission`), `@beep/text` (`VerifiedTextAnchor`) through `modeling-ports` and #1509 | waves A onward |

Nothing has to be vendored before the core. Order matters only on two points:

- the propose scope in `packages/access` lands before goal 2's staging proof;
- goal 2's new Alchemy imports are listed in `alchemy-off-the-pin`'s PLAN, so its later steps re-read the ceiling with them in it.

### 6.2 Test-first order for goal one, file by file in this repository's kinds

Each step writes the test first, sees it fail on hosted CI or in the story harness, then writes the file. Local checks are off on this machine (memory `no-local-tests-dankstation`), so "fail" means a CI run.

1. `test/Identity.test.ts` (generated) passes, followed by `src/values/ScopeId.id.ts` and `ProposalId.id.ts`.
2. `test/AsOf.property.test.ts`, then `src/values/{WorkItemRef,BlockerState,Effective,EvidenceRef}.value.ts` and `src/WorkItem/AsOf.rules.ts`. The four T-17 clock cases come first, as property examples.
3. `src/WorkItem/events/*.event.ts`, the five events, each with `evolve`, and `WorkItem.state.ts`. The tests are evolve-only stories: events in, state out.
4. `src/Actor/Actor.context.ts` and `Session.middleware.ts`, copied from the catalog. `test/Separation.property.test.ts`, then `src/WorkItem/Separation.rules.ts`.
5. `src/WorkItem/WorkItem.rejection.ts`, then `commands/SubmitProposal.command.ts`. Its stories: submit; duplicate; evidence that does not verify, against the `.memory.ts` twin of the evidence external.
6. `commands/AcceptProposal.command.ts` and `RejectProposal.command.ts`. Their stories: accept; stale base; agent refused; two concurrent accepts where one wins and one gets `StaleBase`; resend under the same `commandId` returns the same receipt; a different actor under the same `commandId` is refused or namespaced (F4).
7. `commands/WithdrawPublication.command.ts`. Stories: withdraw; agent refused; reads return nothing.
8. `WorkItem.aggregate.ts`, then `Knowledge.model.ts`, `Knowledge.ports.ts`, `Knowledge.handlers.ts` and `Knowledge.memory.ts`. `test/Knowledge.story.test.ts` runs the whole T-17 fixture through the in-memory host.
9. `WorkItemHistory.view.ts`, `GetWorkItemHistory.query.ts`, `Blockers/OpenBlockers.projection.ts`, `BlockerRows.port.ts` with its `.memory.ts` twin, and `ListOpenBlockers.query.ts`. Stories read after write with `atLeast`.
10. `Knowledge.api.ts` and `test/Knowledge.api.test.ts`: the Api in process, the surface goal 2 projects to the CLI and MCP.
11. `test/Knowledge.prove.test.ts`: at most one head per item; accept only at the head's revision; no agent decision. Then `Knowledge.verify.test.ts` and `Knowledge.lock.json`.

## 7. Claims

1. `@alchemy.run/domain` is installed at version 2.0.0-beta.88. Source: `node_modules/@alchemy.run/domain/package.json:3`. Confidence: high.
2. The catalog domain depends on `@alchemy.run/domain` `2.0.0-beta.88-bd9d55b`, the vendored pin. Source: `packages/catalog/domain/package.json`. Confidence: high.
3. An aggregate's event envelope carries `id, stream, seq, at, commandId, correlationId`, and no scope-wide position. Source: `src/Aggregate.ts:57-73`. Confidence: high.
4. A resend with the same `commandId` returns the original receipt. Source: `src/Aggregate.ts:252-258`. Confidence: high.
5. Reusing a `commandId` with different input fails with `CommandIdReused`. Source: `src/Command.ts:94`. Confidence: high.
6. The reuse check fingerprints the encoded command only, not the request context. Source: `src/Platform.ts:418`. Confidence: medium.
7. Each aggregate instance is one Durable Object that commits events, state, receipt and outbox in one transaction. Source: `skills/alchemy-domain/references/hosting.md`. Confidence: high.
8. A Decision's primary is the first instance the command reads, in stream order. Source: `src/TwoPhase.ts:5-6`. Confidence: high.
9. A command a Decision implements cannot be scheduled and has no `predict`. Source: alchemy.run/domain/decision. Confidence: high.
10. A Decision waits about 13 s when its primary is unreachable, and a Decision that loses a race fails after about 20 s. Source: alchemy.run/domain/decision. Confidence: medium.
11. A View read can wait for a given stream version with `atLeast` and fails with `ConsistencyTimeout`. Source: `src/View.ts:31-40` and `:335-338`. Confidence: high.
12. A projection carries a `version` used for replay and backfill. Source: `src/Projection.ts:106`. Confidence: high.
13. `toToolkit` and `toMcp` are exported from `src/Ai.ts` at lines 137 and 224. Source: `src/Ai.ts`. Confidence: high.
14. `toCli` is exported from `src/Cli.ts:486`. Source: `src/Cli.ts`. Confidence: high.
15. `Prove` uses `z3-solver`, loaded only when it runs. Source: `src/Prove.ts:7`. Confidence: high.
16. No package or app on `main` imports `toMcp`, `toCli`, `toToolkit`, `Rewrite`, `Vault` or `ExternalSystem`. Source: `rg` over `packages/` and `apps/`. Confidence: medium.
17. The library's local-first model has the server decide and the client record intents. Source: alchemy.run/domain/local-first. Confidence: high.
18. `apps/model` keeps command receipts forever. Source: `apps/model/src/Retention.data.ts`. Confidence: high.
19. The catalog's `Actor` carries `memberId`, `role` and an optional `agent: AgentRun`. Source: `packages/catalog/domain/src/Actor/Actor.context.ts`. Confidence: high.
20. The catalog provides `CurrentActor` through an `RpcMiddleware` named `Session`. Source: `packages/catalog/domain/src/Actor/Session.middleware.ts:24`. Confidence: high.
21. The kernel's `AgentRun` has `agent` and `maxRole`. Source: `packages/kernel/src/AgentRun.schema.ts:24`. Confidence: high.
22. `Role` is `LiteralKit(["viewer","editor","admin"])`. Source: `packages/kernel/src/Role.schema.ts:28`. Confidence: high.
23. The device grant is bound to the same read-only items scope as MCP. Source: `packages/access/host/src/DeviceGrant.config.ts`. Confidence: high.
24. `create-package` offers the layers `contract, domain, host, web, review, library`. Source: `CreatePackage.schema.ts:62`. Confidence: high.
25. A context-domain package starts with eight files and runtime dependencies `@beep/identity` and `effect`. Source: `CreatePackage.data.ts:108,253,369,496`. Confidence: high.
26. The catalog has the layers contract, domain, host and web. Source: `ls packages/catalog`. Confidence: high.
27. The catalog domain's ids are `.id.ts` files under `values/`. Source: `packages/catalog/domain/src/values/{ImportKey,RowKey}.id.ts`. Confidence: high.
28. The catalog domain's export map has no `./*.query` pattern. Source: `packages/catalog/domain/package.json`. Confidence: medium.
29. The block-files law puts each command and event in its own file under `commands/` and `events/`. Source: `docs/laws.md:919-955`. Confidence: high.
30. The module-folders law applies to web, review and app `src/web`, not to domain packages. Source: `docs/laws.md:848-860`. Confidence: high.
31. The collections law allows `WeakMap` and `WeakSet` only where an entry must go with its key. Source: `Collections.check.ts:26`. Confidence: high.
32. `goals/agent-record`, `agent-briefings`, `agent-outcomes` and `documents-graph` are `status: done`. Source: `goals/*/SPEC.md`. Confidence: high.
33. `goals/knowledge-substrate-ports` is not on `main`. It is on `origin/knowledge-substrate-ports/packet` at 8efb715687. Source: `git show`. Confidence: high.
34. The knowledge-substrate-ports SPEC plans 36 packages in six waves. Source: that SPEC on the branch. Confidence: high.
35. Upstream `ClaimId` is a SHA-256 content hash, and `Stance` is `verbatim / proposed / admitted`. Source: beep-effect `packages/foundation/modeling/epistemics/src/ClaimCore.schema.ts`. Confidence: high.
36. Upstream `OffsetUnit` has three lowercase-hyphen literals. Source: beep-effect `packages/foundation/modeling/text/src/OffsetUnit.ts`. Confidence: high.
37. `alchemy-off-the-pin` step 1 found npm beta.88 holds all 208 imported blocks. Source: `goals/alchemy-off-the-pin/history/2026-12-05-step-1-npm-ceiling.md`. Confidence: high.
38. npm's latest `@alchemy.run/domain` is 2.0.0-beta.88, published 3 December 2026. Source: registry.npmjs.org/@alchemy.run/domain. Confidence: high.
39. Upstream Alchemy PR #3873 (ontology) is still a draft, with head 62821d8 on 7 December 2026. Source: github.com/alchemy-run/alchemy/pull/3873. Confidence: medium.
40. The ontology experiment merged into `scratchpad/experiments/ontology/` by #1392 as 79668c14d. Source: `git log`. Confidence: high.
41. The scratchpad workspace depends on `pkg.alchemy.run` PR-3873 builds. Source: `scratchpad/package.json`. Confidence: high.
42. alchemy-domain decisions 50 (MCP reads only) and 51 (MCP callers) are open. Source: `explorations/alchemy-domain/DECISIONS.md`. Confidence: high.
43. VibeMemBench (arXiv 2609.23570) reports eleven of twelve solver and system pairings failing to beat the matched memory-off baseline. Source: arxiv.org/abs/2609.23570. Confidence: high.
44. PULSE (arXiv 2611.28374) has 1,573 questions over 30 project histories. Source: arxiv.org/abs/2611.28374. Confidence: high.
45. MemDev-Bench is arXiv 2610.27524. Source: 07 line 81. Confidence: low; unverified.
46. The packet's documents read target `main` 585c002b65, not the current `main`. Source: 02 line 20. Confidence: high.

## 8. Needs Benjamin

**Q1. Where does the knowledge model run?**
1. **In `apps/model`, as a fourth model beside Usage, Usernames and Catalog (recommended).** It reuses the session lookup, the D1 database, receipts kept forever and decision 29's two Workers, and goal 2 adds no Worker.
2. A model Worker of its own (`apps/knowledge-model`). This isolates deploys, but means a third Worker, its own session wiring and a stack change in goal 2.
3. Inside the `apps/knowledge` Worker. This merges the screens and the model, against the two-Worker split.

**Q2. What is the consistency boundary of an acceptance?**
1. **One `WorkItem` aggregate per (scope, item) (recommended).** Acceptance is one command with no two-phase commit, and it keeps `predict` and scheduling. It matches "one publication head per work item".
2. Proposal and Publication aggregates with a `Domain.Decision`, the documents' shape. This costs a two-phase commit, no `predict`, and the timeouts in claim 10.

**Q3. May Benjamin accept a proposal he submitted himself, with no agent in it?**
1. **Yes, recorded as self-accepted (recommended).** With one human, any other rule blocks his own findings.
2. No; it waits for a second principal. This proves separation, but nothing he writes is ever published in the pilot.
3. Yes, only through the app with an explicit confirmation.

**Q4. How do agents write proposals?**
1. **Through the CLI, with a propose scope on the device grant; MCP stays read only (recommended).** This honours alchemy-domain decision 50's open recommendation, "Reads only".
2. A propose tool on the MCP server. This answers decision 50 against its recommendation.
3. A personal API key with a propose role. Keys carry role ceilings, but they are long-lived secrets on an agent's machine.

**What I could not do**

- I ran no check, test or type check (the brief forbids them, and local checks are off on this machine). None of the §5 schema sketches has been type-checked against Effect 4.2.1.
- I did not confirm that an event's `evolve` can read the envelope's `at`. §5.2 relies on it for `recordedAt`. If it cannot, `recordedAt` has to come from the handler, which reads the clock.
- I did not open MemDev-Bench (arXiv 2610.27524), the SPACE paper, or other arXiv identifiers in the seed beyond VibeMemBench and PULSE.
- The `agent-briefings` MCP server failed to connect, so I read goal files from disk instead.
- I did not read every part of the seed document. I read Part II's census and the sections the twelve documents cite.
- I did not settle `apps/knowledge`'s hostname or cookie scope. `docs/releasing.md` assumes one app version, and goal 3 must change that.
- The two-phase commit timings in claim 10 come from Alchemy's documentation page, not from code I traced.
- Nothing needs Benjamin beyond Q1 to Q4.

---
type: Capture
title: "Architecture reference, federated agent knowledge"
description: "Authority, state, projections, permissions and recovery, copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Architectural reference document · Federated agent knowledge

**Design status:** Proposed reference architecture for `inventory-import`. The pilot helps a person or coding agent answer “Was this work item blocked, what did we know then, and can I see why?” with evidence. Implementation and qualification are future work.

## 1. System boundary and decision

The research seed brings together Evidence, Witness, memory, context assembly, provenance, and feedback. The transcript adds private workspaces, team publication, organizational rollups, Obsidian editing, offline use, and background consolidation. Keep those as system capabilities with different authorities and lifetimes. Implement the first slice inside **one proposed bounded context**, `@inventory/knowledge-domain` at `packages/knowledge/domain`. Proposed ownership sits with the inventory-import maintainers. Confirm the path, package conventions, and callable interfaces in the checkout before creating it.

| Concern | Pilot | Expansion condition |
| --- | --- | --- |
| Private workspace | Local private capture, one deterministic work-item source, exact source revision and span, explicit proposal | Add source adapters when they can reproduce revisions, map upstream access and removals, and recover from missed changes |
| Team publication | One shared authority, one team scope, human review, two work-item states, two time coordinates | Add another team only after a cross-scope denial suite and recovery drill pass |
| Knowledge access | Scoped history, open blockers, authorized evidence, plus minimal read-only Markdown and JSON-LD renderings of the same permitted result | Add editable Obsidian round-tripping, expanded PROV-O coverage, lexical search or embeddings when a named consumer needs them and a tested policy protects the output |
| Organization pulse | Example aggregation over a single pilot scope | Publish a separately approved organizational product with a documented audience, coverage, and privacy policy |
| Agent participation | Read tools and explicit proposals attributed to a resolved actor | Background extraction may submit proposals after measured quality and reviewer capacity justify it. Each new write capability needs an authorized principal |

The full system permits a person to retain a private note, submit a precise claim to a team, and authorize a separate release to a broader audience. Organizational release requires its own authority and audience. An organization can aggregate team publications without ingesting personal transcripts. This distinction keeps the human operating model visible when storage or transport changes.

## 2. Evidence and decisions

**Established findings from the sources.** The transcript explicitly identifies Markdown and JSON-LD as projections of event-sourced state. Obsidian stores plaintext files on the local filesystem and its Sync feature can automatically merge Markdown from multiple devices. Event consumers may see duplicates. Some event-driven projections exhibit lag. Authorization decisions can require a revision floor when relationships change. DuckDB treats untrusted SQL as executable code and recommends operating-system isolation for it. These findings describe properties of the inputs and tools. See the supplied *Agent Knowledge Vault*, “The Write Side” and “Making Obsidian Writable.” [Obsidian storage](https://obsidian.md/help/data-storage) · [Obsidian conflicts](https://obsidian.md/help/Obsidian%2BSync/Troubleshoot%2BObsidian%2BSync) · [Event sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing) · [Authorization consistency](https://authzed.com/docs/spicedb/concepts/consistency) · [DuckDB security](https://duckdb.org/security)

**Proposed choices and tradeoffs.**

| Decision | Benefit | Cost, fallback or reversal trigger |
| --- | --- | --- |
| Use a single authoritative transaction for shared decisions, the event, receipt, outbox, and affected revisions | Gives competing reviewers one answer and makes failed-response retries safe | Requires co-location or a transactional boundary covering those records. If proposed adapters split them across stores/actors, keep publication behind one owner and colocate the write records before proceeding |
| Reuse the existing Witness/DuckDB and briefing surfaces where the checkout confirms a suitable, scope-safe read adapter | Preserves the repo's local workflow and provides a measurable baseline | A snapshot can lag. Carry its checkpoint in each response. Choose an alternate adapter if revoked data cannot be excluded on every read |
| Consider an embedded SQLite queue for offline personal actions | No standing local database service, short atomic queue writes, inspectable failed commands | WAL permits one writer at a time. A short transaction and bounded queue suffice for a pilot. Contention/latency measurements can justify a queue redesign. [SQLite WAL](https://sqlite.org/wal.html) |
| Keep a narrow operational schema and deterministic exact lookups first | A reviewer can check a complete history and its source without a language model or reasoner | Unstructured discovery remains a later measured retrieval experiment |
| Keep authorization and source retention explicit domain/adaptor responsibilities | Supports several projection formats with the same decisions | Every new index, cache, export, and recovery route increases verification work |
| Bound adoption of Alchemy/Effect, RDF engines, workflow platforms and cloud stores to specific interfaces | Allows an existing supported adapter to win on operational fit | A documented or proposed runtime feature requires verification against the repo pin and the same acceptance tests. Cloud procurement, subscriptions and a standing local server are unnecessary for the pilot design |

## 3. Components, ownership and deployment

```mermaid
flowchart TD
    S["Versioned source"] --> E["Evidence store"]
    P["Person or delegated agent"] --> I["Local capture and intent queue"]
    I --> A["Shared command authority"]
    E --> A
    A --> J["Journal, heads, receipt and outbox"]
    J --> R["Authorized read projection"]
    R --> G["Three named read operations"]
    G --> V["Human and agent clients"]
    E --> G
```

The edge box owns the person's working material, cached permitted content, and queued *intent*. The authoritative writer owns shared decisions, serialization, trusted record time and access checks. The evidence store owns revisioned payloads and their current availability. The projector owns replaceable indexes and replay positions. The read gateway owns principal resolution, current read authorization, safe rendering, and dereference. A reference from the journal to evidence conveys identity only. Cross these boundaries with scoped identifiers and authenticated calls.

A single laptop may host these roles as libraries in one process with local durable files for the pilot. Use a second principal to exercise permissions even on one machine. For real team sharing, deploy one reachable shared authority and keep each device's local queue/review view private. A Worker owned per team scope or a transactional server database can host the shared boundary if it can allocate ordered scope positions and commit both affected logical streams atomically. Per-item writers need additional coordination to satisfy that scope-wide ordering contract. Retain a portable, versioned export and recovery drill before adopting managed storage. DuckDB/Parquet snapshots remain disposable read products. Deploy backpressure and retry on the outbox separately from command acknowledgment.

## 4. Records and source-of-truth rules

| Record | Responsibility and invariant |
| --- | --- |
| `Scope`, `Actor` | Scope defines the tenant/team boundary and audience. Resolve the actor and delegated capabilities at the trusted boundary. Human, agent and service identities are distinct. Do not accept an editor filename, actor label, or YAML property as proof of identity |
| `WorkItem` | Scope-bound stable identity. A source alias, natural-language name or identical digest may suggest a match. Both sides of any relation must satisfy the scope contract |
| `SourceRevision`, `EvidenceSpan` | Resolve an immutable source version and a locator in a declared coordinate system. Preserve original source material under its retention policy. Validate length and boundary against that revision, and associate normalized text with its mapping when transforms change offsets |
| `SupportSet` and members | Express which evidence jointly supports a proposal. Preserve the specific membership/revision accepted. A restricted member cannot silently disappear while its original claim remains described as verified |
| `Proposal` | Immutable content binds work item, operational value, effective time, scope, and support. Lifecycle is Pending, Accepted or Rejected. Revision after submission requires a new proposal, so rewording cannot inherit a prior review |
| `Decision` | Captures who accepted or rejected, under which scope and expected revision, when the authority committed, with auditable reason/reference. An agent's generated sentence cannot act as a decision |
| `Publication`, `PublicationVersion` | Publication is the shared identity and lifecycle. Each accepted version binds its content, effective time and one or more independently sufficient support sets through the frozen proposal. A correction creates a new version. Withdrawn publication visibility is independent of its work item's Blocked/Cleared state |
| `DomainEvent`, `CommandReceipt`, `OutboxEntry` | Ordered accepted facts, original command outcome for safe retries, and durable intent to notify projections. Use opaque record references in log envelopes. Keep sensitive source text and unnecessary actor details out of freely replicated metadata |
| `ProjectionCheckpoint` | Store the applied stream position or vector of positions, projection/schema version, and index generation. Maintain the associated authorization generation where relevant. The read gateway checks authorization independently |

Scope is explicit on logical objects, foreign references, constraint keys, cache keys, and output fields that can carry restricted text. A join must match the scoped key even if IDs happen to be globally unique. Use the authority's sequence for aggregate order. UUIDv7 embeds a clock, which does not convey causal order between devices. Capture separately when the claim was effective, when the source mentioned it if known, and when the publication committed. A historical query exposes effective time and committed knowledge time as two independent inputs. [RFC 9562 §5.7](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.7)

## 5. Command and read paths

1. A connector registers a source revision that the enrolling principal was allowed to capture. The source adapter defines revision identity, synchronization cursor, location units and removal semantics. Verify durable availability before creating a reference visible to the next stage. Reconcile orphaned staged blobs after a crash. Advance a source cursor only after the corresponding local records are durable.
2. `SubmitProposal` creates a Pending proposal for a work item against the referenced source material. Obtain the actor from the execution context. Validate the target scope, declared evidence bounds and nonempty Released support sets. The team submission carries no private source IDs or metadata. Private lineage remains inside the originating boundary. Preserve a reviewable diff between the proposed assertion and its cited spans.
3. `AcceptProposal` and `RejectProposal` apply to Pending proposals. Verify authority for the audience and exact proposal content. Check `expectedRevision` for the target aggregate. Acceptance also checks `basePublicationRevision` against the real publication head, using an explicit absent-head convention on first publication. Acceptance commits the decision, publication version and relevant state changes atomically. A rejection leaves existing publications intact. A stale base requires reviewing the changed publication before submitting and reviewing a newly based proposal. The old pending candidate remains immutable.
4. `WithdrawPublication` marks the publication withdrawn under an authorized principal and expected head revision. The default read path withholds the publication, including its historical versions. Withdrawal is terminal for this publication in the pilot. No later retry, correction, replay, or restored snapshot can reactivate it. Fresh publication after withdrawal would require a future explicit domain rule. The item’s operational state, revocation of one principal’s grant and physical source erasure each have their own semantics.
5. All four commands use a stable command ID and canonical request digest, including scope, expected revision and immutable input. Bind the receipt lookup to the authenticated principal/scope and enforce current rights before revealing a result. Reusing the ID with identical content returns the original permitted outcome. Reusing it with different content is rejected. Commit events, affected heads, receipt and outbox entry in one transaction. The authority returns the committed position from which the client can request a read at least that fresh. While the projection is behind, the client can wait for a bounded interval or display an explicit pending-refresh result.
6. Emit `ProposalSubmitted` on submission, `ProposalRejected` on rejection, and `PublicationWithdrawn` on withdrawal. Acceptance emits both `ProposalAccepted` and `PublicationVersionPublished` in the same transaction. Mark the commit boundary in the outbox so a team read can expose both effects together.
7. Project at least once. Use stream-position fencing and deduplication, handle gaps by resuming from the last contiguous checkpoint, and commit projection output with its checkpoint or stage an entire generation before an atomic pointer switch. Only advance the serving watermark at a completed command commit, including both acceptance events. Stop a projection on an unsupported event version. Replaying a recorded extraction uses the recorded output. Re-extraction with a new model is a new proposal with new evidence about how it was produced.

| Read | Contract |
| --- | --- |
| `GetWorkItemHistory` | Input the scoped work item and optional effective/known times. Select only accepted versions available at the requested knowledge time, apply effective-time semantics, then enforce current grants, allowable purpose and current publication disposition before returning fields. Expose freshness and uncertainty if authorized evidence is insufficient |
| `ListOpenBlockers` | Count/list distinct authorized work items with an eligible Blocked state for the selected slice. Include scope, time window and checkpoint. Absence of a row cannot prove resolution, particularly during outages or after withdrawals |
| `OpenEvidence` | Resolve the scoped revision/span and check its source's current permission, retention and continued availability. Return the authorized exact excerpt with source identifier/revision/locator, or a non-disclosing unavailable result. Enforce scope at the evidence store as well as the gateway |

Use the same policy for direct SQL/graph views, exported snippets, citations, graph labels, aggregates and cache hits. Start with named parameterized read operations. Raw SQL offered to agents would require a separate operating-system-isolated process supplied solely with an authorized snapshot and bounded resources. [DuckDB security model](https://duckdb.org/security)

## 6. One correction across two clocks

**T-17 fixture.** An authorized reviewer accepts Blocked on December 1, effective December 1. On December 3 the reviewer accepts a correction to Cleared with an effective date of December 2. In the fixture, “known December 3” means after the December 3 commit. The test harness uses unambiguous instants internally.

| Effective date | Known date | Result under current grants and active publication |
| --- | --- | --- |
| Dec 1 | Dec 1, after initial commit | Blocked, with first decision and the authorized supporting revision |
| Dec 2 | Dec 2 | Blocked. The correction enters accepted history on Dec 3 |
| Dec 2 | Dec 3, after the correction | Cleared, with the correction and its supporting revision |
| Dec 1 | Dec 3, after the correction | Blocked. The correction takes effect on Dec 2 |

After current withdrawal, default reads with any of these historic coordinates withhold the publication. A restricted audit operation, if adopted, needs a separate purpose, permission, and exposure contract. Removing source access or a connector becoming unavailable never manufactures a Cleared event. If the effective version lacks currently authorized sufficient support, suppress it or return a neutral coverage limitation under the disclosure policy. Never substitute an older readable version as the current truth.

## 7. Outages, privacy and recovery

- **Offline editing.** Display personal capture immediately. A queued team intent is visibly pending until committed by the shared authority. On reconnect, check source rights, delegated authority, payload digest and both relevant revisions again. On conflict preserve the user's draft and show an authorized diff. An expired or rejected intent has no shared effect. A projected Markdown edit can stage a proposal. Ratification uses an authenticated action bound to those bytes.
- **Revocation and derivations.** Check read permission against a policy revision at least as fresh as the relevant grant/revocation and invalidate affected caches. Default visibility for jointly required evidence is the intersection of allowed audiences. If an independent, separately vetted support set suffices and the exact existing wording remains released for this reader, serve it with freshly selected permitted citations. A wording or audience change requires a new reviewed proposal. An authorized editor can intentionally release a separately reviewed aggregate. Restrict raw titles, counts, snippets and provenance edges as well as bodies. A per-source index filter alone leaves output paths unprotected. [Consistency example](https://authzed.com/docs/spicedb/concepts/consistency)
- **Offline retention classes.** Personal or explicitly exportable material may be cached. Restricted material requiring immediate control stays online. Access leases bound future cooperative client behavior. They cannot claw back plaintext already copied. Historical time travel always applies today's read policy. Use opaque identifiers for externally visible evidence. Keep hashes and private-to-public mappings scoped, since shared byte identity can reveal equality.
- **Erasure and restores.** Deny further serving first. Record a scoped non-content removal marker and trace dependencies across blobs, canonical text, embeddings, summaries, search segments, caches, exports, backups and devices. Purge or re-derive affected products, collect status per destination, and track inaccessible or unmanaged copies as such. A tombstone blocks serving. Physical destruction or cryptographic erasure needs separate evidence, including coverage of keys, plaintext and backup policy. Before serving a restored snapshot, apply the current removal ledger and grants, redrive affected projections and verify access against the live policy epoch. [Event-store retention guidance](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing) · [NIST sanitization guidance](https://csrc.nist.gov/pubs/sp/800/88/r2/final)
- **Missed source updates.** Surface last successful source update, error and affected coverage. A full reconciliation after cursor loss rechecks access and withdrawals before publication. For example, Gmail explicitly requires a full sync if a requested history ID has expired. [Gmail synchronization](https://developers.google.com/workspace/gmail/api/guides/sync)
- **Lost projector or stale schema.** Build a new projection generation against immutable, retained inputs and recorded extraction results. Compare eligible histories, counts, source availability and authorization fixtures, catch up to the serving watermark, then switch atomically. Keep the previous safe generation only for its permitted retention period. Do not roll back across a revocation without replaying current policy.
- **Operational reporting.** Record command latency, conflicts, duplicate receipts, last contiguous projection checkpoint, oldest outstanding event, rejected reads, connector coverage and purge backlog. Redact raw note text, prompts, private source names and credentials from telemetry. A team metric must state its distinct unit, observed denominator, missing sources, freshness and owner. Use workstream measures for decisions. Individual activity counts cannot establish productivity. [SPACE framework](https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/)

## 8. Qualification and decisions before rollout

| Qualification exercise | Acceptance evidence |
| --- | --- |
| Duplicate accepted command after a lost reply, same ID with altered payload, and two reviewers on the same proposal | A genuine retry returns its original receipt. The authority rejects the mismatched request and commits a single winning revision. The acceptance produces its two outbox entries once, one per event |
| Crash between receipt and acknowledgment, after journal commit, before projector checkpoint, and during a snapshot swap | Replay converges to a clean run, correct distinct work-item count and event order, no visible partial generation |
| T-17 correction plus withdrawal plus source permission removal | All four clock cases above pass, historical default access disappears after withdrawal, and source loss produces zero invented resolution events |
| Same-looking IDs in two scopes, unapproved local edit, and expired offline reviewer grant | Protected contents, titles and graph edges stay hidden in the fixture. Approved workstream totals prevent the planted differencing disclosure. Unauthorized commands have no effect. The local diff remains available for permitted review |
| Delete and restore, including previously cached derived text | Normal reads exclude withdrawn/erased content before reopening. The verification record distinguishes purge complete, outstanding device, backup expiry and unmanaged copies |
| Local query latency and indexing cost | Benchmark representative short histories and skewed hot items in warm and cold states. Publish corpus size, actual hardware, p50/p95 time, memory, disk, index time, projection lag and longest recovery. Establish thresholds with pilot owners before comparing stores |
| Move from pilot to multi-team operation | Repeat isolation, revocation and restore checks under two teams, simultaneous writers, stalled connector and failed projection. Demonstrate that a case cannot silently change from unknown to cleared. Require named owners for source onboarding, scope policies, event migrations and on-call recovery |

Set a recovery-point target for acknowledged commands and a measured recovery-time target for read projections separately. Within the declared durability model, an acknowledged command must survive process restart. A team deployment also needs evidence for host/storage loss. Do not choose another search database or workflow orchestrator until a measured bottleneck or missing failure guarantee identifies what it must improve. Before broader deployment, the owners must settle retention periods and backup horizons per class, the time limit for stale grants, target operating load, disaster-recovery objectives, and which source material may leave each boundary.

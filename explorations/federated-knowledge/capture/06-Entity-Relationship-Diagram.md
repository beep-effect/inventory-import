---
type: Capture
title: "Entity relationship diagram"
description: "Scopes, sources, decisions, versions and events, copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Entity relationship diagram

**Proposed bounded context** · `@inventory/knowledge-domain` in `packages/knowledge/domain`

Four views describe one logical model. The first identifies the external objects the pilot can reference. The next two show what a reviewer approves and what the audience can read. The fourth describes recovery when a command or delivery repeats. Entity names and field definitions match the [data dictionary](04-Data-Dictionary.md).

In each diagram, a pair of bars means exactly one, a circle means optional, and a crow's foot means many. The same entity appearing in two views has the same identity. Every relationship shown binds both endpoints to one `scopeId`.

## 1. Scope, external identity and source coordinates

```mermaid
erDiagram
    direction TB
    Scope ||--o{ Actor : binds
    Scope ||--o{ WorkItem : tracks
    Scope ||--o{ SourceRevision : references
    SourceRevision ||--o{ EvidenceSpan : anchors
```

Actor, WorkItem and SourceRevision are local handles for externally owned records. SourceRevision identifies one frozen representation and its access class. The source resolver enforces the current policy when an authorized reader opens a span. A released derivative receives its own source revision in the target scope. Team proposals can reference only Released spans. Personal evidence identifiers and metadata stay in their source scope. The source owner can retain the private mapping back to its original.

## 2. Proposal and alternatives that support its wording

```mermaid
erDiagram
    direction TB
    Actor ||--o{ Proposal : submits
    WorkItem ||--o{ Proposal : concerns
    Proposal ||--|{ SupportSet : specifies
    SupportSet ||--|{ SupportMember : requires
    EvidenceSpan ||--o{ SupportMember : supplies
```

One SupportSet may require a ticket span **and** a deployment receipt. A second set may contain an independently sufficient released decision record. A claim can be justified through either complete set. The publishing actor still needs authority to release the exact statement. A reader must have permission for the wording and a complete permitted support route. After revocation of a released source, only a complete permitted alternative can ground the reviewed wording. Private details cannot be included through an alternative citation.

A proposal optionally references an earlier proposal for the same item through `replacesProposalId`. This self-reference records intent to replace. The prior publication changes only after acceptance. A personal queued candidate remains on its originating device until the shared authority admits a pending proposal.

## 3. Review, publication identity and version history

```mermaid
erDiagram
    direction TB
    Actor ||--o{ Decision : makes
    Proposal ||--o| Decision : receives
    Proposal ||--o| PublicationVersion : supplies
    Decision ||--o| PublicationVersion : admits
    WorkItem ||--o| Publication : has
    Publication ||--|{ PublicationVersion : retains
```

A Decision is unique to its Proposal and binds reviewedContentDigest to that proposal’s frozen contentDigest. Rejection requires a share-safe reasonCode. An accepted decision and its proposal each identify exactly one PublicationVersion, while a rejected decision identifies none. A work item may have many proposals and at most one Publication in each scope. PublicationVersion reads its immutable statement, effective interval and reviewed supports through the Proposal. `recordedAt` places that acceptance in shared history. An ordinary reader of historical data remains subject to the current policy and any current withdrawal.

`T-17` illustrates the distinction. Version 1 records Blocked on December 1. Version 2, accepted December 3, records Cleared effective December 2. A December 2 knowledge cutoff reports Blocked for that afternoon. A December 3 cutoff after acceptance reports Cleared for the same afternoon. A separately authorized withdrawal advances the stable Publication to Withdrawn and adds no PublicationVersion. Withdrawal is terminal for the pilot and suppresses ordinary historical serving. Restricted audit uses a separately authorized path.

## 4. Commit, event relay and projection checkpoint

```mermaid
erDiagram
    direction TB
    Actor ||--o{ CommandReceipt : commits
    CommandReceipt ||--|{ DomainEvent : groups
    DomainEvent ||--|| OutboxEntry : schedules
    DomainEvent o|--o{ ProjectionCheckpoint : marks
```

An uncommitted, stale or forbidden operation contributes zero receipt rows. A committed command contributes exactly one, including across retries. The same ID with a changed digest is a conflict. A receipt for acceptance groups ProposalAccepted and PublicationVersionPublished, one OutboxEntry per event in the same transaction. Receipt creation, approval and publication head checks must succeed together. An empty checkpoint has position zero and references no event. An advanced checkpoint points to one complete committed prefix. Distinct named projections and rebuild generations may point to the same position.

## Key and relationship index

All keys in this table include `scopeId` unless otherwise noted. Aggregate references are checked against the table identified by `aggregateKind`. These guarantees must be expressed in the physical adapter even where a database cannot directly declare a polymorphic FK.

| Entity | Primary key in scope | Other references and cardinality constraints |
|---|---|---|
| Scope | `scopeId` alone | Unique external `scopeRef`. |
| Actor | `actorId` | Unique `principalRef`. Current authority comes from the identity and policy owners. |
| WorkItem | `workItemId` | Unique `itemRef`; an authorized upstream lookup may return a current owner. |
| SourceRevision | `sourceRevisionId` | Unique pair `revisionRef, evidenceClass`. |
| EvidenceSpan | `evidenceSpanId` | Exactly one `sourceRevisionId`. |
| Proposal | `proposalId` | One `workItemId`, one `submittedByActorId`, optional predecessor `replacesProposalId`. All submitted sets and members are immutable and covered by `contentDigest`. |
| SupportSet | `supportSetId` | Exactly one `proposalId`. |
| SupportMember | `supportSetId, evidenceSpanId` | Both primary-key components are required FKs. |
| Decision | `decisionId` | Unique `proposalId`; required `decidedByActorId` and `commandId`. `reviewedContentDigest` matches the immutable input; rejection requires `reasonCode`. |
| Publication | `publicationId` | Unique `workItemId`. Stable across accepted corrections and terminal withdrawal. |
| PublicationVersion | `publicationId, versionNo` | Unique `proposalId` and `decisionId`, matching each other and the Publication's work item. |
| CommandReceipt | `commandId` | Required `actorId`. Current policy governs access to the committed outcome. |
| DomainEvent | `eventId` | Required `commandId`; unique `position`, `commandId,eventIndex`, and `aggregateKind,aggregateId,aggregateRevision`. |
| OutboxEntry | `eventId` | Required one-to-one shared PK with DomainEvent. |
| ProjectionCheckpoint | `projectionName, generation` | Positive `lastPosition` binds to the last committed DomainEvent in its scope. Zero denotes the empty projection. |

The diagrams show logical identity and integrity. External bindings may be implemented as typed references. Review statuses, publication heads and checkpoints may be materialized for local queries. Event, receipt and outbox durability belong to one command authority. A foreign key or successful database join alone never makes a principal eligible to see a source or a publication.

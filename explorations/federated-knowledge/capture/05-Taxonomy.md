---
type: Capture
title: "Taxonomy of federated agent knowledge"
description: "Record classes, facets and the extension vocabulary, copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Taxonomy of federated agent knowledge

**Proposed vocabulary for `@inventory/knowledge-domain` · Design edition 0.1**

This vocabulary lets a developer, reviewer and team lead use the same words when a private observation becomes a shared operational update. Its first application is a work-item blocker. The wider architecture uses the same distinctions for research, decisions, meetings, handoffs and institutional memory.

## How to read the vocabulary

The three things named below have different identities and change rules.

| What is named | Example | How it changes |
|---|---|---|
| A record class | `record/WorkItem` | Its definition changes through domain-schema review. |
| A concept in a classification scheme | `operational-state/Blocked` | Its meaning and display label change through vocabulary review. |
| A particular record | Work item `T-17`, a dated proposal about it, or a specific email revision | Each has its own scoped identity and history. Several proposals can concern the same item. |

Codes such as `operational-state/Blocked` are stable identifiers **within this proposed vocabulary**. The prefix identifies the scheme. The final component gives a concept key. For the pilot, the data dictionary supplies the contract names and legal field values. Codes shown only under **extension vocabulary** classify ideas for future use and have no implied stored field. A human-readable label can have translations and aliases. Different labels across two teams never suffice to establish concept equivalence.

## Pilot record classes

| Class identifier | Definition and boundary |
|---|---|
| `record/Scope` | Personal, team or organization authority/audience boundary. A particular team scope has its own ID. |
| `record/Actor` | Identity attributable to an action. Preserve the submitting actor and the deciding actor, including scoped delegation where applicable. |
| `record/WorkItem` | Stable subject of an operational question. Count distinct eligible work items in a pulse. |
| `record/SourceRevision` | A particular permissible representation of source material. Changing the representation, including redacting the original to make a release, requires a separately identified revision. |
| `record/EvidenceSpan` | Locator into one identified source revision. The pilot locates text. Extension concepts below cover page regions, structured paths and timed segments. |
| `record/Proposal` | An actor’s proposed assertion or correction about a subject, with audience, payload and evidence. An offline device can queue the intent. A shared proposal begins when the authority commits submission. |
| `record/SupportSet` | One sufficient evidentiary route for an assertion. Alternative complete sets offer alternative routes. |
| `record/SupportMember` | One required span within a support set. Every member of a chosen set must be eligible to the reader. |
| `record/Decision` | The authority’s recorded disposition of a specific proposal revision. Effective time on the accepted assertion may precede its decision. |
| `record/Publication` | Stable identity of a release to a particular audience. A release to another audience requires its own authority decision. |
| `record/PublicationVersion` | One version of the assertion and supporting material released to that audience. A correction preserves earlier knowledge history. |
| `record/CommandReceipt` | The authority’s result for an identifiable command. A retry can return the same receipt. A reviewer's committed rejection has a receipt; a stale or unauthorized command attempt has none. |
| `record/DomainEvent` | Occurrence recorded by an authority in its ordered stream. Its sequence supports replay within that stream. |
| `record/OutboxEntry` | A durable obligation of the authority to deliver an event to a downstream consumer. Delivery and business acceptance are separate observations. |
| `record/ProjectionCheckpoint` | A consumer’s recorded progress for a particular projection and input stream. Serving can require both sufficiently fresh data and sufficiently fresh permission information. |

## Pilot facets

| Scheme | Terms | Classification rule |
|---|---|---|
| `scope-kind` (design classification) | `Personal` · `Team` · `Organization` | Name the three design tiers independently of storage representation. A person can participate in several scopes. Membership, read permission, acceptance authority and publication authority are separate decisions. |
| `evidence-class` | `Private` · `Released` | `SourceRevision.evidenceClass` identifies the private source representation or a representation deliberately released to the stated audience. Team submissions carry only `Released` evidence eligible for the destination. Recheck current authorization when opening a span. |
| `proposal-disposition` | `Pending` · `Accepted` · `Rejected` | `Proposal.status` is the shared authority’s state for a specific revision. `Pending` means the authority recorded the proposal and it awaits a decision. While an offline command is still on the device the authority may have no proposal at all. A lost acknowledgement leaves the device uncertain about the authority’s outcome. |
| `decision-outcome` | `Accepted` · `Rejected` | `Decision.outcome` records the completed business judgement. `Pending` applies only to the shared proposal. A malformed or stale command can fail before a business decision is made. |
| `operational-state` | `Blocked` · `Cleared` | `workItemState` is the value asserted about the work item at an effective time. Either value may be proposed, accepted or rejected. An accepted correction to `Cleared` can change a later historical answer about an earlier effective date. |
| `publication-status` | `Active` · `Withdrawn` | `Publication.status` expresses the release lifecycle. Withdrawal is terminal for that publication. The pilot has no reactivation command. Re-publication would need a future explicit policy and authority decision. |
| `text-coordinate-unit` | `Utf16CodeUnit` · `UnicodeCodePoint` | Interpret native text offsets in their stated unit. Exchange with Web Annotation requires Unicode code-point offsets. |

### Pilot command and event names

| Scheme | Exact values | What to infer |
|---|---|---|
| `command-type` | `SubmitProposal`, `AcceptProposal`, `RejectProposal`, `WithdrawPublication` | A command requests an operation. The payload and receipt distinguish intent from the actual result. |
| `event-type` | `ProposalSubmitted`, `ProposalAccepted`, `ProposalRejected`, `PublicationVersionPublished`, `PublicationWithdrawn` | An event records an accepted transition. In the pilot, `ProposalAccepted` and `PublicationVersionPublished` share a transaction. A consumer counting published work should use the publication event or projection and deduplicate retries. |
| `aggregate-kind` | `Proposal`, `Publication` | `aggregateKind` identifies the stream to which an ordered revision belongs. Compare revisions only within the same aggregate identity. |

The domain can distinguish more outcomes than these four facets. The terms below are **semantic distinctions**. Their physical representation and exact enum spelling belong to the data dictionary.

| Independent question | Meaning for the pilot |
|---|---|
| Where is a local edit? | `Queued` is the offline device’s submission label. The authority’s outbox separately derives delivery status from `deliveredAt`. Device save, attempted delivery and receipt acknowledgement describe local persistence and delivery. A timeout leaves the remote result unknown. Retry by the same command identity. |
| Which version is in force? | An accepted replacement has both an effective interval and a knowledge interval. A prior version can still explain an earlier answer. Track which revision the change corrects. |
| Is this release still distributable? | Publication withdrawal ends serving under the applicable release rule. It can concern an accurate assertion. The underlying event can remain in retained history. |
| May this actor read it now? | Revocation removes a grant. Another eligible actor may still read the same release. Check current permission even for historical queries. |
| Does controlled source material remain? | Erasure concerns payload disposal and downstream propagation. Track outstanding destinations separately from acknowledged work. A minimal permitted receipt may survive. |
| What does a pulse return when support is unavailable? | Use an authorized unavailable or incomplete-coverage result. A hidden or absent record provides no evidence of `Cleared`. An undelivered correction supplies no shared current state. |

## Extension vocabulary for the wider architecture

The following schemes are **taxonomy-only**. They provide consistent labels for designing later sources, queries and review workflows. Introducing a durable term requires an owner, a use case and a compatibility decision. Rows describe independent facets and can be combined.

| Scheme | Controlled concept identifiers | Intended use |
|---|---|---|
| Source kind | `source-kind/AgentSession`, `/RepositoryRevision`, `/ResearchPaper`, `/WebPage`, `/Email`, `/MeetingRecording`, `/Transcript`, `/BusinessRecord`, `/CuratedDocument` | Identify the observed artifact family. A recording, ASR transcript, diarization and meeting summary have distinct identities and derivations. |
| Memory function | `memory/Working`, `/Episodic`, `/Semantic`, `/Procedural` | Distinguish active task context, remembered episodes, assertions about the world and instructions for future action. The same artifact can contribute to several functions. |
| Organizational use | `use/PersonalResearch`, `/TeamHandoff`, `/OperationalPulse`, `/OrganizationalGuidance` | Describe intended use. Purpose alone never confers access. A pulse aggregates eligible work items under a declared denominator, as-of time and coverage. |
| Actor kind | `actor/Human`, `/SoftwareAgent`, `/Service` | Distinguish who acted. An agent’s parent, delegation, scope and duration must be established separately. |
| Evidentiary basis | `basis/DirectRecord`, `/AttributedReport`, `/ModelExtraction`, `/HumanReview`, `/RuleDerivation` | Record how support was obtained. A ticket transition directly establishes a change in the ticket. Accepting that the customer can resume work requires the responsible authority and the appropriate evidence. Several basis terms can apply to one derivation. |
| Evidence strength | `strength/Unassessed`, `/Lead`, `/Supported`, `/Corroborated`, `/Contested` | Local assessment against a named assertion. A lead identifies where to look. Supported requires a complete relevant route. Corroboration requires distinct origins with independent support. Contested flags material opposing evidence and may coexist with support. Preserve the reason, reviewer or assessment rule. |
| Polarity | `polarity/Affirmed`, `/Negated`, `/Unspecified` | Describe the proposition in context. “They did not say it was blocked” concerns the speech act and gives no affirmative evidence of clearance. |
| Modality | `modality/Asserted`, `/Reported`, `/Hypothetical`, `/Forecast`, `/Requested`, `/Uncertain` | Describe a speaker’s commitment. “If the scan clears, we can ship” is conditional. Preserve the antecedent, speaker and date when available. Multiple clauses can require separate spans. |
| Selector kind | `selector/TextRange`, `/PageRegion`, `/TimeRange`, `/StructuredPath`, `/CodeLocation` | Pin a locator to a source revision, representation, unit and transform. A model-generated span over a transcript cites the transcript. Reference the timed recording when the assertion relies on original speech. |
| Presentation | `view/Briefing`, `/WorkItemHistory`, `/TeamPulse`, `/MarkdownNote`, `/JsonLdExport` | Identify an audience-shaped representation. View or folder names never confer authority. |

In each row a shortened ID inherits that row’s scheme. For example, `/Email` expands to `source-kind/Email`. Strength describes the support for a proposition. Approval describes an authority’s action. A formally consistent graph, an exact locator and a manual approval each answer different questions.

## Relationships and exchange with standards

These are design-level relationship names. The dictionary specifies the pilot’s concrete keys and cardinalities. The arrow reads from subject to object.

| Relationship | Direction and meaning | Guard against overinterpretation |
|---|---|---|
| `rel/concerns` | Proposal → work item | Two proposals concerning a work item can disagree. |
| `rel/locates` | Evidence span → source revision | An exact locator can point to a denial or quotation. Check entailment, polarity and attribution. |
| `rel/requires` | Support set → support members → spans | Within a set, all members are required. Across independently sufficient sets, one complete authorized set suffices for evidentiary eligibility. A reader can lose access to a previously released set. Check that any remaining route supports the entire released wording. |
| `rel/decides` | Decision → exact proposal revision | The authorized human separately approves the exact wording and destination. A complete evidence path alone cannot issue this decision. Any materially different wording needs a fresh decision. |
| `rel/corrects` | Later version → earlier version | A backdated correction changes the effective account from its specified date and leaves the earlier knowledge snapshot intelligible. |
| `rel/releases` | Publication version → audience-approved assertion and support | Private support sets and mappings to private source or span identifiers remain in the originating scope. Team proposals, review views and publications carry only released support references. A released record can cite a separately released redacted source. |
| `rel/recordsOutcome` | Receipt → command result | Multiple deliveries or projections of one event count once for the intended business measure. |

| Standard | Proposed mapping | Boundary of the mapping |
|---|---|---|
| SKOS | Emit controlled terms as `skos:Concept` in a named `skos:ConceptScheme` with preferred and alternative labels, definitions, scope notes and change notes. Use `skos:broader` for genuine conceptual hierarchy. | `Blocked` and `Cleared` are sibling values. Personal/team/org scopes are distinct policy boundaries. A broader concept or matching external label supplies no permission or identity. Use `skos:exactMatch` only after semantic review. [SKOS Reference](https://www.w3.org/TR/skos-reference/) |
| ORG | Represent actual organizational units, organizations and memberships using `org:OrganizationalUnit`, `org:Organization` and `org:Membership` when source data supports them. | A scope is an access/authority boundary. A department can have several scopes, and an access grant can cross a department. Keep membership time and grants separately. [Organization Ontology](https://www.w3.org/TR/vocab-org/) |
| PROV-O | Represent immutable source revisions, publication versions and decision records as `prov:Entity` where appropriate. A review or publication **activity** may `prov:used` a source and generate a decision or release. A person or software reviewer can take the `prov:Agent` role in an association. | The record of an action and the action itself have different identities. `prov:wasDerivedFrom` expresses lineage. It alone proves neither claim support nor permission to publish. [PROV-O](https://www.w3.org/TR/prov-o/) |
| Web Annotation | Identify a particular source and selector through `oa:SpecificResource`. Use `oa:TextPositionSelector` with half-open normalized Unicode code-point ranges and `oa:TextQuoteSelector` for context when policy allows. | Preserve native offsets, representation and transformation version. For `A😀B`, the `B` is `[3,4)` in UTF-16 and `[2,3)` in Unicode code points. Check coordinate conversion before exchange. [Web Annotation Data Model](https://www.w3.org/TR/annotation-model/#text-position-selector) |

## Worked example · T-17

| Event or query | Classification and result |
|---|---|
| December 1. The team authority accepts evidence that T-17 is blocked, effective December 1. | The proposal disposition is `Accepted`. The operational state is `Blocked`. A permitted private observation can remain separately classified `Private`. The team release serves only approved wording supported by evidence eligible for that audience. |
| December 2. There has been no accepted correction by the end of that day. | With effective date December 2 and knowledge cutoff at the end of December 2, an authorized team reader sees **Blocked**. A local draft, agent inference or private report cannot change that answer. |
| December 3. The authority accepts a correction that clearance took effect December 2. | The correction has disposition `Accepted` and value `Cleared`. With the same effective date December 2 and knowledge cutoff **after the December 3 commit**, an authorized reader sees **Cleared**. The original December 2 knowledge snapshot still yields **Blocked**. |
| The reader’s grant is subsequently revoked. | A historical query now withholds the protected result. Revocation changes eligibility to read. It leaves the December 3 decision and the effective date of clearance intact. |

One item contributes at most once at a selected effective and knowledge cutoff. It becomes wrong to count two blocked cases just because two agents submitted a report, to count private evidence as an additional released observation, or to treat a lack of eligible evidence as proof the item was clear.

## Vocabulary governance

1. **Assign a steward per scheme.** The work-item owner defines what qualifies as `Blocked` and who can clear it. The security owner defines evidence release and withdrawal policies. The vocabulary steward maintains names, translations, definitions and cross-scheme mappings.
2. **Version interpretations.** Publish a scheme version, term ID, preferred label, definition, effective date, examples and exclusions. Keep term IDs stable for spelling and translation changes. Issue a new ID for a substantive change in meaning and record its predecessor, migration rule and effective date.
3. **Keep local extensions local.** A team can name a local concept and propose a mapping to shared vocabulary. When two teams use “closed” differently, retain both definitions. Use an approved mapping for aggregate reporting, and disclose unmapped items in coverage.
4. **Test a term through a real question.** Before introducing a durable status, require a producer, an authorized decision owner, a consumer, a positive and a counterexample, and expected behavior under replay. Re-run the T-17 cutoffs and current-grant check when changing blocker semantics. Historical answers must retain the vocabulary interpretation stated by the selected knowledge snapshot.

---
type: Research
title: "Peer lane 09, Opus 5.5: temporal state, work-item ledgers, versioning and rollback"
description: "Eight ledger and temporal-memory peers: port patterns, no adoptable runtime, five goal 1 refinements."
---

# Peer lane 09, Opus 5.5: temporal state, work-item ledgers, versioning and rollback

This lane read six local checkouts at pinned commits (`beads@b9fabb298`, `terminusdb@47afccd9`,
`nocturne_memory@f55f10d`, `graphiti@73499b8`, `zep@5e9f35d`, `hindsight@1c80461ed`) and the public documentation of
Linear and Zep Cloud. Every statement about a checkout cites a file and line at that commit. A citation that starts
with `...` repeats the folder of the nearest full citation above it in the same paragraph or list item; the ledger
at the end spells every path out. Nothing was built or run. Linear and Zep Cloud facts come from their published
documentation and are marked where a field name or endpoint could not be confirmed. Our side is the packet as it
stands: the `WorkItem` aggregate of [the domain design](../design/02-domain-design.md), the fold of
[the architecture](../design/01-architecture.md), and the thirty-two decisions.

## Verdict

- No candidate is `Adopt` or `Vendor/Fork` in either role. Each checkout fails a Role A gate on runtime (Go and
  Dolt, Prolog and Rust, three Python sidecars), and Graphiti, Hindsight and beads let a model rewrite stored facts.
- The open-ended versions of [D09] hold up against every peer: Graphiti overwrites a stored edge's `invalid_at`,
  Hindsight rewrites observations and keeps 50 snapshots, and beads and TerminusDB keep only transaction time.
- Top port patterns: beads' JCS gate that refuses integers past 2^53-1, its `claimed`/`unknown` attribution and
  typed provenance events; TerminusDB's `@expected`/`@found` conflicts; Hindsight's retracted-grounding check.
- Sharpest challenge: fold step 1 answers `Withdrawn` for every `knownAt`, so a past read changes after a
  withdrawal. Split the pure fold from the serving rule; ordinary readers see no change.
- No `supersedes:` reversal of D01 to D32 is proposed. Five refinements change goal 1 without reversing a decision.

## Cluster census and Role A / Role B scorecard

Role A is the product runtime: Workers, TypeScript, Effect 4, `@alchemy.run/domain`, D1, Durable Objects, Better
Auth on PostgreSQL. Role B is operator and coding-agent tooling on the workstation. A verdict is `Adopt`,
`Vendor/Fork`, `Port pattern` or `Leave`.

| Project (@sha) | Verified license | Runtime / stack | Data & storage model | Role A verdict | Role B verdict | Why |
| --- | --- | --- | --- | --- | --- | --- |
| beads (b9fabb298) | MIT (`LICENSE:1`); Dolt deps Apache-2.0 (`THIRD_PARTY_LICENSES:11`) | Go CLI, embedded Dolt or SQLite (`go.mod:18,27`) | Mutable `issues` rows, typed `dependencies` edges, per-issue JCS version log, Dolt commit history | Port pattern | Leave | Not Workers. A second work ledger beside `goals/` contradicts [D07] and [D08]. Its JCS gate, attribution and provenance tables are the best donors here. |
| terminusdb (47afccd9) | Apache-2.0 (`LICENSE:2`) | SWI-Prolog server with Rust store | Immutable layers per commit, branch heads, commit metadata with change sets | Port pattern | Leave | A second commit authority, which [R07] rules out; transaction time only. Conflict payloads and commit provenance port cleanly. |
| nocturne_memory (f55f10d) | MIT (`LICENSE:1`) | Python FastAPI, SQLAlchemy, SQLite or PostgreSQL, MCP | Version chain by `deprecated` and `migrated_to`; changeset in one JSON file | Leave / Anti-pattern | Leave | Model writes first, a person reviews after; approve deletes the review record; auth is open with no token. |
| graphiti (73499b8) | Apache-2.0 (`pyproject.toml:11`) | Python, Neo4j and OpenAI required (`pyproject.toml:15-16`) | Episodes, entity nodes, edges with `valid_at`, `invalid_at`, `expired_at`, `created_at` | Port pattern | Leave | A model decides contradictions and the prior edge is edited in place. The four-time vocabulary and episode lineage are worth naming. |
| zep (5e9f35d) | Apache-2.0 (`LICENSE:1`) | Python examples, `zep-ingest`, framework integrations | None of its own: writes to Zep Cloud | Leave | Leave | The repository says it is not Zep's product (`README.md:28`). Census only. |
| hindsight (1c80461ed) | MIT (`LICENSE:1`, `hindsight-api-slim/pyproject.toml:9`) | Python, PostgreSQL, pgvector, LLM providers; MIT TS client | `memory_units` with occurrence and mention times, typed links, observations rewritten by consolidation | Port pattern | Leave | Consolidation rewrites observations with a 50-entry history. Retraction tracking and the live/archive split are donors. |
| Linear (proprietary) | Proprietary SaaS | Hosted; GraphQL API; remote MCP with OAuth | Issues, relations (blocks, blocked by, related, duplicate), change history | Leave | Leave | Proprietary. [D07] makes goal steps the ledger. Port its relation rendering and delegation wording. |
| Zep Cloud (proprietary) | Proprietary SaaS | Hosted; Python, TS and Go SDKs; MCP | Managed Graphiti-style temporal graph, fact ratings | Leave | Leave | Proprietary and model-derived; its docs say the time fields do not establish truth. |

## Deep source dives

### The four anchors on our side

1. **`WorkItem`.** One Durable Object per `<organizationId>/<item>` ([D06]) holds `pending`, `ruled`, `versions`,
   `head`, `lastRecordedAt` and a terminal `withdrawal` ([domain design, section 3](../design/02-domain-design.md)).
   Every accept commits two events, state, receipt and outbox together.
2. **Bitemporal open-ended versions.** A version has `validFrom` and `recordedAt` and no end. A correction is
   `Changed` (state changed from a time) or `Refuted` (an earlier version was wrong) ([D09]). The fold drops refuted
   versions and picks the latest start ([architecture, section 6](../design/01-architecture.md#6-the-two-clocks)).
3. **Dependency reasons.** Six closed codes, each naming its dependency ([D21]); a `Cleared` reuses the code of the
   `Blocked` version it clears, rendered in cleared tense ([D22]).
4. **`WithdrawPublication`.** A signed ruling ([D16]) that ends the publication; no later command emits an event,
   and the fold answers `Withdrawn` at every time.

### beads: a work ledger whose blocked state is derived

**Storage and work item.** beads is a Go CLI on Dolt or SQLite (`beads@b9fabb298:go.mod:18`,
`beads@b9fabb298:go.mod:27`). A work item is a mutable `issues` row with a `status` column and an `updated_at` that
changes on every update (`beads@b9fabb298:internal/storage/schema/migrations/0001_create_issues.up.sql:9`,
`...0001_create_issues.up.sql:17`). It already records the closing session
(`beads@b9fabb298:internal/storage/schema/migrations/0001_create_issues.up.sql:19`), close to our `SessionLabel`.

**Dependencies.** The `dependencies` table keys one edge per pair, `PRIMARY KEY (issue_id, depends_on_id)`
(`beads@b9fabb298:internal/storage/schema/migrations/0002_create_dependencies.up.sql:9`), so an edge's type can be
changed in place and carries a creation time but no end. Nineteen built-in types exist, yet `IsValid` accepts any
non-empty string of 32 characters or fewer (`beads@b9fabb298:internal/types/types.go:1531-1532`). Only four types
affect readiness (`beads@b9fabb298:internal/types/types.go:1559`).

**Blocked is computed, never claimed.** The `ready_issues` view walks `blocks` edges to any open blocker, then
follows `parent-child` edges to a depth of 50
(`beads@b9fabb298:internal/storage/schema/migrations/0017_create_ready_issues_view.up.sql:3-22`). There is no
claim, no valid time and no reviewer: when the blocker closes, the dependent is ready at the next read. Our design
splits the same work in two. The probes and `ProbeRecheck.cron.ts` do the machine half; a challenge then reaches
Benjamin, because [D08] makes the accepted publication the state.

**History.** Field changes land in `events`, which is deleted with its issue
(`beads@b9fabb298:internal/storage/schema/migrations/0005_create_events.up.sql:12`). `provenance_events` binds an
issue to a typed external reference and keeps `occurred_at` (event time) apart from `created_at` (ingest time)
(`beads@b9fabb298:internal/storage/schema/migrations/0063_create_provenance_events.up.sql:14-15`), with the same
cascade (`...0063_create_provenance_events.up.sql:34`). A journal allocates a gapless, commit-ordered `seq` from a
counter row inside the mutation's transaction
(`beads@b9fabb298:internal/storage/schema/migrations/0064_create_events_journal.up.sql:16-24`), but it is
clone-local and never replicated (`...0064_create_events_journal.up.sql:8-14`).

**Versions.** `issue_versions` keys `(issue_id, revision)`
(`beads@b9fabb298:internal/storage/schema/migrations/0067_add_versioned_beads_schema.up.sql:54-66`). The next
migration says what our design will meet in federation: "Ordinals are local, not wire addresses"; two clones can
both hold revision 8
(`beads@b9fabb298:internal/storage/schema/migrations/0068_add_attribution_status.up.sql:28-33`), so versioned
history is single-writer only until a UUID `version_id` lands (`...0068_add_attribution_status.up.sql:35-43`).
`attribution_status` has two values, `claimed` and `unknown`, and "imported" is provenance, not a status
(`...0068_add_attribution_status.up.sql:14-20`;
`beads@b9fabb298:internal/storage/issueops/version_history.go:228-233`).

**Canonical bytes.** Dolt's JSON column renormalised numbers (`1.0` to `1`, `2^53+1` to `2^53`), so beads stores
the RFC 8785 form as raw bytes
(`beads@b9fabb298:internal/storage/schema/migrations/0068_add_attribution_status.up.sql:72-84`) and refuses an
integer past 2^53-1 instead of rounding it, because rounding "collapses two distinct issue states onto one" token
(`beads@b9fabb298:internal/storage/issueops/version_history.go:381-387`). Our `Digest.rules.ts` uses the same JCS
profile and has the same hazard on numbers.

**Time travel and merge.** `HistoryViewer.AsOf` reads Dolt history by ref
(`beads@b9fabb298:internal/storage/history_viewer.go:11-15`), and an as-of lookup can find nothing because history
"may have been compacted, flattened or otherwise rewritten"
(`beads@b9fabb298:internal/storage/history_viewer.go:36-39`).
Replicas merge field by field, and a cell both sides changed is "settled last-write-wins by `updated_at`"
(`beads@b9fabb298:internal/storage/versioncontrolops/automerge.go:30-33`), status included.

**Compaction.** A model summary replaces the description
(`beads@b9fabb298:internal/compact/compactor.go:118`, `beads@b9fabb298:internal/compact/compactor.go:142`). The
snapshot, the overwrite and the metadata are three separate store calls
(`beads@b9fabb298:internal/compact/compactor.go:136`, `...compactor.go:147`, `...compactor.go:153`).

**Tombstones.** A swept id is never reused; the tombstone is permanent and merges without conflict
(`beads@b9fabb298:internal/storage/schema/migrations/0074_create_id_tombstones.up.sql:4-11`,
`...0074_create_id_tombstones.up.sql:24-27`). Our `ProposalIdTaken` over `pending` and `ruled` does the same for
proposal ids inside one instance.

| Anchor | beads | Ours |
| --- | --- | --- |
| Unit of consistency | One SQL transaction per mutation; replicas merge later | One instance per step, one commit per command |
| Who says "blocked" | A view over edges and blocker status | A published, signed version; probes raise challenges |
| Dependency vocabulary | Open: any string of 32 characters or fewer | Closed: six codes ([D21]) |
| A correction | Overwrite the row; LWW on merge | `Changed` or `Refuted`, append only |
| History | Cascade-deleted audit rows; Dolt history that can be flattened | Events kept forever in the instance |
| A version's address | A local ordinal, UUID planned | `revision` inside one instance; `proposalId` is global |

### TerminusDB: a commit graph with transaction time only

**The commit object.** A `Commit` carries `author` as a free string, an optional authenticated `user`, a decimal
`timestamp`, a `parent`, merge provenance and the sets of documents added, updated and removed
(`terminusdb@47afccd9:src/terminus-schema/ref.json:121-140`). Nothing in the ref schema holds a valid time. The
split between a self-asserted `author` and the authenticated `user` is our split between `proposer` labels and the
credential the route reads.

**The clock.** Commit times come from a process-global atomic that hands out `max(wall, last + 1)` nanoseconds
(`terminusdb@47afccd9:src/rust/terminusdb-community/src/clock.rs:26-43`). It starts at `i64::MIN` in each process
(`terminusdb@47afccd9:src/rust/terminusdb-community/src/clock.rs:15`), so it is strictly increasing for the life of
a process, not across restarts. Our `lastRecordedAt` lives in the instance state, so `RecordedTimeNeverGoesBack`
survives a restart; TerminusDB's `last + 1` also removes ties, which our `max` allows.

**Rollback.** `api_reset` moves a branch head inside a transaction
(`terminusdb@47afccd9:src/core/api/api_reset.pl:58-61`) by unlinking and relinking it
(`terminusdb@47afccd9:src/core/transaction/ref_entity.pl:349-351`). No commit records that the reset happened.
Squash does better: the new commit records the head it replaces as `merge_source`
(`terminusdb@47afccd9:src/core/api/api_squash.pl:61-64`).

**Conflicts.** A patch that does not fit returns `@expected` beside `@found`
(`terminusdb@47afccd9:src/core/document/patch.pl:75-77`), and a `match_final_state` option makes a re-applied patch
idempotent (`terminusdb@47afccd9:src/core/document/patch.pl:29-31`). Our `HeadMoved` and `DigestChanged` say only
that something moved.

**History reads.** Document history filters by commit epoch
(`terminusdb@47afccd9:src/core/api/api_history.pl:44-56`). Branches record their origin commit
(`terminusdb@47afccd9:src/terminus-schema/ref.json:65-75`).

Against our anchors: TerminusDB answers "what did the database hold at commit C", our `knownAt`, and nothing like
`validAt`. Its rollback is the opposite of [D09]: it moves a pointer and loses the act, where our corrections and
`WithdrawPublication` are events with a signer.

### nocturne_memory: write first, review after

**Versions.** A memory's versions form a chain through `deprecated` and `migrated_to`
(`nocturne_memory@f55f10d:backend/db/models.py:95-108`); `created_at` is `datetime.now`, a naive local time
(`nocturne_memory@f55f10d:backend/db/models.py:109`).

**Review.** The model writes live rows. A changeset of before and after rows sits in one JSON file under a file
lock (`nocturne_memory@f55f10d:backend/db/snapshot.py:1-9`). Approving a group "does not touch the DB"; it clears
the tracked rows (`nocturne_memory@f55f10d:backend/api/review.py:797-809`), and `clear_all` approves everything at
once (`nocturne_memory@f55f10d:backend/api/review.py:813-819`). Rollback reverts and then purges the changeset
(`nocturne_memory@f55f10d:backend/api/review.py:617-628`), so nothing records that a rollback happened.

**Authority.** With no token configured, `verify_token` returns success
(`nocturne_memory@f55f10d:backend/auth.py:60-63`). Write tools register unless one environment flag is set
(`nocturne_memory@f55f10d:backend/mcp_server.py:266-274`). Deletion is guarded by a docstring telling the model to
read first (`nocturne_memory@f55f10d:backend/mcp_server.py:739`).

Against our anchors: each failure here is one a decision already prevents. Nothing is published before a signed
accept ([D16]), there is no bulk accept ([D18]), agents write only through a scoped CLI ([D14]), and authorization
sits in the host.

### Graphiti: four clocks on an edge, edited in place

**The edge.** `EntityEdge` carries a model-written `fact`, the episode ids that support it, `expired_at`
("when Graphiti marked the edge as invalidated (transaction time)"), `valid_at`, `invalid_at` and
`reference_time` (`graphiti@73499b8:graphiti_core/edges.py:76-104`), plus `created_at` on the base class
(`graphiti@73499b8:graphiti_core/edges.py:61`). `valid_at` dates a future plan at the episode's reference time and
"soft deadlines are not invalid_at" (`graphiti@73499b8:graphiti_core/edges.py:93-100`): two extraction rules that
bounded intervals need and our open-ended versions do not.

**Who decides a contradiction.** A prompt asks the model for `contradicted_facts`
(`graphiti@73499b8:graphiti_core/prompts/dedupe_edges.py:30`, `...dedupe_edges.py:88`). The code then edits the
older edge: `edge.invalid_at = resolved_edge.valid_at` and `expired_at` set to now
(`graphiti@73499b8:graphiti_core/utils/maintenance/edge_operations.py:835-836`), after
`apply_temporal_invalidation` may end the new edge itself
(`graphiti@73499b8:graphiti_core/utils/maintenance/edge_operations.py:771-801`).

**Change-set operations.** The newer ingestion path applies `EndEdge` as an idempotent operation: `invalid_at` only
moves earlier and `expired_at` is set once (`graphiti@73499b8:graphiti_core/ingestion/change_set.py:38-45`,
`graphiti@73499b8:graphiti_core/ingestion/change_set.py:293-318`). The operation is order-independent, which suits a
merge. It also overwrites the earlier `invalid_at`, so a read "as recorded at T" of the edge's interval cannot be
rebuilt once a later episode narrows it.

**Hygiene.** Telemetry is on unless an environment variable turns it off
(`graphiti@73499b8:graphiti_core/telemetry/telemetry.py:35-37`).

**Against the baseline.** `beep-effect/docs/agent-memory-infra/graphiti-clone.md` keeps Graphiti in the learn and
donor bucket and lists "invalidation-not-delete". This checkout confirms that no edge row is deleted and adds a
qualification: the interval end of a stored edge is overwritten. The baseline's citations (`edges.py:263-285`) are
from 0.29.2; at `73499b8` (1.0.0rc1) the fields sit at `edges.py:76-104`. No baseline verdict changes.

Against our anchors: [D09] never edits a stored version. A refuted version stays as it was; the fold derives that it
is refuted from a later version's `refutes`. Graphiti's `expired_at` is our `recordedAt` of the correcting version,
kept on the new record instead of written into the old one.

### Zep (open-source repository): census and boundary

The repository describes itself as "**not** Zep's product or service" (`zep@5e9f35d:README.md:28`) and points to
Graphiti as the open-source engine (`zep@5e9f35d:README.md:39`). Its `zep-ingest` package lets a client send
`valid_at` and `invalid_at` (`zep@5e9f35d:ingestion/src/zep_ingest/triples.py:65-66`) and refuses a client
`created_at`, since Zep Cloud assigns it (`zep@5e9f35d:ingestion/src/zep_ingest/triples.py:160-163`). An ontology
set later does not apply to data already ingested (`zep@5e9f35d:ingestion/README.md:314`).

The boundary: Graphiti is the engine; this repository is examples, framework adapters and an ingestion client for
the hosted product. Its one lesson matches ours: the server owns transaction time (our `recordedAt` from the
commit) and the sender owns valid time (our `validFrom`, reviewed).

### Hindsight: retain, recall, reflect, with rewritten observations

**Storage.** PostgreSQL through asyncpg and SQLAlchemy with pgvector
(`hindsight@1c80461ed:hindsight-api-slim/pyproject.toml:18`, `...pyproject.toml:30`, `...pyproject.toml:32`). A
`memory_units` row has three fact types (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/models.py:195`), an
occurrence range and a mention time (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/models.py:166-170`), and
a mutable `updated_at` (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/models.py:176`). No column records
when a row stopped being believed. Links are typed, including `causes`, `enables` and `prevents`
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/models.py:338`).

**Belief evolution.** A background model job creates observations and "updates existing observations when new
evidence supports/contradicts/refines them"
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/engine/consolidation/consolidator.py:6`). An update
rewrites the observation
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/extensions/operation_validator.py:443`). Before it does,
a snapshot goes to `observation_history`, and rows beyond a cap are deleted
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/engine/consolidation/consolidator.py:3532-3576`). The cap
defaults to 50 (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/config.py:2252`).

**Review.** A validator may filter consolidation actions before they are written
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/extensions/operation_validator.py:1213`). With no validator,
everything is kept (`...operation_validator.py:471-474`), and a dropped action still marks its sources consolidated
(`...operation_validator.py:461-463`).

**Invalidation and retraction.** Curation moves an invalidated fact into an archive table with a free-text reason
and a time, and can revert it (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/models.py:150` holds the
live table; the archive is `...alembic/versions/c9a1b2d3e4f5_add_invalidated_memory_units.py:1-18`). A derived
document records the facts it was built from; when one stops existing, the retraction module turns that absence
into a value instead of leaving the document citing nothing
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/engine/reflect/retractions.py:1-17`).

**Agent surface.** `retain` is an MCP write tool that takes a caller-supplied `timestamp`
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/mcp_tools.py:1122-1126`); agents can also create banks
(`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/mcp_tools.py:1931`).

**Against the baseline.** The Hindsight section of
`beep-effect/standards/memory-architecture/05-context-graph-capability-assessment.md` lists it as a watchlist and
benchmark reference, "not deeply audited". The source read here supports that verdict
and adds the reasons: in-place rewrites, a capped history and a review hook that keeps everything by default.

### The peers against our four anchors

| Anchor | beads | TerminusDB | nocturne | Graphiti | Hindsight | Ours |
| --- | --- | --- | --- | --- | --- | --- |
| Valid time | None (`defer_until` only) | None | None | `valid_at`, `invalid_at`, model-extracted | Occurrence range, model-extracted | `validFrom`, proposed and reviewed |
| Transaction time | Dolt commits, flattenable | Commit timestamps, per-process clock | Naive local `created_at` | `created_at`, `expired_at` | `created_at`, `updated_at`, 50 snapshots | `recordedAt`, persisted and non-decreasing |
| A correction | Overwrite plus LWW | New commit, or reset without trace | New version, old deprecated | Old edge edited | Observation rewritten | New version, `Changed` or `Refuted` |
| Dependency reason | Open edge type | None | None | Free-text `fact` | Typed causal links | Six closed codes, cleared tense |
| Retraction | Close or delete | Reset or squash | Rollback, then purge the record | `expired_at` | Move to archive, revertible | `WithdrawPublication`, signed, terminal |
| Who rules | Any writer | Any writer with access | The model, then a person | The model | The model; optional hook | A person with a passkey |

## Proprietary baselines (Linear, Zep Cloud)

### Linear

Verified from [Linear's issue relations page](https://linear.app/docs/issue-relations): issues can be marked
blocking, blocked, related or duplicate, and "once the blocking issue has been resolved, the blocked issue flag
turns green and moves under Related". The relation stays and its rendering changes, which is what [D22] does with
one code in two tenses and what beads' ready view does by filtering on blocker status. Linear's docs say "resolved",
not whether a canceled blocker also turns green; not checked.

Delegation, from [assigning issues](https://linear.app/docs/assigning-issues): a human stays the primary assignee
and the agent contributes on their behalf; [coding sessions](https://linear.app/docs/coding-sessions) start from the
issue's context. That is [D02] and [D16] in Linear's terms, without a signed act: nothing in the pages read binds
an agent's change to a person's touch.

MCP: [Linear's MCP page](https://linear.app/docs/mcp) describes a centrally hosted remote server with
authentication; the endpoint and OAuth 2.1 details come from secondary guides, since the page was not read in full.
A read-only endpoint at `/mcp/readonly` is reported only by third-party guides and is not verified here. The server
those guides describe reads and writes, the reverse of [D14].

Not verified: the exact `IssueRelation` type enum and the `IssueHistory` field names; the GraphQL schema was not
reached. Linear keeps a change history (transaction time) and no valid time for a relation.

### Zep Cloud

Verified from [Zep's facts page](https://help.getzep.com/facts): `valid_at` and `invalid_at` are temporal bounds Zep
derives, and they "do not establish that the source content or the derived fact is true"; `expired_at` marks when
Zep invalidated a fact; a date without a time defaults to midnight UTC. A
[changelog entry of 2026-07-13](https://help.getzep.com/changelog/2026/7/13) says future plans stay valid from when
they were stated and soft deadlines no longer invalidate a fact, the rules Graphiti's source encodes at
`graphiti@73499b8:graphiti_core/edges.py:93-100`. Fact ratings score each fact between 0 and 1 for a recall filter
([announcement](https://blog.getzep.com/announcing-zep-fact-ratings/)); not checked beyond that post.

The boundary against Graphiti: Cloud adds managed extraction, ratings, context blocks, SDKs and server-assigned
`created_at` (`zep@5e9f35d:ingestion/src/zep_ingest/triples.py:160-163`). The disclaimer on truth is the gap this
packet fills with a reviewed proposal, a probe that holds at submit and accept, and a passkey signature.

## Donor blueprints

### 5a. Candidate pilot changes (Goal 1-3)

#### (i) Proposed `supersedes:` reversals

None. The peers test eight decisions and each holds:

| Decision | Peer evidence | Holds because |
| --- | --- | --- |
| [D06] one instance per item, no journal | beads built a gapless journal only for clone-local replay (`0064_create_events_journal.up.sql:8-24`) | Per-instance order plus projections serves every pilot read |
| [D08] publications hold blocked | beads derives blocked from edges (`0017_create_ready_issues_view.up.sql:3-22`) | Derived state has no time of knowing; probes keep the machine half |
| [D09] open-ended versions | Graphiti and Hindsight edit stored facts (`edge_operations.py:835-836`, `consolidator.py:3566`) | Appending a version keeps every earlier answer |
| [D10], [D21] closed reasons | beads accepts any type string (`types.go:1531-1532`) | An open vocabulary filters silently and carries prose |
| [D14] CLI propose, read-only MCP | nocturne and Hindsight expose write tools (`mcp_server.py:266-274`, `mcp_tools.py:1122`) | Writes through MCP are where peers lost authority |
| [D16], [D18] signed rulings, no bulk accept | nocturne's approve clears a JSON record and `clear_all` approves all (`review.py:797-819`) | Approval without an act leaves no ruling to audit |
| [D20] no offline queue | beads settles a conflicting `status` by `updated_at` (`automerge.go:30-33`) | A merge rule for state needs a decision first |
| [D22] Cleared reuses the code | Linear keeps the relation and turns the flag green; beads keeps the edge | One code in two tenses matches both peers |

#### (ii) Non-reversing Goal 1-3 refinements

1. **Split the fold from the serving rule (goal 1).** Fold step 1 answers `Withdrawn` "at every time"
   ([architecture, section 6](../design/01-architecture.md#the-query)), and test 18 expects it even for a cutoff
   before v1 ([plan, test 18](../design/06-build-vendor-and-phased-plan.md#the-fold)). So a call with a fixed
   `knownAt` returns `Blocked` on 3 December and `Withdrawn` on 5 December. Every peer that keeps transaction time
   keeps old reads reproducible (TerminusDB commits, Graphiti `expired_at`, Zep's two clock pairs). The capture
   wants ordinary readers suppressed and an auditor able to rebuild the earlier answers
   ([capture 04, worked fixture](../capture/04-Data-Dictionary.md)). Keep both: `answerAt` folds bitemporally,
   treating the withdrawal as one more recorded fact that applies only when `withdrawal.at <= knownAt`, and
   `GetWorkItem` applies a serving rule that answers `Withdrawn` to every ordinary reader once the item is
   withdrawn. Prove can then state the stable-past invariant: appending
   any event recorded after `knownAt` leaves `answerAt(validAt, knownAt)` unchanged. What a reader sees does not
   change; test 18 moves from the fold to the serving rule.
2. **Gate numbers before the digest (goal 1).** JCS writes numbers as IEEE doubles, so an integer past 2^53-1
   changes value on the way in (`beads@b9fabb298:internal/storage/issueops/version_history.go:381-387`).
   `Digest.rules.ts` digests `number`, `step`, `Revision` and span offsets. Add a schema check that refuses an
   integer outside the safe range, carry external ids such as `CheckRun.runId` as strings, and add one case to
   `Digest.property.test.ts`. In goal 2, hash the bytes the host stores, never bytes re-serialised from a JSON
   column (beads met renormalisation in Dolt, `...0068_add_attribution_status.up.sql:72-80`; D1 is not checked).
3. **Name a refuted version by its proposal too (goal 1).** `Refuted` carries `refutes: Revision`, a spine choice,
   not a decision. A revision is an ordinal inside one instance; beads found ordinals "are local, not wire
   addresses" (`beads@b9fabb298:internal/storage/schema/migrations/0068_add_attribution_status.up.sql:28-33`), and
   the capture's fixture has P2 name P1. Add `refutesProposal: ProposalId` beside `refutes`, inside the digest, so
   a reference survives a later stream migration or a copy between spaces. `RefutesUnknownVersion` checks both.
4. **Say what was expected and what was found (goal 1).** Give `HeadMoved` and `DigestChanged` the fields
   `expected` and `found`, as TerminusDB's conflicts do (`terminusdb@47afccd9:src/core/document/patch.pl:75-77`).
   The CLI can tell an agent which head to prepare against, and the queue's Behind mark reads the same values.
5. **Make `recordedAt` strictly increase per instance (goal 1, optional).** Use `max(lastRecordedAt + 1 ms,
   ctx.now)` as TerminusDB does with `last + 1`
   (`terminusdb@47afccd9:src/rust/terminusdb-community/src/clock.rs:29-43`). Each version then has its own
   `recordedAt`, and "as known just before v3" is one millisecond before it. `RecordedTimeNeverGoesBack` is
   unchanged; the T-17 fixture times are a day apart and do not move.

Two smaller notes for goals 1 and 3. `WaitsOnStep` can form a cycle (step A waits on B, B on A); both stay Blocked
until Benjamin clears one, and a `Cycle` mark in `Queue.rules.ts` would show why. beads exposes a cycle detector
for the same reason (`beads@b9fabb298:internal/storage/hook_cycle_detector.go:14`). In goal 3, the versions screen
can show what each version changed against the one it corrects, as TerminusDB commits carry their change sets
(`terminusdb@47afccd9:src/terminus-schema/ref.json:135-140`); it is worked out from stored versions, never stored.

### 5b. Later-gate blueprints (Planes 0-5)

| Plane or gate | Donor | Port | Guard |
| --- | --- | --- | --- |
| Plane 0, retained evidence | beads `provenance_events` (`0063_create_provenance_events.up.sql:14-29`) | A typed binding of a step to a SHA, pull request or transcript, with event time apart from ingest time | Never cascade-delete it with its subject |
| Plane 0, erasure | beads id tombstones (`0074_create_id_tombstones.up.sql:4-27`) | A permanent tombstone per erased id, so a retry cannot recreate it | Erasure is an event, not `Rewrite` |
| Plane 1, projections | beads `ready_issues` (`0017_create_ready_issues_view.up.sql:3-37`) | A D1 projection "ready steps" with transitive `WaitsOnStep` closure and a depth cap | A machine view beside the publication, never the state ([D08]) |
| Plane 1, diff views | TerminusDB change sets (`ref.json:135-140`) | `DiffBlockers(knownAtA, knownAtB)` from `VersionRows` | Derived; no second commit authority |
| Plane 2, bounded versions | Graphiti's four-time vocabulary (`edges.py:76-104`) | If a new decision admits ends ([D09]), an end is a new version, never an edit of the old one | No model-extracted interval without review |
| Plane 2, current and archive | Hindsight's archive table (`c9a1b2d3e4f5_add_invalidated_memory_units.py:1-18`) | A current-state index of unrefuted versions beside the full history | Both rebuilt from the instances |
| Plane 3, curated memory | Hindsight retractions (`retractions.py:1-17`) | A briefing that cites a version marks itself when that version is refuted or withdrawn | Cite `proposalId`, not prose |
| Plane 3, summaries | beads compaction (`compactor.go:118-153`) | A summary is a new artifact pointing at what it summarises | Never overwrite a source |
| Plane 4, governed reads | Zep's truth disclaimer; Linear's read and write MCP | Label each answer by how it was earned: signed version with a holding probe, or derived | Reads stay read-only ([D14], [D15]) |
| Plane 5, improvement | Hindsight consolidation and its hook (`operation_validator.py:461-474`) | Background work submits proposals, like `Recheck`; a dropped one returns its sources | The hook fails closed |
| Offline queue ([D20]) | beads LWW (`automerge.go:30-33`); Graphiti `EndEdge` (`change_set.py:293-318`) | Replay offline intents as proposals against a head; `HeadMoved` marks them Behind | No LWW on a state |
| Reinstatement | Hindsight revert; beads restore | A signed `Reinstate` that ends a withdrawal from its `recordedAt` | Needs a decision; `AWithdrawalIsFinal` holds until then |

## Anti-patterns and failure modes observed in source

- **History deleted with its subject.** beads cascades `events` and `provenance_events` from `issues`
  (`beads@b9fabb298:internal/storage/schema/migrations/0005_create_events.up.sql:12`,
  `...0063_create_provenance_events.up.sql:34`); Hindsight cascades memory units from documents
  (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/models.py:193`).
- **Transaction time that can be rewritten.** Dolt history can be flattened under beads' as-of reads
  (`beads@b9fabb298:internal/storage/history_viewer.go:36-39`); TerminusDB's reset leaves no record
  (`terminusdb@47afccd9:src/core/transaction/ref_entity.pl:349-351`).
- **A stored interval edited in place.** Graphiti rewrites `invalid_at` on the older edge
  (`graphiti@73499b8:graphiti_core/utils/maintenance/edge_operations.py:835-836`,
  `graphiti@73499b8:graphiti_core/ingestion/change_set.py:309-315`).
- **A history with a cap.** Hindsight keeps 50 snapshots per observation and deletes the rest
  (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/config.py:2252`,
  `...engine/consolidation/consolidator.py:3566`).
- **A model rules.** Graphiti's prompt picks contradictions
  (`graphiti@73499b8:graphiti_core/prompts/dedupe_edges.py:88`); beads replaces a description with a model summary
  (`beads@b9fabb298:internal/compact/compactor.go:118-147`); Hindsight rewrites observations
  (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/extensions/operation_validator.py:443`).
- **Approval as deletion, and approve-all.** nocturne approves by clearing the changeset and offers `clear_all`
  (`nocturne_memory@f55f10d:backend/api/review.py:797-819`).
- **Failing open.** nocturne's auth passes with no token (`nocturne_memory@f55f10d:backend/auth.py:60-63`);
  Hindsight keeps every action with no validator
  (`hindsight@1c80461ed:hindsight-api-slim/hindsight_api/extensions/operation_validator.py:471-474`).
- **Governance by docstring.** nocturne's delete tool asks the model to read first
  (`nocturne_memory@f55f10d:backend/mcp_server.py:739`).
- **Last write wins on a state.** beads settles a conflicting `status` by `updated_at`
  (`beads@b9fabb298:internal/storage/versioncontrolops/automerge.go:30-33`).
- **An open dependency vocabulary.** beads accepts any short string as a type
  (`beads@b9fabb298:internal/types/types.go:1531-1532`).
- **Clocks without a durable floor.** TerminusDB's floor resets per process
  (`terminusdb@47afccd9:src/rust/terminusdb-community/src/clock.rs:15`); nocturne stamps naive local time
  (`nocturne_memory@f55f10d:backend/db/models.py:109`).
- **A destructive change in several steps.** beads' compaction snapshots, overwrites and records metadata in three
  separate store calls (`beads@b9fabb298:internal/compact/compactor.go:136-153`).
- **Telemetry on by default.** Graphiti (`graphiti@73499b8:graphiti_core/telemetry/telemetry.py:35-37`).

## Sceptic claim ledger (L09-01 .. L09-20)

Each claim can be refuted by opening the cited line at the pinned commit.

- L09-01: beads is MIT licensed.
  Citation: `beads@b9fabb298:LICENSE:1`.
- L09-02: beads' `dependencies` table allows one edge per pair of issues.
  Citation: `beads@b9fabb298:internal/storage/schema/migrations/0002_create_dependencies.up.sql:9`.
- L09-03: beads accepts any dependency type string of 1 to 32 characters as valid.
  Citation: `beads@b9fabb298:internal/types/types.go:1531-1532`.
- L09-04: beads derives readiness by recursing over `blocks` and `parent-child` edges to a depth of 50.
  Citation: `beads@b9fabb298:internal/storage/schema/migrations/0017_create_ready_issues_view.up.sql:13-22`.
- L09-05: beads states that version ordinals are local and not wire addresses.
  Citation: `beads@b9fabb298:internal/storage/schema/migrations/0068_add_attribution_status.up.sql:28-33`.
- L09-06: beads refuses integers past 2^53-1 before JCS canonicalisation instead of rounding them.
  Citation: `beads@b9fabb298:internal/storage/issueops/version_history.go:381-387`.
- L09-07: beads settles a cell changed on both sides by last-write-wins on `updated_at`.
  Citation: `beads@b9fabb298:internal/storage/versioncontrolops/automerge.go:30-33`.
- L09-08: beads' compaction writes a model summary over the issue description.
  Citation: `beads@b9fabb298:internal/compact/compactor.go:142`.
- L09-09: TerminusDB is Apache-2.0 licensed.
  Citation: `terminusdb@47afccd9:LICENSE:2`.
- L09-10: A TerminusDB commit stores `author` as a free string and the authenticated `user` as an optional IRI.
  Citation: `terminusdb@47afccd9:src/terminus-schema/ref.json:121-132`.
- L09-11: TerminusDB's commit clock starts from `i64::MIN` in each process.
  Citation: `terminusdb@47afccd9:src/rust/terminusdb-community/src/clock.rs:15`.
- L09-12: TerminusDB's branch reset unlinks and relinks the head without writing a commit.
  Citation: `terminusdb@47afccd9:src/core/transaction/ref_entity.pl:349-351`.
- L09-13: nocturne's review approval clears the changeset and does not touch the database.
  Citation: `nocturne_memory@f55f10d:backend/api/review.py:801`.
- L09-14: nocturne's token check passes when no token is configured.
  Citation: `nocturne_memory@f55f10d:backend/auth.py:62-63`.
- L09-15: Graphiti is Apache-2.0 licensed and requires `neo4j` and `openai`.
  Citation: `graphiti@73499b8:pyproject.toml:11-16`.
- L09-16: Graphiti sets an older edge's `invalid_at` to the new edge's `valid_at` in place.
  Citation: `graphiti@73499b8:graphiti_core/utils/maintenance/edge_operations.py:835`.
- L09-17: Graphiti's `EndEdge` only moves `invalid_at` earlier and sets `expired_at` once.
  Citation: `graphiti@73499b8:graphiti_core/ingestion/change_set.py:309-318`.
- L09-18: The Zep open-source repository says it is not Zep's product and Zep Cloud assigns `created_at`.
  Citation: `zep@5e9f35d:README.md:28`; `zep@5e9f35d:ingestion/src/zep_ingest/triples.py:160-163`.
- L09-19: Hindsight caps observation history at 50 entries by default.
  Citation: `hindsight@1c80461ed:hindsight-api-slim/hindsight_api/config.py:2252`.
- L09-20: With no validator, Hindsight keeps every consolidation action.
  Citation: `hindsight@1c80461ed:hindsight-api-slim/hindsight_api/extensions/operation_validator.py:473-474`.

[D02]: ../decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md
[D06]: ../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md
[D07]: ../decisions/2026-12-09-a-work-item-is-a-goal-step.md
[D08]: ../decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md
[D09]: ../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md
[D10]: ../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md
[D14]: ../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md
[D15]: ../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md
[D16]: ../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md
[D18]: ../decisions/2026-12-09-the-review-load-is-measured-before-it-is-capped.md
[D20]: ../decisions/2026-12-09-the-pilot-has-no-offline-queue.md
[D21]: ../decisions/2026-12-09-the-pilot-starts-with-six-reason-codes.md
[D22]: ../decisions/2026-12-09-a-cleared-proposal-reuses-its-dependency-reason-code.md
[R07]: 07-the-lanes-merged-and-checked.md

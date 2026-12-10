---
type: Research
title: "Peer lane 13, Muse Wonder 1.0: permissioned search, ACLs and curation UI"
description: "Permissioned search peers donate ACL, citation and curation patterns, but no peer passes the Role A runtime gates."
---

# Peer lane 13, Muse Wonder 1.0: permissioned search, ACLs and curation UI

## Verdict

No candidate passes Role A as Adopt or Vendor/Fork. The pilot keeps its signed, closed claim model.
Onyx and PipesHub donate the strongest connector ACL patterns. Dify donates hit testing and segment triage.
Xerj donates read-only MCP scoping and abstention for Role B. Glean and Notion donate verification freshness.
Every runtime import fails on license split, heavy stack, or LLM-mutated authority. Port patterns only.

## Cluster census and Role A / Role B scorecard

Role A means product runtime on Workers, TypeScript, Effect, D1, Durable Objects and Better Auth.
Role B means operator and coding-agent tooling. A verdict uses Adopt, Vendor/Fork, Port pattern or Leave.

| Project (@sha) | Verified license | Runtime / stack | Data and storage model | Role A verdict | Role B verdict | Why |
| --- | --- | --- | --- | --- | --- | --- |
| onyx (f8dfc6f6c1) | MIT outside ee, EE inside ee | Python FastAPI, Next.js | Postgres, OpenSearch, Redis | Port pattern | Port pattern | ACL sync is EE only. Stack cannot run on Workers. |
| pipeshub-ai (5f409a8ec) | Apache-2.0 outside ee, EE inside ee | Python, Node, Next.js | Neo4j or Arango, OpenSearch, Qdrant, Kafka | Port pattern | Port pattern | Rich ACL model. Runtime needs a fleet, not a Worker. |
| dify (93b0c19c36) | Modified Apache-2.0 | Python Flask, Celery, Next.js | Postgres, Redis, Weaviate or Qdrant | Leave / Anti-pattern | Port pattern | License bars multi-tenant use. Hit testing is worth copying. |
| Flowise (9291856d) | Apache-2.0 outside enterprise, commercial inside | Node Express, React | SQLite, Postgres or MySQL via TypeORM | Leave / Anti-pattern | Leave / Anti-pattern | Archived. Flow builder has no document ACL or curation queue. |
| quivr (10a6e716) | MIT | Go, Python plugins | Postgres, Weaviate | Leave | Port pattern | Clean license. Go and Weaviate do not fit Role A. Alerts idea ports. |
| FastGPT (25fdbccf3) | Modified Apache-2.0 | Next.js, Node | MongoDB, Milvus or PG vector | Leave / Anti-pattern | Port pattern | License bars similar multi-tenant SaaS. Sync status cue ports. |
| xerj (b4d685ea) | Apache-2.0 | Rust single binary | Local WAL segments, mmap files | Leave | Adopt | No enterprise ACL or review UI. Strong MCP tool for agents. |
| Glean (proprietary) | Proprietary, no OSI license | Hosted service, unverified internals | Hosted index, mirrored source ACLs | Port pattern | Leave | Pattern only. No source, no self-host build. |
| Notion (proprietary) | Proprietary, no OSI license | Hosted service, unverified internals | Hosted pages and databases | Port pattern | Leave | Pattern only. Verified page expiry ports as a design, not code. |

The table states the gate result plainly. Only xerj and quivr carry a clean single license.
Clean license alone does not pass Role A. Runtime fit and human authority also gate the verdict.

## Deep source dives

This section contrasts four codebases with the pilot screens and three settled decisions.
The pilot screens are Needs you, One step's versions, Pulse, Opening evidence and Private measures.
Decision D29 fixes that screen vocabulary. Decision D30 lets any organization admin with a
passkey rule. Decision D11 keeps one support set with labelled sources and no private classes.

### Onyx: document ACL sync, post-query censoring and read-only MCP

Onyx splits its license at the ee boundary. Code outside ee uses MIT. Code inside ee uses the
Onyx Enterprise License, which needs paid seats in production. The split matters because the
permission sync engine lives on the EE side. A Role A fork of the MIT tree alone gets document
rows without the source ACL sync that makes enterprise search safe.

The core ACL value is `DocumentAccess`. It holds user emails, groups, external emails and
groups, plus an `is_public` flag. The MIT path builds it with empty groups. The EE path returns
a superset. Query code then filters the index, and a second function censors chunks after
retrieval for the asking user. That two-layer shape is the donor pattern: filter before
ranking, then censor again before the model or the screen sees a chunk.

Connectors use a checkpoint contract. A connector loads documents for a time window from a
saved checkpoint and returns the next checkpoint. A permission variant loads with permission
sync in the same pass. Indexing therefore advances content and access together, and a failed
permission pass leaves the last good ACL in place. The design never widens access on failure.

Citations run through a stream processor. It maps citation numbers to searched documents,
holds back partial markers, and renders links, keeps markers, or removes them by mode. The
processor tracks every seen citation even when it removes the marker. That tracking supports
an audit list of what the answer claimed to use.

The MCP server exposes search as a read-only tool. Its search tool can run with retrieval
only, which skips query expansion and document selection by a model and returns ranked
sections with context. That mode matches Goal 2 well: an agent reads accepted material, and
no model step rewrites the result on the way out.

Contrast with the pilot. Onyx answers with model-written prose plus citations. The pilot
answers with structured fields and a closed reason, rendered by `Sentence.rules.ts`. D10
bars agent prose from publications, so Onyx answer prose is an anti-pattern for Role A.
Onyx also lets a model select documents. The pilot lets probes and a passkey ruling select
what counts. Keep Onyx ACL sync and retrieval-only MCP. Leave its chat answer path.

For `OpenEvidence`, Onyx shows the missing cue. Its source panel opens the cited document,
but opening does not recheck a stored digest at a fixed commit. The pilot already states
that opening evidence does not verify a claim. Add the digest match line to Opening evidence
before adding any Onyx-style source browser.

### PipesHub: inherited grants, fail-closed ACL reads and citation stripping

PipesHub also splits its license. The root file grants Apache-2.0 outside ee folders and
reserves ee files under the PipesHub Enterprise License. Its permission sync has a licence
gate in code: without a key, a company connector stays limited to its creator. A pilot that
copied the connector layer would copy a paid gate with it. Port the model, not the code.

The permission model is the richest in this lane. Roles are READER, WRITER and OWNER.
Entities are USER, GROUP, ROLE, ORG, TEAM, DOMAIN, ANYONE and ANYONE_WITH_LINK. Connector
domain and link shares name an entity but write no grant. Access resolution ranks paths
from DIRECT out to KNOWLEDGE_BASE_TEAM and picks the highest role on the nearest path.
That order states inheritance as data, not as folder convention.

The Box connector shows the fail-closed rule. A collaborator read is FULL, REFUSED or
PARTIAL. Only a FULL read may replace stored grants. A refused or partial read keeps the
stored grants and never writes an empty list. A full sync would otherwise read the empty
list as "nobody" and erase access, or read a partial list as complete and widen it.

Citations get the opposite treatment from Onyx. PipesHub rewrites engine citations to the
records the run actually read, and removes and counts every citation that names no such
record. A private history replay also strips old citation links, because a link that was
valid for one viewer may leak a record name to another. Both rules fit D11: labels travel
with the pointer, and a later reader never inherits an earlier reader's evidence view.

Contrast with the pilot. PipesHub runs an agent loop that plans, searches, reads and
answers. The loop holds authority over what the answer says, checked only by citation
stripping after the fact. Goal 2 holds that authority in the WorkItem aggregate and the
passkey ruling. The citation stripper still ports: `OpenEvidence` and any later export
should drop a citation whose pointer the current reader may not open, and should count
the drop on Private measures instead of hiding it.

PipesHub needs Neo4j or Arango, OpenSearch, Qdrant, Kafka, Redis and Postgres. That fleet
cannot fold into D1 projections and one Durable Object per step. Role A takes the grant
ranking and the FULL-only replacement rule for the later connector plane. Nothing else.

### Xerj: scoped MCP tools, token budgets and abstention

Xerj carries a clean Apache-2.0 license and ships as one Rust binary. Its engine stores
WAL segments with mmap reads. It has no enterprise ACL sync, no review queue and no
curation screen. It therefore fails Role A on function, not on license.

Its MCP crate is the donor. The server exposes twenty-three tools over stdio. Over HTTP it
serves a named read-only set by default, including search, memory recall, brain ego and
status. Write tools such as memory store and brain link stay out unless the operator
passes an allow-writes flag. A bearer token guards non-loopback binds, and a short token
fails at startup. That default mirrors D14: the MCP server stays read-only, and the CLI
carries the propose scope.

Memory tools use namespaces. Store writes one namespace. Recall reads one namespace by
keyword, meaning or vector, with an optional graph coupling. Brain tools take an `as_of`
instant and replay what the brain believed then. The shape resembles the pilot two-clock
read, but without rulings: any writer may store a memory, and no passkey accept turns it
into a version. Recall is retrieval, not publication.

Query-1 adds abstention. It returns UNKNOWN when data cannot support an answer and
CONFLICT when facts disagree. The pilot already refuses `Unknown` as a claimable state
under D24, and its fold returns Not known. Xerj still improves wording at the read edge:
a read that cannot answer should say why it abstains, in the closed vocabulary, rather
than returning an empty list that looks like Not blocked.

Contrast with the screens. Xerj has no Needs you queue and no Behind or Challenged mark.
Its token budget rule does help Goal 2 reads: a text answer shrinks passages before it
drops a file, and it counts a token as four bytes. Port that budget order to CLI and MCP
reads so a long evidence list degrades by shortening excerpts, never by dropping the
pointer or the digest state.

Role B may Adopt Xerj as an agent tool beside the pilot. It indexes code and docs for
bots over MCP today, and its read-only HTTP default is safe to run locally. It must
never write knowledge versions. Writes stay on the propose CLI with `knowledge:propose`.

### Dify: dataset curation, segment toggles and the hit-testing workbench

Dify uses a modified Apache-2.0 license. The added terms bar operating a multi-tenant
environment without written authorization and bar removing console logos. The pilot is
an organization-tenanted product in `apps/model`. That term alone fails the Role A gate,
even before stack fit. Any Dify code import also drags the logo and tenancy terms with it.

Inside that trap sits the best curation workbench in this lane. A dataset holds a
permission enum that defaults to ONLY_ME, an indexing technique, an embedding model and
a retrieval model with search method, reranking, top k and score threshold. A document
splits into segments. Each segment holds content, an enabled flag, tokens and a hit
count. An operator edits, enables or disables one segment without reindexing the rest.

Hit testing closes the loop. The console route runs a test query against the dataset and
returns ranked records. The web page keeps the query, the result list and prior records
on one screen, with loading and error states. An operator changes a segment or a
retrieval setting, reruns the same query, and sees the effect at once.

Contrast with `apps/knowledge`. The pilot queue rules on proposals for one step at a
time. It has no screen that asks "which versions would this question return today" across
steps. Dify hit testing fills that gap without touching authority: a workbench that runs
`GetWorkItem` and `ListOpenBlockers` at chosen `validAt` and `knownAt`, shows the fold
inputs, and records the query on Private measures. No segment edit exists, because a
version is never edited. The toggle analogue is Withdraw, which already needs a touch.

Dify curation also shows the failure to avoid. A segment editor lets an operator rewrite
chunk text that the model then quotes as source truth. In the pilot that edit would be
an LLM-mutated authority breach in human form: evidence text must stay at its pointer
and digest. Port the workbench layout and the enable or disable triage gesture only.
The gesture maps to returning a proposal with a closed return reason, not to editing it.

## Proprietary baselines (Glean, Notion)

This section uses vendor documentation found by web search. It marks hosted behavior as
documented, not source verified. No proprietary code was read, and no SHA exists to cite.

### Glean: mirrored ACLs at query time and owner verification

Glean documents that connectors crawl content with its source ACLs, groups and roles,
and that query time checks the signed-in identity against the mirrored permissions
before returning results or citations. It also documents permission propagation per
connector, for example OneDrive and SharePoint, enforced at query time. Answers and
citations stay scoped to authorized content. That is the same two-layer claim as Onyx,
run as a hosted service: sync the ACL, enforce it when the question arrives.

Verification is the second pattern. Glean documents a feature where an owner confirms
a document is accurate and current, sees verification tasks, and gets reminders to
reverify. Deprecated documents can still surface, and Glean cannot edit the source
file. Freshness therefore lives as a badge and a task list beside the source, not as
a new version of the source. Search date filters and official source marks support it.

For the pilot, the badge must not become a state. A verified mark that outranks the
fold would add a second authority beside the passkey ruling. Port verification as a
queue cue only: a version whose cited pull request or plan row changed since accept
shows Challenged, and the owner of the step gets the recheck task. The ruling and the
two clocks keep sole authority over the answer.

### Notion: verified wiki pages, owners and database views

Notion documents wiki verification directly. A page owner verifies a page until a
chosen time or indefinitely. When verification expires, Notion notifies the owner in
the inbox and by email to review and reverify. Wikis carry default properties for
owner, last edited date, tags and verification. Verified pages rank ahead in search
and question answering. Pages outside a wiki may also carry verification.

Notion also splits surface by shape. Prose pages hold narrative. Databases hold rows
with properties, and views filter and sort those rows. Notion AI respects page and
teamspace permissions at read time, so a database view never widens what a reader may
open. The split maps cleanly to the pilot: versions are database rows with closed
fields, and the prose note reaches Benjamin only. A view may group the queue, but it
may not invent a field or a word outside D29.

The expiry cadence is the portable part. A verified page carries an owner and a date,
and expiry creates work for that owner. The pilot has no page owner today. Its owner
analogue is the ruler who accepted the version, plus the goal owner named in the plan.
A later freshness gate may assign each long-lived version a reverify owner and a date,
shown on One step's versions. Expiry raises a challenge proposal. It never unpublishes
a version by itself, because D09 corrections stay Changed or Refuted by a ruling.

## Donor blueprints

### 5a. Candidate pilot changes (Goal 1-3)

Part (i) lists proposed reversals. Each needs a new decision that supersedes the named
decision. None lands by this report alone, and Goal 1 code must not assume any of them.

- Supersede D11 in part: add Private and Released source classes before a second human
  reader exists, so connector evidence can land pre-labelled. Cost: new pointer rules,
  new queue counts and new `OpenEvidence` refusal cases in Goal 2. Benefit: later planes
  avoid relabelling history. This report advises against it until a second reader is named.
- Supersede D09 in part: allow a bounded validity end on verified versions, so freshness
  expiry can close a version without a correction ruling. Cost: the fold gains an end
  rule and T-17 gains expiry cases. Benefit: Notion-style expiry becomes a state, not a
  cue. This report advises against it. Expiry as a challenge keeps one correction path.
- Supersede D02 in part: admit a named second ruler during the pilot month, so D30
  authority runs on two people before Goal 3 ends. Cost: queue and measures split by
  ruler, and self-accepted marks need a second identity in stories. Benefit: multi-person
  gates de-risk early. This report holds it for Benjamin to trigger by naming the person.

Part (ii) lists upgrades that reverse nothing. Each fits Goals 2 and 3 as written.

- Queue triage ergonomics: sort Needs you by oldest `submittedAt`, then by Challenged,
  then by Behind. Show probe state as Holds, Fails or Could not check per D29. Keep one
  touch per ruling. Add no bulk accept, per D18.
- Evidence inspection: on Opening evidence, show pointer, source label, digest state and
  one line that states opening does not verify. Add a "cite count" that counts sources,
  not sessions, per D11. Drop any citation a reader may not open, and count the drop.
- Staleness cues: mark a version Challenged when its cited probe fails on recheck, and
  show days since `recordedAt` on One step's versions. Expiry dates stay off the version.
  The cue routes work. It never changes the fold answer.
- Retrieval hit testing: add a Goal 3 workbench that runs `GetWorkItem` at picked times,
  lists the versions the fold kept and dropped, and logs the query on Private measures.
  Copy the Dify screen shape. Store no editable segment and no free-text index.
- MCP read shape: keep read-only tools, add a retrieval-only mode that skips any model
  step, and apply a token budget that shortens excerpts before it drops pointers. Port
  the Xerj budget order. Writes stay on the CLI propose route under D14.
- Private measures: add citation drops, hit-test runs and recheck challenges per period.
  Keep per-agent numbers on the private page only, per D19. The pulse gains no new field.

### 5b. Later-gate blueprints (Planes 0-5)

The destination names six planes: retained evidence, deterministic projections,
bitemporal claims, curated memory, governed reads and background improvement. Each
blueprint below waits for its gate and states the donor it ports.

- Plane 0, retained evidence: when a connector lands, store its ACL read beside the
  pointer. A read is FULL, REFUSED or PARTIAL. Only FULL replaces stored grants. Port
  the PipesHub Box rule and the Onyx checkpoint pass, so content and access move together.
- Plane 1, deterministic projections: project grant paths into D1 with the ranked path
  order, DIRECT first and KNOWLEDGE_BASE last. A projection row names the winning path.
  A reader can then explain access in one line. No graph store enters Role A.
- Plane 2, bitemporal claims: keep Changed and Refuted corrections. Add verified
  freshness as metadata on a version: owner, verified until, and last recheck result.
  Expiry submits a challenge proposal through `ProbeRecheck`. It never edits a version.
- Plane 3, curated memory: admit team spaces only when Benjamin names a second ruler
  under D30. One organization stays one tenant. Private and Released classes arrive
  with that reader, by superseding D11 then, and each class shows on the queue counts.
- Plane 4, governed reads: enforce access twice, once in the D1 filter and once by
  censoring pointers the reader may not open. Port the Onyx two-layer shape. A censored
  pointer renders as a dropped citation count, never as excerpt text.
- Plane 5, background improvement: run hit testing on a schedule over sampled goals.
  Log misses where the fold answer differed from a hand count. A measured miss rate,
  not a peer feature list, gates any keyword or vector retrieval.

## Anti-patterns, license traps and curation-UI failure modes observed in source

License traps come first, because they void otherwise sound patterns.

- The EE split trap: Onyx and PipesHub place permission sync behind an enterprise
  license. A team that builds on the open tree and enables sync later discovers the
  safe path was never open. Flowise repeats the shape in its enterprise folder. Check
  which folder holds the feature before praising the license on the root file.
- The modified Apache trap: Dify and FastGPT add tenancy and logo terms to Apache-2.0.
  The added terms bar the exact multi-tenant product the pilot plans. "Apache based"
  in a readme does not mean OSI approved. Read the first page of the LICENSE file.
- The archived donor trap: Flowise states it is archived. Its visual flow canvas has
  no document ACL, no citation lock and no review queue. A canvas that wires a model
  straight to a store also breaks D10, because node text becomes published prose.

Curation and answer failure modes follow from the source, not from marketing pages.

- Model-selected authority: Onyx and PipesHub let a model expand the query, select
  documents and write the answer. Citation code then repairs the result. The pilot
  inverts that order. Probes and a signed ruling select first. Text renders last.
- Editable segment truth: Dify lets an operator edit segment text and toggle it live.
  The index then serves human edits as source fact, with no digest and no version.
  The pilot keeps evidence at a pointer. The only edit path is a new proposal.
- Citation leakage across viewers: a citation valid for one reader names a record
  another reader may not open. PipesHub strips such links on replay and counts
  invented citations. Any export or history view that skips that strip leaks names.
- Partial ACL overwrite: writing grants from a refused or partial read erases or
  widens access. Both Onyx and PipesHub guard this in code. A connector that treats
  an empty grant list as truth will fail closed in the wrong direction: it will lock
  out owners, or a retry will widen access to anyone. FULL-only replacement avoids both.
- Eventual ACL lag: synced permissions change after the next sync and index pass.
  A screen that claims instant revocation lies. Show last sync time on any later
  connector surface, and keep the pilot probe recheck as the freshness signal.
- Verification badge as rank: Notion ranks verified pages ahead. In the pilot a
  badge that reorders fold answers would outrank `validAt` and `knownAt`. Keep
  freshness as a cue and a task. The fold and the ruling stay the only rankers.

## Sceptic claim ledger (L13-01 .. L13-20)

Each claim is falsifiable in the cited source. A reader who opens the line can refute it.

- L13-01: Onyx licenses ee content under its Enterprise License and the rest under MIT.
  Citation: onyx@f8dfc6f6c1:LICENSE:5.
- L13-02: Onyx censors retrieved chunks per user after retrieval.
  Citation: onyx@f8dfc6f6c1:backend/onyx/access/access.py:159.
- L13-03: Onyx `DocumentAccess` carries `is_public` beside user and group sets.
  Citation: onyx@f8dfc6f6c1:backend/onyx/access/models.py:155.
- L13-04: Onyx connectors load from a checkpoint and return the next checkpoint.
  Citation: onyx@f8dfc6f6c1:backend/onyx/connectors/interfaces.py:357.
- L13-05: Onyx has a permission-sync checkpoint connector variant.
  Citation: onyx@f8dfc6f6c1:backend/onyx/connectors/interfaces.py:394.
- L13-06: Onyx MCP search offers a retrieval-only mode that skips model steps.
  Citation: onyx@f8dfc6f6c1:backend/onyx/mcp_server/tools/search.py:351.
- L13-07: PipesHub grants Apache-2.0 outside ee folders and reserves ee files.
  Citation: pipeshub-ai@5f409a8ec:LICENSE:9.
- L13-08: PipesHub ranks access paths from DIRECT to knowledge base scope.
  Citation: pipeshub-ai@5f409a8ec:backend/python/app/models/permission.py:31.
- L13-09: PipesHub Box reads classify as FULL, REFUSED or PARTIAL by status.
  Citation: pipeshub-ai@5f409a8ec:backend/python/app/connectors/sources/box/acl.py:28.
- L13-10: PipesHub converts only collaborations created on the item into grants.
  Citation: pipeshub-ai@5f409a8ec:backend/python/app/connectors/sources/box/acl.py:67.
- L13-11: PipesHub rewrites citations and removes ones that name unread records.
  Citation: pipeshub-ai@5f409a8ec:backend/python/app/harness/engines/engine_citations.py:311.
- L13-12: Xerj HTTP MCP serves a named read-only tool set by default.
  Citation: xerj@b4d685ea:engine/crates/xerj-mcp/src/http.rs:79.
- L13-13: Xerj HTTP MCP withholds write tools unless writes are allowed.
  Citation: xerj@b4d685ea:engine/crates/xerj-mcp/src/http.rs:120.
- L13-14: Xerj memory store and recall tools target one namespace each.
  Citation: xerj@b4d685ea:engine/crates/xerj-mcp/src/lib.rs:36.
- L13-15: Dify uses a modified Apache-2.0 license, not stock Apache-2.0.
  Citation: dify@93b0c19c36:LICENSE:3.
- L13-16: Dify bars multi-tenant operation without written authorization.
  Citation: dify@93b0c19c36:LICENSE:7.
- L13-17: Dify segments carry an enabled flag and a hit count for curation.
  Citation: dify@93b0c19c36:api/models/dataset.py:578.
- L13-18: Dify hit testing runs as a console route per dataset.
  Citation: dify@93b0c19c36:web/app/components/datasets/hit-testing/index.tsx:61.
- L13-19: Flowise states the project is archived in its readme.
  Citation: Flowise@9291856d:README.md:20.
- L13-20: FastGPT adds a multi-tenant SaaS bar on top of Apache-2.0.
  Citation: FastGPT@25fdbccf3:LICENSE:7.

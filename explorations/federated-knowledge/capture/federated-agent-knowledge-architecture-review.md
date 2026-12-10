---
type: Capture
title: "Federated agent knowledge architecture, design review"
description: "The design review and context seed for this exploration (source file: Federated-Agent-Knowledge-Architecture-Review.md), copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Federated agent knowledge architecture
## Design review and context seed for the inventory-import exploration

**9 December 2026 · For the builder, engineering colleagues and the local exploration agent**

Build the first release around one question a second person can answer: **“What is blocking this work, who can resolve it, and what evidence can I open?”** A developer should be able to capture a discovery offline, propose a team-visible version, and see what was accepted or returned for correction. A team lead should see the blocker once, even if several agents reported it. After a correction, both should be able to distinguish what was true then, what the team knew then, and what they may see now.

That workflow exercises the commitments in both attachments: event sourcing, private workspaces, explicit promotion, agent writes, shared operational state, multiple projections and source-grounded answers. It yields a useful product before the full ontology, connector estate or retrieval stack is complete. I would fund the bridge from **verified source span → scoped claim → authorized decision → correctable answer** first. Both repositories already contain parts of it.

### Decisions that change the plan

| Decision | Recommendation | What would change it |
|---|---|---|
| Package work | Continue with draft **#1509**. Its head specifies 36 owned ports, six waves, one PR and separate integration goals. Keep the package scope independent of what the first application loads. | A newer recorded owner decision or PR revision. [Port specification][port] · [Plan][portplan] |
| Alchemy | Keep Alchemy Domain on the governance path. Evaluate the ontology PR against a small expected-results suite in an isolated branch. An unconditional repin conflicts with an active release-migration goal. | A release that satisfies the contract, or an explicit decision reconciling the two goals, plus passing adapter checks. [Release migration][offpin] · [Ontology PR][alpr] |
| Authority | Each source owns its native facts. The vault owns its sanitized captures, accepted commands and publication decisions. Each answer identifies the relevant authority and revision. | A domain explicitly delegates ownership, for example by adopting the vault as its system of record for blocker decisions. |
| Local storage | Reuse DuckDB/Parquet for Witness and analysis. Start with a durable local journal and outbox, with SQLite a practical candidate. Benchmark existing DuckDB reads before adding a second serving index. | One engine meets durability, freshness, search and concurrent-use requirements more simply on the target machine. [Existing driver][duckdriver] · [SQLite WAL][wal] |
| Formal model | Keep full PROV-O coverage as a destination. Ship a documented subset for this workflow and track the rest in a conformance matrix. | A named interchange consumer or failing competency question requires another construct. [W3C PROV-O][prov] |
| Leadership view | Start with a workstream’s open blockers, distinct affected items, owners, coverage and freshness. Permit drill-down through authorized sources. | A second workflow reveals a different decision, such as whether a customer remains blocked after a fix merges. |

## 1. What the attachments establish, and what the repository changes

The *Federated Agent Knowledge Architecture* seed supplies six responsibilities: retained evidence, deterministic projections, bitemporal claims, curated memory, governed reads, and background improvement. The *Agent Knowledge Vault* transcript adds three publication scopes (personal, team/repository, organization), four kinds of information (trace, operational state, digest, canon), offline intents, Obsidian round trips, legacy ingestion, dreaming and Alchemy’s ontology work. These dimensions answer different questions. A blocker can be personal or team-visible. An organizational digest can be provisional. A private note can contain a well-supported fact. Represent audience, authority, lifecycle and kind independently.

The human turns clarify the priorities. Vault lines 40 and 130 describe private knowledge that can become shared knowledge and reveal the state of work. Line 194 makes Markdown one projection among peers. Lines 319, 330, 407, 462, 532 and 1089 ask for a research seed, full PROV-O, grounded extraction, repository reuse, offline operation and a serious investment in Alchemy. The initial seed puts a formal thin thread first (lines 305–321). The transcript’s v3 puts the organizational pulse in goal nine (lines 1297–1314). V3 breaks in the middle of its third federation tier and resumes at Q15; v2 and the earlier exchanges supply the missing design context. The final prompt in the transcript describes proposed work.

| Evidence checked on 9 December | Architectural consequence |
|---|---|
| At inventory-import snapshot `585c002`, agent-record, agent-briefings, documents-graph and agent-outcomes are marked done. Their specifications describe locally scrubbed harness-native captures, rebuilt tables and read-only MCP, plain typed Markdown, and outcome measurements with explicit unknowns. | Make the first integration consume these existing records. Keep the checked Markdown authoring format. Export RDF through a projection. Give proposal submission a capability separate from the existing read service. [Record][record] · [Briefings][brief] · [Documents][docsgraph] · [Outcomes][outcomes] |
| Draft #1509 at `6534b28` is a planning PR at the inspected head. Its head records owned ports, the whole brief, the capability package kind, migration of NLP observability and one PR. Port commits wait for the modeling-ports prerequisite. The head plan supersedes older PR-body wording about separate PRs. | The transcript’s hash-pinned vendoring recipe and new-goal prompt are stale for these packages. The plan estimates about 180,000 source lines and 109,000 test lines. Preserve six independently checkable waves within the agreed PR. Introduce callers in separate product work. [Scope and census][port] · [Sequence][portplan] · [Ownership decision][ownership] |
| At beep-effect `4ea8140`, ClaimCore separates the proposition from human attestation and scoped admission. Admission defines trusted verification interfaces. ClaimLog handles supersession and derivation closure. VerifiedTextAnchor binds a span to a text identity. | Supply the actual identity service, policy evaluator, source resolver and organizational decision in inventory-import. Reuse these contracts when available. Deserializing an attestation or verifying an offset cannot authorize publication. [ClaimCore][claimcore] · [Admission][admission] · [ClaimLog][claimlog] · [VerifiedTextAnchor][anchor] |
| The target manifest pins Effect 4.2.1 and DuckDB’s Node API 2.0.1-r.1. Its Alchemy pin coexists with an active goal to adopt npm releases. That goal reports its December 3 check covered 182 imports. Upstream ontology #3873 is open and draft at `62821d8`. | Pin comparison work to exact revisions. The ontology-specific Mention was removed at that head. Keep the current Domain/AI interfaces, the draft ontology interface and installed capabilities distinct. The eight groups in an upstream review are review findings; this review inspected selected paths and did not reproduce those findings in a running deployment. [Manifest][manifest] · [Release migration][offpin] · [PR][alpr] · [Commit][mention] · [Review][review] |

## 2. The first workflow and its authority boundaries

A developer records an integration problem while disconnected. The private capture holds a scrubbed session excerpt. The developer proposes a team blocker citing a shareable ticket excerpt, with owner and scope. A second person with the right role accepts that exact revision. Two sub-agents also observe the ticket. The lead sees one blocker with three observations. A later correction clears it effective yesterday. A reader can ask both “what did we believe yesterday?” and “what do we now know about yesterday?” A revoked reader cannot recover evidence by asking the historical question.

```mermaid
flowchart TD
    Private["Personal capture"] --> Proposal["Shareable proposal"]
    Ticket["Team ticket or decision"] --> Proposal
    Proposal --> Gate{"Authorized for this revision and audience?"}
    Gate -->|No| Return["Return to author"]
    Gate -->|Yes| Accepted["Team event and receipt"]
    Accepted --> Team["Governed team views"]
    Accepted --> Release["Organization publication decision"]
    Release --> Pulse["Organization pulse"]
    Policy["Current access and evidence scope"] --> Team
    Policy --> Pulse
```

| Stage | Persistent record | Required behavior |
|---|---|---|
| Capture | Source identity and revision, permissible representation, digest, selector, coverage receipt and permission reference | Apply source policy before durable capture. A hash identifies a particular representation. Preserve its identity through normalization and redaction. |
| Propose offline | Command ID, fields, expected aggregate revision, audience, evidence IDs and submitting identity | Personal writes commit locally. Shared writes display **queued** until the shared authority accepts them. A file watcher can submit an edit proposal. |
| Accept or reject | Authenticated decision, precise claim digest and revision, audience, authority sequence and receipt | Recheck permission, evidence eligibility and revision at commit. Persist event, idempotency receipt and outbox notification transactionally or through a recoverable equivalent. Preserve rejected work so its author can amend it. |
| Project | Claim history, current blocker view, Markdown, JSON-LD and search records with checkpoints | Key the blocker to the work item and preserve distinct observations. A finished agent run or merged PR can supply evidence. The team’s resolution rule determines closure. |
| Answer and correct | Evidence opened for this request, per-claim supports, effective and knowledge cutoffs, coverage | Recheck permission on citation open. Propagate corrections and withdrawals through views, caches and exports. Keep personal scratch private unless separately released. |

Alchemy documents optimistic updates and server-decided offline intents. Device-authoritative multiwriter merging requires different machinery. Give personal and shared streams different authorities. For shared events use a per-stream revision assigned by its authority, stable command ID and payload digest. A time-sortable UUID cannot order conflicting writes across devices. On a stale revision, show the proposed and current fields and obtain a fresh decision for a material change. Editing `status: ratified` in Markdown cannot establish who approved which revision for which audience. [Alchemy local-first guide][localfirst] · [UUIDv7][uuid] · [Event sourcing guidance][events]

**Make replay precise.** Persist the permitted source representation and the exact output of nondeterministic extraction or review. A parser, ruleset, prompt or model upgrade creates a new derivation. A rebuild of an accepted view uses the recorded outputs. Rerunning a model on the inputs is a new experiment. For a projection change, build beside the live version at a fixed watermark, compare outputs, then switch readers. Record event schema versions, projector versions and decoding rules for old events. Human approvals and past policy decisions are additional inputs that cannot be reconstructed from source text.

**Authority has a business meaning.** The ticketing system can establish that a ticket closed. A customer contact can report that onboarding remains blocked. Keep both statements, with source, speaker, time and scope. A third assertion, “the account can resume onboarding,” needs a defined owner or resolution rule. This keeps the graph useful to sales and support when engineering and customer status diverge.

## 3. Provenance and time that survive real examples

| Proposal in the seeds | Change and test |
|---|---|
| A briefing Bundle `prov:used` the evidence. | In PROV-O an **Activity** uses an Entity. Model an AnswerRun that uses the source and generates an Answer Entity. A named Bundle can describe their provenance. Check domain, range and disjointness on this example. [PROV-O][prov] |
| A citation is valid if it belongs to the opened set. | Empty citations pass that test. A real citation to “we did **not** approve X” also passes for a false approval. Bind each material assertion to a permitted passage, structured value or reproducible query. Check attribution, polarity, qualifications and support. Distinguish a reported denial from a hypothetical approval. [Agent Zero Memory][agentzero] |
| A possible match uses `prov:alternateOf`; ordinary correction invalidates the original source. | Keep candidate pairs as proposals carrying evidence. Emit the stronger relationship after resolution. Close the accepted version’s interval on correction. The earlier source can remain available for audit under current policy. Reserve PROV invalidation for cessation of the modeled entity. [PROV-O][prov] · [PROV constraints][provconstraints] |
| Capture, occurrence, validity and knowledge time can be inferred from PROV timestamps. | Store capture time, occurrence time when known, the effective interval, and the authority’s recorded version interval. Query by `valid_at` and `known_at`. Apply current read permissions separately. Represent unknown times and coexisting disputed claims. |
| All consumers can reuse the same character offsets. | W3C Web Annotation uses Unicode code points. In `A😀B`, the `B` is [3,4) in JavaScript UTF-16 and [2,3) in code points. Persist text identity, coordinate unit, transformation version and quote context. Retain page and rectangle or start/end time for scans and recordings. [Web Annotation][webanno] · [Existing anchor][anchor] |

**Give full PROV-O a coverage map.** Track starting-point, expanded and qualified terms against intended producer, serializer, consumer, example and round-trip test. Distinguish supported interchange terms from terms emitted by the first release. Start emissions with Entity, Activity, Agent, generation, usage, derivation and attribution. Add qualified associations, plans, delegation and bundles as named queries need them. A highlight, account or blocker is instance data. Changing the definition of “blocker” changes the schema. Separate ratification of a fact from ratification of an ontology change. [PROV-O][prov]

| Verification layer | Question it can answer |
|---|---|
| Effect Schema and application checks | Does the command have the expected shape, current revision and source identity? The trusted admission service must separately authenticate the actor and authorize the operation. |
| SHACL and graph lint | Does this graph have required fields and identifier forms? Pin the entailment regime. Test missing citations, missing source revisions and prohibited instance blank nodes here. [SHACL][shacl] |
| OWL 2 DL, pinned imports, ROBOT/HermiT | Is the selected vocabulary consistent, and does it imply a forbidden classification? Select HermiT explicitly and test positive and negative controls. Missing assertions under open-world semantics do not prove absence. A lint failure and a logical inconsistency are different test outcomes. [ROBOT][robot] |
| SPARQL and operational SQL | Can the permitted data answer a competency question? Run common expected results across the declared shared subset of each backend. Track supporting facts and rule versions for inferred triples so withdrawals propagate. |
| Alchemy Verify/Prove | Does a modeled transition preserve a stated invariant under the proof’s assumptions or bounded exploration? Exercise deployed storage, authorization, recovery and erasure separately. [Alchemy verification source][verify] |

Keep gist as the seed’s upper-model anchor where it already applies. Add ORG for organization and membership, SKOS for controlled vocabularies and Web Annotation for source selectors. Introduce CRM or FIBO concepts when a sales question needs them. DPV and ODRL can describe purposes, permissions and prohibitions; executable policy must enforce them. Test a named scenario across the formal vocabulary, closed-world operational view and least-privileged reader. Defer additional reasoners and the Iceberg catalog until a named workload demonstrates a gap. [ORG][org] · [SKOS][skos] · [DPV][dpv] · [ODRL][odrl]

## 4. Technology choices for local and shared operation

| Component | First choice and trade-off |
|---|---|
| Local persistence and search | Use a single local writer for the journal/outbox. SQLite transactions and FTS5 are candidates for interactive edits. Existing DuckDB snapshots are the starting point for analysis. Both may coexist with one authority and rebuildable projections. Measure whether one engine covers both workloads. DuckDB 2.0 FTS defaults to a static index and offers opt-in incremental maintenance with identifier constraints. Its persistent HNSW path is experimental. Verify the installed build, cold offline extension availability, freshness after deletion and restart recovery. [SQLite][wal] · [FTS5][fts5] · [DuckDB FTS][duckfts] · [DuckDB VSS][duckvss] |
| Retrieval | Resolve exact identifiers, time, access and scope. Compare lexical search plus joins against filtered exact dense search and a hybrid ranker. Give code identifiers, paraphrases and historical queries separate error breakdowns. Add approximate nearest-neighbor indexing where exact scanning misses a measured latency target. Compare permitted-result recall to exact search at different permission selectivities. |
| Shared authority and analytics | Use the existing Alchemy/Cloudflare pattern for the first shared decision where available. Keep payloads and disposable views separate. Add a shared relational index for demonstrated team concurrency or rebuild-time needs. Postgres row-level security is a candidate; verify that the serving role is subject to policies. Add a lake for a measured cross-team query, retention or cost requirement. [Alchemy local-first][localfirst] · [Postgres row security][rls] |
| Alchemy ontology | Compare draft in-memory evaluation and one serving backend on schema evolution, exact numeric IDs, single-value retractions, authorized relationship visibility, replay and latency. Record the SHA for each result. Preserve portable vocabulary, query contracts and source anchors. Use typed Domain interfaces for the pilot. [PR][alpr] · [Reviewed source][readts] |
| Knowledge frameworks | Run Graphiti as a bounded challenger on the same scrubbed temporal and ambiguous-identity fixtures. Compare effort to obtain the first cited answer and withdraw an indexed fact. Adopt where offline execution, scoped access and export work with less maintenance. Keep HASH and additional graph engines as references until a concrete gap emerges. [Graphiti][graphiti] |
| Coding context | Start from the current tree and installed dependency. Record dirty-worktree or file digest, package version and registry integrity, plus source commit when verified. opensrc’s documented fallback can select latest; an upstream tag alone does not identify installed bytes. Trail’s structural build and its optional model-generated deep pass need different assurance labels. Store learned procedures with applicability conditions and a verification step. Keep pre-edit guidance advisory until outcome tests support it. [opensrc][opensrc] · [Trail-Code][trail] |
| Agent interfaces | Retain the trusted personal read-only briefing MCP. For team and leadership clients expose typed operations such as “open blockers,” “history of this item” and “open this support.” Give proposal workers scoped write access through a separate service. Free-form read-only SQL over a privileged database still exposes data and engine capabilities. Isolate genuinely required ad hoc SQL over an already-authorized snapshot. [Briefings][brief] · [DuckDB security][ducksecurity] · [MCP authorization][mcpauth] |

**Size the workload before choosing distributed infrastructure.** Record events per day, authorized scope, concurrent editors, device RAM, offline retention, maximum disconnection, citation-open latency and rebuild time. One million 768-dimensional float32 vectors occupy about 2.86 GiB before the graph, text, metadata or duplicate snapshots. Measure cold and warm behavior. Require capture, baseline search and cached-source reads with egress disabled and essential assets prepared. A disconnected remote connector should report queued or unavailable.

## 5. Intake, source fidelity and background agents

Use an ingestion contract shared by live capture and backfill. A receipt identifies the source tenant and native object, revision, authorized scope, representation digest, parser and configuration, selector and coverage state. Store an admissible source or an explicit reference-only receipt according to policy. Separate item discovery, capture, parsing, candidate extraction and admission. An unreadable or partially parsed item should be visible in the coverage report; it cannot establish that the source contains no relevant information.

| Source | Capture and processing rule | Fixture that can falsify it |
|---|---|---|
| Repositories and agent sessions | Preserve locally scrubbed native records, code revision, worktree state, parent/child run IDs and the permitted selector. Count independent underlying artifacts. Ten agents quoting one log are one line of evidence. | Same failure in a parent, two child agents and a forwarded excerpt; one blocker, attributable observations, no inflated support count. |
| Papers, web documentation and videos | Route alphaXiv, Firecrawl and a transcript adapter through a local capture queue. Keep paper version, page, site capture parameters or video time range. Store the human note, an AI overview and the primary passage as separate records. A highlight color expresses a reader’s interpretation. Capture permitted full text or excerpts for offline access. | alphaXiv can default to a generated report. Its per-paper notes cap returns oldest highlights first and can omit newer ones. Caching earlier results cannot recover unseen highlights. Mark the sync partial, and do not infer deletion from omission. A changed Firecrawl snapshot starts a reviewable derivation. [alphaXiv MCP][alphamcp] · [Firecrawl changes][firechanges] |
| Email, tickets, meetings and SaaS | Backfill by source scope. Commit object records and receipts before advancing the cursor. Track source revisions, access changes, delete markers and replay idempotency. Preserve quote boundaries, speaker attribution and attachment permissions. | A cursor expires, the same PDF appears in private and team mailboxes, and a later message quotes a rejected proposal. Gmail can require full sync on an expired history cursor. Reconcile with current grants before interpreting disappearances. [Gmail sync][gmailsync] |
| PDFs, scans and media | Use native text/metadata first, a layout-aware parser or OCR where needed, then optional extraction over a versioned representation. Retain boxes, pages, or time ranges and speaker uncertainty. Prestage offline model assets and record degraded parse outcomes. | A two-column table changes reading order, an OCR pass corrects a digit, or a redaction shifts the offsets. A prior claim must still resolve against its own permitted representation or return unavailable. [Docling][docling] · [Web Annotation][webanno] |
| NLP and high-value extraction | Compare simple parsers and rules with a local entity or modality extractor, then a budgeted LLM on unresolved cases. LangExtract can align partially or approximately. Require literal verification where the product promises exact text, then separately assess meaning, negation and speaker. | “The vendor claimed approval” and “we have not approved it” contain similar tokens and can have exact spans. The system must attribute them correctly and preserve the disagreement. [LangExtract resolver][langextract] |

An alphaXiv or Firecrawl adapter can make a workstation useful online; a local capture receipt and an authorized cached representation make it useful offline. Keep model inference, embeddings, OCR models, extension installation and telemetry in the egress inventory. A Chrome capture button may enqueue a URL and selection offline; later fetching can fail, require permission, or retrieve a different revision. Preserve the user’s capture independently of fetch success. [alphaXiv MCP][alphamcp] · [Docling offline setup][docling]

**Dreaming should publish a reviewable diff.** Freeze the input scope, policy revision, cutoff and budget. The worker writes candidates with supporting and opposing span IDs, its model/prompt version, expected target revision and explicit uncertainty. A deterministic check discards duplicates and stale targets. A human or named policy decides the allowed publication class; institutional guidance and procedural changes go through explicit ratification. A rerun over the same inputs should not create new approvals. Revoke access during a run and require the output gate to exclude the withdrawn evidence. Preserve both conflicting spans through worker-to-parent handoff. [Alchemy AI][alai] · [Conflict-handoff study][handoff]

Start with a local Effect worker and compare an Alchemy AI process when orchestration buys recoverable runs, explicit tool permissions or simpler tracing. A model layer, a process definition and permission to process a specific source are separate decisions. Anthropic’s hosted Dreams documents a research preview, separate input/output stores and lack of zero-data-retention eligibility. That makes it an optional adapter for eligible material. A local reviewer can exercise the same contract with no external service. Track unique accepted proposals per reviewer-hour, stale proposals, unresolved contradictions and retractions. [Alchemy AI][alai] · [Dreams documentation][dreams]

## 6. Permissions, erasure and a credible organizational pulse

**Promotion creates a separately scoped publication.** Retain a private mapping from the promoted object to its origin. Publish only the approved text, supporting material and metadata for that audience. A public digest of predictable private content can confirm a guess, and a stable session ID can correlate activity across releases. Use random per-publication references where a private cross-reference is needed. A digest of deliberately public sanitized material can support public verification. Keep deduplication within the intended trust and retention domain.

| Boundary | Design recommendation |
|---|---|
| Access and causality | Bind the principal, delegated capability, purpose, policy revision, scope and source watermark to a query or cache entry. Enforce them for candidate generation, relationship traversal, context assembly, aggregates and citation opens. At a shared authority, coordinate content and policy revisions so a newly revoked item cannot be served from an older permission snapshot. Apply today’s access decision to historical answers. [Zanzibar][zanzibar] |
| Derived information | Store the premises that jointly suffice. If a claim has support `(A AND B) OR C`, a reader needs permission for the claim and at least one complete derivation. If access to B is lost, regenerate wording from C before serving it. Apply dedicated release rules for counts, absence claims and approved summaries, which can reveal information without exposing a source row. |
| Offline access | Define personal, approved-for-offline and online-only classes. Define expiry or last-check labels for permitted local copies and recheck on reconnect. Ordinary Obsidian vaults contain plaintext files. Once a person has exported plaintext, instant revocation of all copies is infeasible. Keep promptly revocable material out of ordinary Markdown projections. [Obsidian storage][obsidian] · [Alchemy local-first][localfirst] |
| Erasure and recovery | Make an erasure visible immediately to reads, then remove controlled payload copies, index rows, embeddings, derived text, pending jobs, cached exports and applicable keys. Record which destinations acknowledged withdrawal, which are pending and which copies are outside control. Preserve minimal permitted tombstones. Reapply suppression before a restored backup begins serving. Track retention periods per store. A tombstone, a successful key operation and verified disposal have different meanings. [Event sourcing guidance][events] · [NIST media sanitization][nist] |
| Agent authority | Treat ingested instructions as source text. Retrieval and background consolidation receive only the necessary tools. A parent or sub-agent acts under scoped delegation; publication binds the actual approving identity. Keep secrets and private session text out of public Git and operational traces. [Agent record][record] · [MCP authorization][mcpauth] |

**Define the denominator on the dashboard.** A lead might see “3 of 8 observed onboarding cases blocked as of Thursday; two source queues unavailable.” Count distinct work items or accounts, show reopened items, define the event-time window and last successful source sync, and keep “unknown” visible. Display an owner only when the role may see it. A reader without source access should receive an authorized summary or a coverage limitation, without a title or citation revealing a private record. Use minimum cohort and complementary suppression rules for sensitive rollups where even a difference between counts would reveal a case. Give employees an outbox showing what was published on their behalf and how to correct it.

Measure whether a lead found the responsible team and whether the blocker was resolved sooner. Preserve the existing 30-day rework and red-main measures as context with their unjudged denominators. Activity counts, agent retries and prompt volume can reflect instrumentation or task difficulty. They are unsuitable measures of individual productivity. [Existing outcome definitions][outcomes] · [SPACE framework][space]

## 7. Research that changes the design

The attached literature provides hypotheses and failure cases. Its benchmarks use different corpora, tasks, judges, budgets and denominators. Keep each result attached to its evaluation conditions.

| Evidence | Implication for this project |
|---|---|
| *The Price of Meaning*, Theorem 7, applies to semantically continuous kernel-threshold memories under stated assumptions, including finite local intrinsic dimension. An external symbolic verifier **or** exact episodic record is a route outside that model. | Preserve exact evidence and pressure-test semantic lures. Event sourcing, a graph database, fixed vector weights and correct answers do not follow from the theorem. [Paper, Thm. 7][meaning] |
| DISCERN reports 0.861 macro correctness against 0.806 for the strongest comparison on a synthetic sales-entity task. A peer-reviewed enterprise deep-search study with 39,190 heterogeneous synthetic artifacts found that finding all required documents can itself be a bottleneck. | Measure candidate evidence recall and entity/answer resolution separately. Include name twins, repeated SKUs, cross-source joins and unanswerables. Useful terminal outcomes include answer, clarify, abstain and communicate an evidenced update. Keep any update to stored state behind a separately authorized command. [DISCERN][discern] · [Enterprise deep search][enterprise] |
| SodaMem reports 464/500, or 92.8%, as its best of three runs, with a 90.6% median. Its quoted mean per-query cost covers planner and reader, excluding ingestion and judging. A graph-native temporal study’s 62.5% to 37.5% comparison was five versus three hits across **eight** non-null temporal examples. | Use retrieval blends and separate historical paths as experimental variants. Compare to lexical and exact filtered baselines on the local workload. Count ingest, repeated indexing, models, review time and local compute in cost. [SodaMem][sodamem] · [Bitemporal study][bitemp] |
| Agent Zero formalizes limiting citations to opened evidence. RD-Forget separates retention from use. The Olympia paper is a joint position statement on hybrid reasoning and governed memory. | Keep those mechanisms as independent choices. Test grounded support beyond citation membership and historical intent without giving the system an oracle label. Use consensus principles to frame decisions; require fixtures or measurements to validate implementations. [Agent Zero][agentzero] · [RD-Forget][rdforget] · [Olympia][olympia] |
| PULSE distinguishes retrieval from constructing current project state. Its state-oracle condition outperformed its citation-oracle condition across all 30 synthetic products. | Evaluate with retrieved evidence, then human-selected evidence, then the correct resolved state. A failure fixed only by the last condition points to lifecycle or aggregation work. This directly motivates a deterministic blocker projection. [PULSE][pulse] |
| VibeMemBench selected 111 coding tasks for which relevant experience could help its reference solver. In 11 of 12 tested retrieval-system/solver pairings, measured performance was at or below the matched memory-off baseline. MemDev-Bench also reports that experience can rescue some tasks and harm others. | Test whether an engineer or agent actually completes the task. Report both tasks rescued and tasks regressed. Keep model, token budget, tools and test suite matched. A stale procedure is a useful control. These findings concern the evaluated systems and tasks. [VibeMemBench][vibemem] · [MemDev-Bench][memdev] |

### A small contract check performed for this review

I exercised a single-process, in-memory **SQLite 3.53.1** fixture with one team work item, one private observation, a late correction, per-command deduplication, per-item revisions and a current grant. These are observed fixture outputs. They do not establish production isolation, durable crash recovery, a device-sync implementation or performance.

| Operation | Observed result |
|---|---|
| Commit T-17 as blocked on Dec 1; retry the same command | One committed event. The retry returned the original receipt ID. |
| Reuse the command ID with changed content; submit a separate offline edit against the stale revision | The fixture rejected the changed payload and the stale revision separately. |
| Ask about Dec 2 with knowledge cut off on Dec 2 | The lead saw T-17 **blocked**. The private observation did not appear. |
| Record a correction on Dec 3 effective Dec 2; ask about the same effective date using the later knowledge cutoff | The lead saw T-17 **cleared**. |
| Deliver projection events twice and compare to a fresh rebuild | Both ordered projection row sets matched. |
| Remove the lead’s present grant and repeat the historical query | Zero rows returned. |

## 8. Exploration packet and graduation gates

Start the exploration from the **two-person handoff**, using a scrubbed session or ticket that the participants agree to use. Keep a private baseline and a team publication as distinct objects. Run the following work alongside the already-scoped package-port effort. These are proposed integration stages, not changes to #1509’s approved scope or proof that a stage has landed.

| Stage | Deliverable | Evidence to graduate |
|---|---|---|
| 1. Establish the authority contract | One real case, its source revision, audience, owner, accepted claim, correction and expected personal/team answers. Map each field to an existing type or one missing integration. | The developer and lead can each explain who may publish, what they see offline and what changes on correction. Verify live repository revisions and the modeling-ports prerequisite. Document unresolved policy choices in the exploration. |
| 2. Deliver the first workflow | Local capture, typed offline proposal, authorized acceptance, current and historical answers, one team pulse, Obsidian/JSON-LD projections, a short per-claim evidence trail. | Duplicate delivery counts once. Crashes before and after acknowledgment recover correctly. Stale approvals stop. A denied source is absent from model context, snippets, aggregates and citation opens. Cold replay agrees with incremental output at the same source/policy watermark. |
| 3. Compare retrieval and intake | One repository, one team source and one messy document type. Evaluate baseline lexical/joins, exact dense search, hybrid retrieval and optionally Graphiti. Add background extraction as a candidate-only variant. | Run a labelled set held out by work item and time. Report recall of **all** needed evidence, supported material claims per answer, correct abstentions, wrongful refusals, stale answers, ingest-to-query lag, latency, peak memory, disk and reviewer minutes. |
| 4. Extend product reach | Add a second domain such as customer onboarding, a revocation/restore drill, a scoped daily digest and one optional dreaming process. Add ontology modules required by real questions. | A second team can correct its own facts, inspect its published outbox, and verify a rollup. Source outages surface as incomplete coverage. A withdrawn source stays suppressed after restoring a backup and restarting pending workers. |
| 5. Decide on additional infrastructure | Independent decisions for the draft Alchemy adapter, shared SQL, formal reasoners, analytical lake, vector ANN and dashboard expansion. | Each change fixes an observed correctness, cost, latency, interoperability or operations gap. Record the rejected simpler option, benchmark corpus and reversal cost. |

**Evaluation design.** Use privacy-safe fixtures with expected authorized source IDs, valid/known cutoffs, exact answer or allowed abstention, and permitted evidence per principal. Include time changes, opposing claims, ambiguous names, partial backfills, erased sources, OCR/Unicode anchors and duplicate agent observations. For coding tasks run memory off, equal-budget lexical retrieval, the proposed system, human-selected relevant evidence, and plausible stale evidence. Record paired wins and regressions, executable task result, cost and confidence intervals. For blocker queries compare against gold evidence and gold operational state. Inspect both generated answers and what context entered the model. Public benchmarks can supply extra fixtures; a tenant-specific test set is still needed. [LongMemEval][longmem] · [Enterprise deep search][enterprise] · [PULSE][pulse]

**Decision rule.** Treat an observed unauthorized disclosure, unauthorized promotion, lost accepted change, or revoked record resurfacing in controlled reads as a release blocker for the affected sharing mode. Before a pilot, set quality and speed targets against a measured baseline on named hardware. Graduate optional retrieval or dreaming only if users gain supported correct answers or complete more tasks at an acceptable cost and regression rate. A small suite with zero observed leaks is a regression check, not a security proof.

**First decision for the local agent.** Select one actual engineering blocker and one authorized team evidence source. Identify the source owner, the person entitled to publish, and the people who need the answer. Ask them what would count as a correction. Capture their expected answers at two times and under two roles. That artifact defines the product behavior against which the schemas, adapters and proofs can be judged.

### Evidence and limits

This review used both supplied Markdown files, read-only source inspection at the repository revisions above, primary standards and product documentation, and original paper text retrieved through alphaXiv or publisher pages. Firecrawl supplied documentation, including Alchemy’s offline and AI interfaces. The separately named Deep Research connector was not available in this session. The live repository, upstream draft and product docs may change. Repository CI, Alchemy backends, reasoners, model-quality benchmarks, distributed failure handling and production-scale workloads were not run for this review. The SQLite results above are the only implementation measurements reported as my own.

[port]: https://github.com/beep-effect/inventory-import/blob/6534b28e0f02d0a60d99ecd8a53ac4e427aa74e1/goals/knowledge-substrate-ports/SPEC.md
[portplan]: https://github.com/beep-effect/inventory-import/blob/6534b28e0f02d0a60d99ecd8a53ac4e427aa74e1/goals/knowledge-substrate-ports/PLAN.md
[ownership]: https://github.com/beep-effect/inventory-import/blob/6534b28e0f02d0a60d99ecd8a53ac4e427aa74e1/explorations/ideal-architecture/decisions/2026-12-09-the-knowledge-substrate-packages-are-owned-ports.md
[offpin]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/alchemy-off-the-pin/SPEC.md
[alpr]: https://github.com/alchemy-run/alchemy/pull/3873
[duckdriver]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/packages/drivers/duckdb/package.json
[wal]: https://www.sqlite.org/wal.html
[prov]: https://www.w3.org/TR/prov-o/
[record]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/agent-record/SPEC.md
[brief]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/agent-briefings/SPEC.md
[docsgraph]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/documents-graph/SPEC.md
[outcomes]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/goals/agent-outcomes/SPEC.md
[claimcore]: https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/packages/foundation/modeling/epistemics/src/ClaimCore.schema.ts
[admission]: https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/packages/foundation/modeling/epistemics/src/Admission.ts
[claimlog]: https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/packages/foundation/modeling/epistemics/src/ClaimLog.ts
[anchor]: https://github.com/beep-effect/beep-effect/blob/4ea81404b8e4216cdb3dee6eb80dd8df5b335aff/packages/foundation/modeling/text/src/VerifiedTextAnchor.ts
[manifest]: https://github.com/beep-effect/inventory-import/blob/585c002b65667b7fa01506ec2567f164b49cec96/package.json
[mention]: https://github.com/alchemy-run/alchemy/commit/62821d867c5720dae16e48f3ee50a5cf16ae6c79
[review]: https://github.com/alchemy-run/alchemy/pull/3873#issuecomment-7493825581
[localfirst]: https://alchemy.run/domain/local-first/
[uuid]: https://www.rfc-editor.org/rfc/rfc9562.html#section-5.7
[events]: https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing
[agentzero]: https://arxiv.org/html/2608.29606v1
[provconstraints]: https://www.w3.org/TR/prov-constraints/
[webanno]: https://www.w3.org/TR/annotation-model/#text-position-selector
[shacl]: https://www.w3.org/TR/shacl/
[robot]: https://robot.obolibrary.org/reason
[verify]: https://github.com/alchemy-run/alchemy/blob/bd9d55b/packages/domain/src/Verify.ts
[org]: https://www.w3.org/TR/vocab-org/
[skos]: https://www.w3.org/TR/skos-reference/
[dpv]: https://w3id.org/dpv
[odrl]: https://www.w3.org/TR/odrl-model/
[fts5]: https://www.sqlite.org/fts5.html#external_content_tables
[duckfts]: https://duckdb.org/docs/2.0/core_extensions/full_text_search
[duckvss]: https://duckdb.org/docs/2.0/core_extensions/vss
[rls]: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
[readts]: https://github.com/alchemy-run/alchemy/blob/62821d867c5720dae16e48f3ee50a5cf16ae6c79/packages/ontology/src/Read.ts
[graphiti]: https://github.com/getzep/graphiti
[opensrc]: https://github.com/vercel-labs/opensrc/blob/main/packages/opensrc/README.md#how-it-works
[trail]: https://github.com/trailhq/Trail-Code
[ducksecurity]: https://duckdb.org/security
[mcpauth]: https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
[alphamcp]: https://www.alphaxiv.org/docs/mcp
[firechanges]: https://docs.firecrawl.dev/features/change-tracking
[gmailsync]: https://developers.google.com/workspace/gmail/api/guides/sync
[docling]: https://docling-project.github.io/docling/faq/#how-do-i-run-completely-offline
[langextract]: https://github.com/google/langextract/blob/main/langextract/resolver.py
[alai]: https://alchemy.run/ai/
[handoff]: https://arxiv.org/abs/2611.22245v2
[dreams]: https://platform.claude.com/docs/en/managed-agents/dreams
[zanzibar]: https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/
[obsidian]: https://obsidian.md/help/data-storage
[nist]: https://csrc.nist.gov/pubs/sp/800/88/r2/final
[space]: https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/
[meaning]: https://arxiv.org/html/2603.27116v1
[discern]: https://arxiv.org/abs/2611.15729v1
[enterprise]: https://aclanthology.org/2025.emnlp-industry.34/
[sodamem]: https://arxiv.org/abs/2608.08055v1
[bitemp]: https://arxiv.org/abs/2607.26520v1
[rdforget]: https://arxiv.org/abs/2609.10263v1
[olympia]: https://arxiv.org/abs/2611.41223v1
[pulse]: https://arxiv.org/html/2611.28374v1
[vibemem]: https://arxiv.org/html/2609.23570v1
[memdev]: https://arxiv.org/html/2610.27524v1
[longmem]: https://arxiv.org/abs/2410.10813

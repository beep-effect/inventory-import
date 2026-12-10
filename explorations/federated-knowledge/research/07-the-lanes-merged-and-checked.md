---
type: Research
title: "The lanes, merged and checked"
description: "Six lanes merged and 91 of their claims checked: 71 confirmed, 20 corrected, none refuted."
---

# The lanes, merged and checked

This report merges the six lane reports and the divergent run, keeps what survived checking, and states the pilot's
design on that footing. Three labels mark every statement that matters:

- `[id]` is a sceptic's verdict, listed in section 8a with its evidence.
- `[own-n]` is a fact this synthesis checked by reading the worktree or the vendored Alchemy tarball, listed in 8b.
- "(unchecked: lane)" is one lane's opinion that nobody verified. "(unchecked: run 08)" is the divergent run's.

Paths to the packet's documents are short: `capture/04:49` is line 49 of `capture/04-Data-Dictionary.md`.

## 1. What was run

| Lane | Model | Report | Its question |
| --- | --- | --- | --- |
| Grok | Grok 4.7 | [Report 01](01-lane-grok-the-field-today.md) | What people run, and what the papers show |
| Muse | Muse Wonder 1.0 | [Report 02](02-lane-muse-the-product.md) | The product, its screens and the review |
| Opus | Claude Opus 5.5 | [Report 03](03-lane-opus-the-repository-and-alchemy.md) | The repository and Alchemy |
| Gemini | Gemini 4 Neon | [Report 04](04-lane-gemini-formal-models.md) | Time, commits, ontology, proofs |
| Astra | GPT-6.2 Astra | [Report 05](05-lane-astra-adversarial-review.md) | How the design fails |
| Kimi | Kimi K3.1 Pro | [Report 06](06-lane-kimi-local-first-and-retrieval.md) | Offline, capture, retrieval |

The first five ran at xhigh effort; no effort level is recorded for Kimi K3.1 Pro.

After the lanes, [a divergent run](08-a-divergent-run-on-six-frames.md) put six frames on one model (Claude Opus
5.5), scored 53 ideas and kept five. Its frames agreeing with each other is one model agreeing with itself, not
independent evidence, so its survivors are marked as unchecked opinions here.

**The checks.** Sceptics took 91 claims that the lanes' conclusions rest on, merging claims that several lanes made
alike. The verdicts: **71 confirmed, 20 corrected, 0 refuted.** The id `grok-38` names two different claims; section
8a lists them as `grok-38a` and `grok-38b`. The sceptics read worktree files, git history, the vendored tarball
`vendor/alchemy/alchemy.run-domain-bd9d55b.tgz` (the worktree has no `node_modules`), the npm registry, vendor
documentation, arXiv, W3C pages and RFCs.

**This synthesis** read the README, the four decisions of 9 December, all six lane reports, captures 01 to 08 and
report 08, extracted the tarball to read `Aggregate.ts`, `Rewrite.ts` and `Policy.ts`, and made ten checks of its
own (section 8b).

**What nobody checked.**

- Nothing was run: no test, type check, build or deploy. Every statement about what the library does at run time
  rests on reading its source and documentation. A hosted test is the first proof of each.
- Whether ordinary commits keep `envelope.at` non-decreasing within a stream when the host clock steps back. Imports
  refuse times out of order [own-3]; the command path was not read for it.
- Whether any read the pilot needs gives a different answer under per-item commit order than under one scope-wide
  order.
- Whether a model registered in `apps/model` later inherits its "forever" receipt retention. The setting is passed
  in `ModelRuntime.host.ts:27` [opus-18]; a new model was not traced through it.
- Whether the Better Auth passkey plugin can sign a per-decision challenge. Passkeys exist for sign-in [own-6].
- Whether `agent-record` can name the session that wrote a given commit or pull request body.
- Whether any of Benjamin's machines or agents work disconnected from the authority.
- Benjamin's real proposal volume, minutes per decision and queue age. No lane measured them.
- Every product proposal: screens, words, budgets, roles and the divergent run's five survivors.
- The metric name over PULSE's columns [grok-19+opus-44+kimi-37], and the vendor facts about Codex and Cursor
  memory, which rest on one secondary page [grok-25].

## 2. What the documents got wrong, ranked by harm

"The documents" are the eight captures and the seed (`capture/federated-agent-knowledge-architecture.md`, its review
and `capture/agent-knowledge-vault.md`). Harm is ranked by what building them as written would cost the person's
data or the later goals.

1. **A second event store beside Alchemy.** `capture/03:51` asks for "one scoped journal that can allocate ordered
   positions", and `capture/04:63-66` with `capture/06:66-67` define CommandReceipt, DomainEvent with a position,
   OutboxEntry and ProjectionCheckpoint [astra-1+kimi-45]. The installed library already commits an instance's
   events, state, receipt and outbox in one transaction [opus-7]; stamps each event with its stream, a per-stream
   `seq` and the commit time, and no scope position [opus-3]; keeps projection versions and read-your-writes waits
   [opus-11+opus-12]; and commits a multi-aggregate Decision by two-phase commit with no sequencer [gemini-1]. The
   documents' journal would be a second commit authority that the library's Prove and Verify know nothing about, and
   every later goal would sit on it.

2. **Retries are not bound the way the documents assume.** `capture/04:75` says "the same actor, scope, command ID
   and digest resolve to the single committed outcome". On one aggregate, a resend returns the original receipt and
   a different input fails `CommandIdReused`, but a rejected command is decided again on resend, and a receipt
   stored without a fingerprint answers any resend [opus-4+opus-5]. The fingerprint covers the encoded command only,
   not the actor [opus-6]. On a `Domain.Decision`, a resend under a known command id returns the cached receipt
   whatever the new input, with no fingerprint and no reuse error. Middleware still runs, but `decide` does not, so
   a rule inside `decide` that reads the actor is not checked again [gemini-2+astra-15]. On that path a second
   principal who reuses a command id gets the first principal's outcome.

3. **No way to find pending work.** The three reads (`capture/03:66-70`) return accepted assertions, versions and
   evidence. None lists pending proposals, yet the PRD requires queue age (`capture/07:45`, P-08)
   [astra-2+astra-3]. Benjamin could not see what waits for him, and P-08 could not be measured.

4. **The time rule and its fixture disagree with each other.** `capture/04:49` chooses "the latest qualifying
   acceptance by publication revision", and "a narrower retroactive correction leaves earlier or later dates outside
   its interval intact" [astra-8+muse-5]. So a bounded Cleared hands the dates after its end back to the older
   Blocked version by design [own-8]. Whether that is a resurrection (gemini's counterexample) or the intended
   meaning is a product choice. The T-17 fixture gives the same outcomes in 04, 05, 06 and 08 but at different
   grains: 04 uses instants (Cleared from 2 Dec 10:00), 05 and 06 use dates, 08 uses dates with "unambiguous
   instants internally", and `capture/07:32` says "whole-day cutoffs". Read as whole days, "Cleared effective 2
   December" conflicts with 04, where 2 Dec 00:00 to 10:00 stays Blocked [astra-8+muse-5, astra-9]. The closing
   steps differ too: 04 and 06 end with withdrawal, 05 with a grant revocation, 08 with both. Tests written to one
   document fail another, and a historical answer can be wrong by up to a day.

5. **An offline promise the library cannot keep.** P-01 (`capture/07:38`) asks for offline capture and reading, and
   `capture/07:60` sets a p95 under one second on a cached lookup. Alchemy's local-first model records offline
   intents for a server that still decides, and ships no sync engine for local copies of aggregates
   [grok-39+opus-17+kimi-15]. The sync products leave writes and authorization to the application or reject offline
   writes [kimi-9+kimi-10+kimi-11+kimi-12+kimi-13+kimi-14]; CRDT libraries merge but say nothing of authorization
   [kimi-7+kimi-8]; and an offline copy cannot be revoked, only cleaned up by a cooperating client
   [gemini-19+kimi-18+kimi-17]. The requirement would pull a sync engine into the pilot.

6. **The seed overreads its papers.** Every cited arXiv id exists [grok-1+muse-19, grok-21+grok-18+gemini-34]. What
   each shows is narrower than the seed's use of it:
   - The Price of Meaning's Theorem 7 covers kernel-threshold memories under its axioms A1 to A5, and names an exact
     episodic record or an external verifier as ways out [grok-2+gemini-28+muse-20]. An exact record of accepted
     claims meets it; it does not call for six planes or OWL.
   - SodaMem's 92.8% is the best of three runs, graded by the same model, and its fusion weights are unablated
     defaults [grok-15+gemini-31+kimi-39]. The seed's fixed 0.4/0.4/0.2 weights have no support.
   - DISCERN tests entity resolution on 15 cases over a synthetic benchmark [grok-11+grok-12+gemini-29+kimi-44].
   - Agent Zero's citation lock is syntactic, so an opened citation does not prove support
     [grok-14+gemini-30+kimi-40].
   - The Davidson prototype's drop is 5 of 8 against 3 of 8 items, graded by token overlap [grok-17+gemini-33].
   - RD-Forget keeps a source archive and suppresses superseded slot values, and it also uses a query-conditioned
     language-model curator [grok-16+gemini-32]. Neither half supports the seed's index design.

   A retrieval architecture built on these would rest on evidence that does not carry it.

7. **The seed's provenance model is inconsistent and cannot be generated here.** A bundle that carries `prov:used`
   puts an Entity in Activity's domain, and PROV makes the two disjoint [gemini-15]. The seed's disjointness premise
   is wrong: in gist 14.1.0 Event is disjoint with Aspect, Category, Language, Magnitude, TimeInterval and
   UnitOfMeasure, and not with Content [gemini-7+gemini-8]. The repository's generator refuses `prov:` IRIs at gate
   3, and its per-file predicate lists in `Project.rules.ts` refuse several SKOS predicates [gemini-9+gemini-11].
   PROV-DM's invalidation also covers expiry and a changed attribute, so reserving it for erasure is a choice, not
   PROV's rule [gemini-16]. The ontology layer would fail the gate or pass a reasoner silently.

8. **Targets without a baseline.** The PRD's "20% less time" and "80% reviewed in two working days" have no
   denominator. The field measures memory against memory-off, counting rescues and regressions. On MemDev-Bench,
   improvement tasks rose from 35.3% to at best 42.6% with 4.8% to 9.9% harm, and on preservation tasks harm
   exceeded rescue under noisy and repository history [grok-5+gemini-36+kimi-36+muse-23+opus-45,
   grok-6+grok-7+grok-8]. On VibeMemBench eleven of twelve memory and solver pairings did not beat memory-off
   [grok-10+muse-22+opus-43+kimi-35]. The PRD's measures could call the pilot a success while it makes agents worse.

9. **The ports the documents plan to use are not on main.** `capture/01:27` and `capture/01:74` plan to use text and
   epistemics ports. `knowledge-substrate-ports` lives on a branch, plans 36 packages in six waves, and waits on
   `modeling-ports`, which is still active [opus-33+opus-34+gemini-13+kimi-32]. Goal 1 would stall waiting for them.

10. **Permanent rows point at receipts the platform prunes.** The ERD makes CommandReceipt group DomainEvent rows
    (`capture/06:66-67`, `capture/06:91`). The Durable Object adapter keeps receipts 30 days by default [astra-16];
    `apps/model` sets "forever" [opus-18]. Hosted anywhere else without that setting, the references dangle.

11. **Words the repository already owns.** The captures name an entity Decision and a table CommandReceipt. Here
    Outcome, Decision and Command are taken: a decision is one question and its answer in a file of its own, and a
    command is one `*.command.ts` [muse-9+muse-10+muse-11]. Screens would mean two things by one word.

12. **An export the kinds registry does not have.** `capture/02`'s tree exports `./*.query`. The kinds registry
    gives the query and projection kinds no export, and the catalog has none [gemini-6+opus-28]. Small: the check
    refuses it.

13. **Roles for people the pilot does not have.** The PRD's contributor, reviewer, lead and teammate. Decision 2
    already sets the pilot's people as Benjamin and his agents, with two-person cases proven on fixtures
    [grok-43+muse-1+muse-2+muse-3]. Small now that the decision stands.

### Where the lanes themselves were corrected

None of the lanes' checked claims was refuted. These were corrected, and only the corrected form is used below.

- Effect: `@alchemy.run/domain` 2.0.0-beta.88 peers on Effect `~4.2.0`; the repository's 4.2.1 satisfies it, so
  there is no version gap [grok-38b]. The pinned Domain has 11 dependents, not 3
  [grok-41+opus-2].
- beta.88 dropped the command target; a command routes by its aggregate's `keyOf` over an id in its input. The blog
  post grok cited does not say this; the beta.87 and beta.88 `Command.ts` do [grok-38a].
- The 13 s figure belongs to held instances: while a Decision's primary is down, the instances it prepared stay
  held, and a command sent to one of them fails after about 13 s. A Decision that keeps losing races fails after
  about 20 s and records nothing [opus-8+opus-9+opus-10].
- Verify bounds an external system's answers by its schema rather than treating ports as uninterpreted, and the
  catalog's Verify test is under `test/` [gemini-4+gemini-5].
- SQL:2011 has no APPLICATION_TIME keyword, splits rows only on `UPDATE` or `DELETE ... FOR PORTION OF`, and defines
  no Unknown [gemini-20]. Zanzibar needs external consistency plus zookie-bounded reads, and the zookie half needs
  client cooperation [gemini-26]. Denning's trackers concern exact counts over query sets; applying them to coverage
  flags is gemini's own inference [gemini-27].
- PULSE's two oracle rows are diagnostic references the paper says are not directly comparable
  [grok-19+opus-44+kimi-37].
- Graphiti's "experimental, no authentication" statements are in `mcp_server/README.md`, and the practitioner's
  empty results came from version skew, not replication lag [grok-26+grok-27].
- The SmartBear figures are a vendor case study of code review; agent approval fatigue rests on practitioner
  writing, not measurement [muse-25+muse-26+muse-27]. SPACE warns against judging by activity alone, not against
  activity numbers [muse-30+muse-24].
- Plans' blocker sections vary: of 96 plans, 29 use "Current blocker", 9 "Blocker", 6 "Blockers", and 37 have a
  "Waits on" column [muse-6+muse-7+muse-8]. The term Decision does not say "frozen" [muse-9+muse-10+muse-11].

## 3. What holds

**The platform, as pinned.**

- Goal 1 builds on `@alchemy.run/domain` 2.0.0-beta.88-bd9d55b and Effect 4.2.1, with no repin and no
  `@alchemy.run/ai` [grok-41+opus-2, opus-1, grok-38b, opus-38].
- `toCli`, `toMcp` and `toToolkit` exist at the pin [opus-13+opus-14+opus-15], but nothing on main imports them, nor
  `Rewrite`, `Vault` or `ExternalSystem` [opus-16]. Step 1 of `alchemy-off-the-pin` checked only the 208 blocks main
  imports [opus-37], so each new one needs its own check against npm beta.88.
- One aggregate instance is one Durable Object that commits events, state, receipt and outbox in one transaction
  [opus-7]. The envelope has no scope position [opus-3]. A reply lists stream and version pairs and no group end
  [astra-17].
- `evolve` receives each event's envelope, so a version can record its commit time [own-1]. `decide` receives the
  instance id, command id, stream, version and `now`, and may read the actor its middleware provides [own-2]. This
  closes opus's first open unknown.
- `Client.import` appends events without `decide` [own-3], and `Rewrite` can replace or remove stored events
  [own-4]. Neither belongs on an Api a session can call.
- Prove gives Unknown past 4096 paths (256 for lock checks) [gemini-3]. Verify's assumptions are stated and tested
  in the catalog: decisions atomic, middleware lets everyone in, projections and queries unchecked
  [gemini-4+gemini-5].
- `apps/model` keeps receipts forever; the adapter's default is 30 days [opus-18, astra-16]. `apps/model` already
  hosts Usage, Usernames and Catalog [own-9].

**The repository.**

- The kernel keeps `CurrentActor` and `CurrentAgent` apart and caps an agent by `maxRole`; the catalog's Actor wraps
  the kernel's `AgentRun` [gemini-12+astra-19, opus-19+opus-20, opus-21]. Reusing the kernel's contexts and copying
  the catalog's pattern are the same move.
- Every machine credential in `packages/access` is read-only [opus-23]. The only agent write path today is the
  catalog's server Api header, which names one of the server's own agents [own-7].
- The briefings MCP server is read-only by its SPEC and its code [kimi-28+kimi-29, grok-42+kimi-31].
- `agent-record` keeps native bytes, redacts on the machine, and keeps every cut of a session out of this public
  repository [kimi-30+muse-12].
- Git cannot tell Benjamin's work from his agents': the last 200 commits on main have one author name [own-10].
- A guess gets no one-click bulk accept (`docs/standards/agent-decisions.md:25`) [own-5].
- New packages come from `bun run beep create-package` [opus-24+opus-25]; the kinds registry exports no query kind
  [gemini-6+opus-28].

**Stores.**

- A SQLite Durable Object gives private, strongly consistent storage with `transactionSync` [astra-20+kimi-16].
- In D1 a zero-row conditional update succeeds inside `batch()`, so a guard must fail as a constraint or a required
  insert [astra-21]. D1 sessions give sequential consistency, not isolation, so D1 is not the commit authority
  [astra-22].
- SQLite has one writer at a time [astra-23+kimi-1]; DuckDB writes from one process only [astra-24+kimi-2] and its
  vector index is experimental [kimi-3+kimi-4], so DuckDB is never the journal and holds no index the pilot relies
  on.
- Queues deliver at least once [astra-25], so every consumer applies an event once by its id.
- Valid time is application code; a specialised bitemporal store is not needed [gemini-21+grok-35+grok-36].

**The field.**

- Products that share agent memory gate it on a person before other agents see it [grok-31]. Personal tool memory is
  machine-local and unreviewed [grok-24]. Mem0's open-source extraction only adds [grok-30]. Graphiti changes an
  edge's invalidation in place [gemini-22+kimi-38]; gemini and kimi infer it cannot answer "what did we know then".
- Memory both rescues and harms coding agents [grok-6+grok-7+grok-8, grok-10+muse-22+opus-43+kimi-35]. Implicit
  invalidation fails widely [kimi-34]. Delegation lowers conflict detection [grok-23].
- Self-reingestion is a named memory-poisoning risk [astra-28+astra-29]. MCP authorization is optional and stdio
  servers read credentials from the environment, so authorization lives in the write host [kimi-27+kimi-26].
  Transcript formats change between releases and session-end hooks are unreliable [kimi-21+kimi-22].
- Evidence spans need a unit, since Web Annotation counts code points and JavaScript counts UTF-16 units
  [gemini-23+kimi-41]. JCS keeps Unicode as it is and has no sets, so a digest profile must sort sets itself
  [astra-30].

**The lanes' eighteen agreements, and what stands behind each.**

| Agreement | Standing |
| --- | --- |
| Pilot small: domain, then CLI and MCP, then the app | Decisions 1 to 4 [grok-43+muse-1+muse-2+muse-3] |
| Agents propose; only Benjamin accepts, rejects, withdraws | Product rule; the mechanism is open (section 4.8) |
| Roles collapse to Benjamin plus agents; two-person cases on fixtures | Decision 2 |
| No retrieval, vectors or query engine in the pilot | Checked basis [grok-10+muse-22+opus-43+kimi-35] |
| No PROV-O, OWL or HermiT in the pilot | Checked basis [gemini-15, gemini-9+gemini-11] |
| No dreaming, consolidation or automatic extraction | Checked basis [grok-30, astra-28+astra-29] |
| The seed overreads its papers | Checked [section 2, item 6] |
| Paired rescue and regression against memory-off | Checked basis [grok-6+grok-7+grok-8] |
| The queue is the bottleneck; group, mark stale, measure queue age | Opinion of all six; no measurement |
| Withdrawal is terminal and separate from correction | `capture/04:46,57` [own-8]; opinion of all six |
| Evidence is a pointer with an excerpt and a digest | Checked basis [kimi-30+muse-12] |
| Do not wait on `knowledge-substrate-ports` | Checked [opus-33+opus-34+gemini-13+kimi-32] |
| No dependency on the ontology PR | Checked [grok-40+opus-39, opus-40+opus-41] |
| Installed Domain and Effect, no repin, no `@alchemy.run/ai` | Checked [grok-41+opus-2, grok-38b] |
| Briefings MCP stays read-only; proposals on a new surface | Checked [kimi-28+kimi-29, grok-42+kimi-31] |
| No Graphiti, Zep, Mem0 as store of record | Checked basis [grok-26+grok-27, grok-30, gemini-22+kimi-38] |
| Reuse the kernel or catalog actor model | Checked [opus-19+opus-20, gemini-12+astra-19] |
| No per-agent leaderboard in the pulse | Opinion; SPACE as corrected supports "not activity alone" |

## 4. The design after the research

### 4.1 The aggregate shape and the commit boundary

What must commit together when Benjamin accepts: the proposal's new status, the new publication version, the head
revision, the receipt and the outbox entries (`capture/03:39`) [astra-1+kimi-45]. Four shapes were argued.

| Shape | Accept atomic | Scope-wide order | Retry binding | Cost |
| --- | --- | --- | --- | --- |
| A. One instance per item | Yes [opus-7] | None [opus-3] | Actor in input [opus-6] | A View for lists |
| C. One instance per scope | Yes [opus-7] | The stream's `seq` | Actor in input [opus-6] | All writes queue |
| B. Two aggregates and a Decision | Two-phase [gemini-1] | None | None [gemini-2+astra-15] | 13 s and 20 s waits |
| D. The documents' scope journal | Hand-built | Hand-built | Hand-built | A second event store |

Checked evidence rules out D and weakens B: a Decision has no reuse check, a resend skips `decide`, it cannot be
scheduled or predicted, and it has the held-instance and lost-race failures [opus-4+opus-5, gemini-2+astra-15,
opus-8+opus-9+opus-10]. A against C is open, and is the first question in the register.

- **A** (one WorkItem instance per scope and item) is the library's own grain and keeps each instance's state small,
  which matters for Prove's path cap [gemini-3]. Lists across items come from a View; a reviewer reads his own write
  by waiting `atLeast` the accepted stream's version [opus-11+opus-12]. "What did we know at a cutoff" compares
  commit times across instances.
- **C** gives a scope-wide order for free from one stream and needs no View for lists, at the cost of one serialized
  writer and a state that grows with every item. Splitting a scope later is a migration (unchecked: run 08).

This report recommends A, with a goal 1 fixture that asks `ListOpenBlockers` at a cutoff and checks that per-item
order gives the same answer as a scope order would.

```mermaid
flowchart LR
  S[Agent session] -- SubmitProposal --> W
  B[Benjamin] -- AcceptProposal or RejectProposal --> W
  B -- WithdrawPublication --> W
  subgraph W[WorkItem instance for one scope and item]
    direction TB
    St[State: proposals, head, versions, withdrawn]
    Tx[One transaction: events, state, receipt, outbox]
  end
  W -- outbox, at least once --> V[Views and projections]
  V --> R1[ListOpenBlockers]
  V --> R2[ReviewQueue]
  W --> R3[GetWorkItemHistory]
```

What the WorkItem instance holds (a design sketch, not code):

| Field | Holds | Why |
| --- | --- | --- |
| `ref` | The work item's id within the scope | `keyOf` routes every command to it [grok-38a] |
| `proposals` | Pending and decided proposals by id, with the digest reviewed | Accept compares the digest |
| `head` | The publication revision | Accept compares `basePublicationRevision` (`capture/04:75`) |
| `versions` | Accepted versions with `validFrom`, state, kind and `recordedAt` | The fold reads these |
| `withdrawn` | The withdrawal's time and who withdrew, or none | Terminal (`capture/04:46`) |

### 4.2 What the installed Domain gives, against what the documents hand-roll

| The documents build | The pinned Domain gives | Verdict |
| --- | --- | --- |
| Journal module, scope positions | Per-instance commit; per-stream `seq` and `at` [opus-7, opus-3] | Delete |
| CommandReceipt table | Fingerprinted receipts [opus-4+opus-5], kept forever in `apps/model` [opus-18] | Delete |
| OutboxEntry | Outbox in the same transaction [opus-7] | Delete; consumers idempotent [astra-25] |
| ProjectionCheckpoint | Projection `version`, backfill, View `atLeast` [opus-11+opus-12] | Delete |
| DomainEvent `position` | Envelope: id, stream, seq, at, commandId, correlationId [opus-3] | Delete the field |
| An Access port | Kernel `CurrentActor`, `CurrentAgent`, `AgentRun` [gemini-12+astra-19] | Reuse |
| Actor checks in handlers | `decide` reads middleware context [own-2] | Use |
| A recorded-at column | `evolve` sees the envelope [own-1] | `recordedAt` = `envelope.at` |
| CLI and MCP adapters | `toCli`, `toMcp`, `toToolkit` [opus-13+opus-14+opus-15] | Use after an npm check |
| Hand proofs | Prove (Z3) [gemini-3], Verify [gemini-4+gemini-5], Story | Use; host behaviour needs hosted tests |
| Erasure by withdrawal | `Rewrite` removes or replaces stored events [own-4] | Withdrawal is an event |
| History import | `Client.import` skips `decide` [own-3] | Never on an Api |
| Global ordering service | None: no sequencer [gemini-1] | Only shape C gives an order |

### 4.3 The host and the store

| Role | Store | Basis |
| --- | --- | --- |
| Commit authority | The WorkItem instances, SQLite Durable Objects | [opus-7, astra-20+kimi-16] |
| Lists for screens | D1 through Views and projections; every guard fails as an error | [astra-21, astra-22] |
| Evidence bytes | Where they already live: git, GitHub, `agent-record` on R2, by pointer | [kimi-30+muse-12] |
| Analysis | DuckDB over exported Parquet, disposable | [astra-24+kimi-2] |
| Offline intents | Local SQLite, only if the register's offline question says so | [astra-23+kimi-1] |
| Vector or text index | None in the pilot | [kimi-3+kimi-4] |

Where the model runs is open. `apps/model` already hosts three models and keeps receipts forever [own-9, opus-18].
A model Worker of its own must set "forever" itself [astra-16]. Inside `apps/knowledge`, the model would arrive with
the screens, while decision 3 phases the screens after CLI and MCP are proven. This report recommends `apps/model`.

```mermaid
flowchart TB
  CLI[beep CLI, device grant] --> API
  MCP[MCP server over HTTP, OAuth] --> API
  APP[apps/knowledge screens Worker] -- service binding --> API
  subgraph HOST[Model host: apps/model, or its own Worker]
    API[Knowledge Api and middleware] --> DO[(WorkItem Durable Objects)]
    DO -- outbox --> PJ[Projections]
  end
  PJ --> D1[(D1 read tables)]
  DO -. pointers only .-> EV[git, GitHub, agent-record]
```

### 4.4 Time: the clocks and the query

| Clock | Who sets it | Stored as | Standing |
| --- | --- | --- | --- |
| Valid time, `validFrom` | The proposer; Benjamin reviews it | A UTC instant | [astra-9, own-8] |
| Recorded time, `recordedAt` | The platform, at accept | `envelope.at`, never decreasing | [own-1]; guard: gemini |
| Submitted time | The platform at submit | `envelope.at` of ProposalSubmitted | For queue age |
| Asked time | The reader | `validAt` and `knownAt` arguments | Both explicit on every read |

The grain is settled: instants inside the domain, with the T-17 fixture's 10:00Z edge tested on both sides
[astra-9, astra-8+muse-5]. A screen may still show days. `recordedAt` taken as the larger of the previous version's
and `envelope.at` is a few lines in `evolve` [own-1]; whether the platform already guarantees it is not checked.

The answer to "what state was item X in at `validAt`, as known at `knownAt`", under the rule this report recommends
(open-ended versions, corrections marked Changed or Refuted; register question 6):

```mermaid
flowchart TD
  Q[Item, validAt, knownAt] --> W{Withdrawn now?}
  W -- yes --> N0[No answer for an ordinary reader]
  W -- no --> K[Versions with recordedAt at or before knownAt]
  K --> R[Drop versions refuted by a version recorded by knownAt]
  R --> F[Keep those with validFrom at or before validAt]
  F --> H{Any left?}
  H -- no --> NK[Not known]
  H -- yes --> T[Highest revision: Blocked, Cleared or Unknown]
  T --> P{Served under present access and evidence?}
  P -- yes --> A[Answer]
  P -- no --> U[Unavailable, never an older version]
```

The withdrawal, "Not known" and no-fallback rules are the captures' own (`capture/04:49`) [own-8]. The refuted step
and the absence of an end date are run 08's survivor 5 (unchecked: run 08).

**T-17 under that rule.** v1: Blocked from 1 Dec 09:00, recorded 1 Dec 12:00. v2: Cleared from 2 Dec 10:00, kind
Changed, recorded 3 Dec 09:00. Withdrawal recorded 4 Dec 09:00.

| validAt | knownAt | Answer | Why |
| --- | --- | --- | --- |
| 2 Dec 12:00 | 2 Dec 18:00 | Blocked | Only v1 recorded |
| 2 Dec 12:00 | 3 Dec 10:00 | Cleared | v2 is the highest revision that applies |
| 2 Dec 09:59 | 3 Dec 10:00 | Blocked | v2 starts at 10:00 |
| 1 Dec 15:00 | 3 Dec 10:00 | Blocked | v2 does not apply before its start |
| any | after 4 Dec 09:00 | No answer | Withdrawn, at every cutoff |

**The wrong-start variant** (run 08). v1: Blocked from 1 Dec, recorded 1 Dec. v2, recorded 4 Dec, refutes v1 and
says Blocked from 3 Dec. Then 2 Dec known on 2 Dec reads Blocked, 2 Dec known on 5 Dec reads Not known, and 3 Dec
known on 5 Dec reads Blocked. A proposal with an end date fails to decode, so gemini's bounded-correction case
cannot be written.

### 4.5 Evidence and access

A claim's support is one set of one or more pointers. Each pointer names a record the repository already keeps, at a
fixed revision, with an exact excerpt, its span and a digest:

| Pointer kind | Points at | Standing |
| --- | --- | --- |
| Git range | Lines of a file at a commit SHA | Shape is opus's (unchecked) |
| Pull request | A pull request at a head SHA | Shape is opus's (unchecked) |
| Check run | A check run's conclusion | Shape is opus's (unchecked) |
| Goal step | A row of a `PLAN.md` at a commit | Plans vary in format [muse-6+muse-7+muse-8] |
| Session segment | A scrubbed `agent-record` segment | Pointer only; no cut enters this repo [kimi-30+muse-12] |

- A span carries its unit, and the "A😀B" test fixes it [gemini-23+kimi-41].
- The digest Benjamin's decision binds is JCS with support sets sorted by the profile itself, over the exact text he
  reviewed [astra-30].
- Opening a citation does not make a claim verified [grok-14+gemini-30+kimi-40].
- No model output is ever admitted as evidence [astra-28+astra-29].
- Labelling each source's author and counting independent sources, not sessions, is run 08's survivor 2
  (unchecked: run 08). Git authorship alone cannot do it [own-10].

Who may do what in the pilot:

| Act | Benjamin | An agent session | A fixture second person |
| --- | --- | --- | --- |
| Submit a proposal | Yes | Yes, through a new write route (register 5) | Yes |
| See own proposals' status | Yes | Own only (a read the captures lack) [astra-2+astra-3] | Own only |
| See the review queue | Yes | No (grok-31's products all hide pending claims) | Per fixture |
| Accept, reject, withdraw | Yes; the proof is register 4 | Refused [gemini-12+astra-19] | Fixture cases |
| Read accepted claims | Yes | When it asks (register 12) | Yes |

```mermaid
stateDiagram-v2
  [*] --> Pending: SubmitProposal
  Pending --> Accepted: AcceptProposal, head unchanged
  Pending --> Rejected: RejectProposal
  Pending --> Stale: a cited revision moved
  Stale --> Pending: resubmitted at the new revision
  Accepted --> [*]
  Rejected --> [*]
```

A publication is Active from its first accepted version until WithdrawPublication, which is terminal
(`capture/04:46`) [own-8].

### 4.6 Review burden with one human

The evidence on approval fatigue is practitioner writing and one vendor study of code review
[muse-25+muse-26+muse-27]; no threshold is grounded. What is grounded: memory can harm [grok-6+grok-7+grok-8], and a
guess gets no one-click bulk accept [own-5]. The design therefore cuts what reaches Benjamin before it caps it.

| Lever | What it does | Standing |
| --- | --- | --- |
| Group by item and claimed state | Five sessions saying one thing are one row | All six lanes (opinion) |
| Count sources, not sessions | "3 sessions, 1 source" heads the row | Run 08 survivor 2 (unchecked) |
| Stale mark | A claim whose cited revision moved says so | All six lanes (opinion) |
| Probes challenge | A failed probe raises a correction for him to judge | Run 08 survivor 3 (unchecked) |
| One decision per keystroke or touch | No batch | [own-5] for guesses; register 4 |
| Measure from day one | Queue age, minutes per decision, seeded-error catch rate | Register 11 |
| Judge against memory-off | Paired rescues and regressions | [grok-6+grok-7+grok-8] |

### 4.7 Capture from agent sessions

- A proposal is an explicit typed call by a session, through the CLI or MCP. Nothing is inferred from transcripts,
  hooks or memory files: transcript formats change between releases, Codex's session-end hook skips subagents, and
  Kimi's hooks fail open [kimi-21+kimi-22, kimi-27+kimi-26].
- Claude Code's auto memory is machine-local and unreviewed [grok-24]; it is not ingested.
- Evidence from a session is a pointer to a scrubbed `agent-record` segment [kimi-30+muse-12].
- When several sessions report one fact, each is kept as a separate submission and grouped on the queue; no parent
  agent merges them, since delegation lowers conflict detection [grok-23]. Grok's `ObservationRecorded` event and
  run 08's source count are two forms of this (unchecked).
- No pending text reaches another session (grok-31's products, and all six lanes).

### 4.8 The security model

The central rule is that agents propose and only Benjamin decides. On this workstation an agent shares the machine,
the shell and the service account with him, and git shows one author for both [own-10]. A rule that rests on the
caller saying which kind of principal it is holds only by convention there. Register question 4 decides whether a
decision carries a proof an agent cannot make.

```mermaid
flowchart LR
  subgraph WS[DankStation: shared machine and credentials]
    AG[Agent sessions]
    BJ[Benjamin]
  end
  AG -- propose scope or write MCP --> H[Model host]
  BJ -- decision, with a proof if chosen --> H
  H -- refuses CurrentAgent on decide --> H
  H --> RD[Reads: fields and pointers]
  RD --> AG
```

| Threat | Control | Standing |
| --- | --- | --- |
| A session sends an accept under Benjamin's credential | A signed decision, or accepted risk | Register 4 |
| A reused command id returns another's outcome | Shape A or C; actor in the input | [opus-6, gemini-2+astra-15] |
| An instruction rides in a published sentence | Publish fields only | Register 10 (run 08, unchecked) |
| One poisoned plan line echoed by five sessions | Count sources | Register 13 (run 08, unchecked) |
| Model output re-admitted as evidence | Never admitted | [astra-28+astra-29] |
| `import` or `Rewrite` reachable from an Api | Not exposed; `Rewrite` only for a leaked secret | [own-3, own-4] |
| A stdio MCP server or a hook authorizes | Authorize in the write host | [kimi-27+kimi-26] |
| Counts over a filtered list reveal hidden items | One reader in the pilot | [gemini-27], inference |
| An offline copy outlives a withdrawal | No offline reads in the pilot | [gemini-19+kimi-18+kimi-17] |
| Pending text injected into a session | Never | grok-31; all lanes |

### 4.9 The words

Outcome, Decision and Command are taken [muse-9+muse-10+muse-11], so the captures' Decision entity becomes the
accept and reject events, and CommandReceipt goes with the platform's receipts. The screen words below are lane
opinions for Benjamin to settle in the design documents.

| Word | Means | Source |
| --- | --- | --- |
| Needs you | A proposal waiting for Benjamin | muse (unchecked) |
| Published | Accepted and served | muse (unchecked) |
| Returned | Rejected, with a reason | muse (unchecked) |
| Taken back | Withdrawn; the import already says "take back" for undoing a confirm | muse (unchecked) |
| Blocked, Not blocked | The two claimed states | muse (unchecked) |
| Unknown | Benjamin accepted that nobody knows the state | run 08 (unchecked) |
| Not known | No version applies at that time | run 08 (unchecked) |
| Not checked | The pulse could not look | muse, run 08 (unchecked) |
| It changed, It was wrong | The two kinds of correction | run 08 (unchecked) |

## 5. Where the lanes disagree, and what settles each

| Topic | Sides | After the checks | What settles it |
| --- | --- | --- | --- |
| Aggregate shape | opus A; gemini B; astra, kimi D; grok A or B | B, D lose [gemini-2+astra-15] | Register 1 |
| Journal, receipts, outbox | opus, gemini cut; astra, kimi keep | Library has them [opus-7] | Register 1 |
| Idempotency | opus actor in input; gemini guard | Settled [opus-6, gemini-2+astra-15] | Actor in input |
| Receipt retention | opus forever; astra 30 days | Both true [opus-18, astra-16] | Set forever where hosted |
| Time rule and grain | layered; slicing; point oracle | Grain settled [astra-9]; see [gemini-20] | Register 6 |
| Where the model runs | apps/model; scope DO; own Worker | Open [own-9] | Register 7 |
| Agent write path | CLI; write MCP; both | Open; decisions 50 and 51 open [opus-42] | Register 5 |
| Offline intent queue | none; submit only; full | Open [grok-39+opus-17+kimi-15] | Register 14 |
| Support sets | one set; alternatives; classes | Open | Register 13 |
| Quint and Alloy | gemini yes; others no | No two-phase to model under A or C | Follows registers 1, 13 |
| Bulk review | gemini batch; muse none | Rule is for guesses [own-5] | Unresolved: is a proposal a guess |
| Review budget | muse caps; others measure | No grounded threshold [muse-25+muse-26+muse-27] | Register 11 |
| Where "blocked" lives | muse plans; others publications | Plan formats vary [muse-6+muse-7+muse-8] | Register 3 |
| Actor model | opus catalog; gemini, astra kernel | Not exclusive [opus-19+opus-20] | Settled |
| MemDev-Bench verified | opus unverified | Exists, numbers hold [grok-6+grok-7+grok-8] | Settled |
| What RD-Forget does | grok archive; gemini curator | Both are in it [grok-16+gemini-32] | Settled |
| Mention in the ontology PR | opus removed; grok unsure | Removed at 62821d8 [grok-40+opus-39] | Settled |
| Markdown and JSON-LD exports | kimi, gemini in; muse, grok defer | No pilot reader named | Unresolved |

The register numbers name the questions for Benjamin, most consequential first. Each is his because it is a product
rule or an architecture choice the checks leave open; the recommendation in brackets is this report's.

1. The consistency boundary of an acceptance: one instance per work item, one per scope, or a Decision (per item).
2. What a work item is: goal steps with PRs as evidence, steps and PRs, or goals, steps and PRs (steps).
3. Where "blocked" lives: publications that plans may challenge, or the plans (publications).
4. How a decision is proven to be Benjamin's: a passkey touch per decision, or his credential (a touch).
5. How agents submit: the CLI with a propose scope, a write MCP server, or both (the CLI).
6. What a correction means: open-ended versions marked Changed or Refuted, the layered rule, or slicing
   (open-ended).
7. Where the model runs: `apps/model`, its own Worker, or inside `apps/knowledge` (`apps/model`).
8. Whether Benjamin publishes his own claim in two steps, marked self-accepted, or directly (two steps).
9. Whether every Cleared needs a machine-checked witness (yes; his own word goes through his own proposal).
10. Whether a publication stores only fields and a closed reason, never the agent's sentence (fields only).
11. How review load is bounded: measure first, caps from day one, or expiry only (measure first).
12. Whether sessions receive accepted claims without asking (only when they ask).
13. What support a proposal carries, and whether self-sourced support may be accepted (one set, labelled, allowed).
14. Whether the pilot has an offline submit queue (no).

## 6. What to build and vendor before the core

| What | Build, vendor, drive or leave | When | Evidence |
| --- | --- | --- | --- |
| Domain beta.88-bd9d55b, Effect 4.2.1 | Use as pinned; vendor nothing new | Goal 1 | [grok-41+opus-2, grok-38b] |
| `toCli`, `toMcp`, `toToolkit`, `ExternalSystem` | Check each against npm beta.88 | Goal 2 | [opus-16, opus-37] |
| `@alchemy.run/ai`, ontology PR builds | Leave | None | [grok-40+opus-39, opus-40+opus-41] |
| The substrate ports | Leave; mirror an evidence port | Goal 1 | [opus-33+opus-34+gemini-13+kimi-32] |
| `packages/knowledge/domain` | Build with `create-package` | Goal 1, step 1 | [opus-24+opus-25] |
| Kernel actor and agent contexts | Drive | Goal 1 | [gemini-12+astra-19] |
| Digest profile and span unit | Build, pure | Goal 1 | [astra-30, gemini-23+kimi-41] |
| The as-of fold | Build, pure | Goal 1 | [own-1, own-8] |
| Reason codes as a `LiteralKit` | Build if register 10 picks fields | Goal 1 | Run 08 (unchecked) |
| Probe types and their sweep | Build if register 9 picks witnesses | Goals 1 and 2 | Run 08 (unchecked) |
| A write route in `packages/access` | Build | Goal 2 | [opus-23] |
| Per-decision passkey assertion | Build if register 4 picks it; first prove the plugin signs | Goal 2 | [own-6] |
| `agent-record` segments | Drive by pointer | Goal 2 | [kimi-30+muse-12] |
| Briefings MCP server | Leave read-only | None | [kimi-28+kimi-29] |
| D1 projections | Drive through Views; guards fail | Goal 2 | [astra-21, astra-22] |
| DuckDB | Disposable analysis only | Later | [astra-24+kimi-2] |
| Graphiti, Zep, Mem0, Obsidian, CRDTs, sync engines | Leave | None | [grok-26+grok-27, grok-30, kimi-7+kimi-8] |
| Vectors, full-text index, PROV-O, OWL, HermiT | Leave out of the pilot | None | [kimi-3+kimi-4, gemini-15] |

Built first, before any aggregate: the package, the value schemas, the digest profile and the fold. Each is pure,
each has a test that can be written before it, and none depends on an open question except the fold's correction
rule (register 6) and the schemas' work-item kinds (register 2).

## 7. The test-first order for the first three goals

No checks run on any machine; hosted CI proves each step (decision 4). Each row's test is written before its code.

```mermaid
flowchart LR
  subgraph G1[Goal 1: the domain]
    a1[Package] --> a2[Values] --> a3[Digest] --> a4[Fold] --> a5[WorkItem] --> a6[Reads] --> a7[Proofs]
  end
  subgraph G2[Goal 2: CLI, MCP, host]
    b1[npm check] --> b2[Host suite] --> b3[Projections] --> b4[Access] --> b5[CLI and MCP] --> b6[Staging]
  end
  subgraph G3[Goal 3: apps/knowledge]
    c1[App] --> c2[Queue] --> c3[History] --> c4[Pulse] --> c5[Measures]
  end
  G1 --> G2 --> G3
```

**Goal 1: `packages/knowledge/domain`.**

| # | The test first | Then | It proves |
| --- | --- | --- | --- |
| 1 | The export map has the kinds' patterns and no `./*.query` | `create-package` | [gemini-6+opus-28] |
| 2 | Values round-trip; an end date fails; "A😀B" spans count code points | Value schemas | [gemini-23+kimi-41] |
| 3 | Reordered support sets give one digest; NFC and NFD give two | The digest profile | [astra-30] |
| 4 | T-17's readings, the 10:00 edge, the refuted start, the property test | The pure fold | [astra-9, own-8] |
| 5 | Accept commits status and version together; stale head refused | WorkItem `decide`, `evolve` | [opus-7] |
| 6 | An agent actor's accept is refused; a stranger's is refused | Separation rule | [gemini-12+astra-19] |
| 7 | Resend: same receipt; new input fails; rejection decided again | Actor in input | [opus-4+opus-5, opus-6] |
| 8 | `recordedAt` stays non-decreasing when the story clock steps back | `evolve` | [own-1] |
| 9 | Queue and own-status reads; withdrawn items answer nothing | Five reads | [astra-2+astra-3, own-8] |
| 10 | A unique token in a proposal note never appears in a read | Publication fields | [astra-28+astra-29] |
| 11 | Invariants proved; Verify's assumptions asserted | Prove, Verify | [gemini-3, gemini-4+gemini-5] |
| 12 | Two-person cases with two fixture identities | Fixtures | Decision 2 |
| 13 | `ListOpenBlockers` at a cutoff matches under per-item order | A fixture | Register 1 |

Steps 2 and 4 wait on registers 2 and 6; step 10 on register 10; a signature field in step 6 on register 4.

**Goal 2: the CLI, the MCP surface and the host.**

| # | The test first | Then | It proves |
| --- | --- | --- | --- |
| 1 | Each new block's declaration is in npm beta.88 | A history note like step 1's | [opus-16, opus-37] |
| 2 | Two accepts on one item at once: one wins; crash, then resend | Real adapter | [opus-7, astra-20+kimi-16] |
| 3 | A resend 31 days later on the test clock gets the first receipt | Retention: forever | [opus-18, astra-16] |
| 4 | A zero-row guard fails the batch; a redelivered event applies once | D1 projections | [astra-21, astra-25] |
| 5 | An agent credential's accept is refused; items stay read-only | The write route | [opus-23] |
| 6 | Propose, history and open-blockers stories through the CLI | `toCli` | [opus-13+opus-14+opus-15] |
| 7 | MCP over HTTP authorizes in the host; briefings server unchanged | `toMcp`, register 5 | [kimi-27+kimi-26] |
| 8 | A decision without a valid assertion is refused | Signing page, if register 4 | [own-6] |
| 9 | A merged PR raises one challenge and changes no answer | Probe sweep, if register 9 | Run 08 |
| 10 | T-17 and one real goal step end to end on staging | Staging deploy | Decision 3 |

**Goal 3: `apps/knowledge`.**

| # | The test first | Then | It proves |
| --- | --- | --- | --- |
| 1 | The app signs in through the existing access packages | Create the app | Decision 3 |
| 2 | The queue lists one row per item and state, sources counted | The queue screen | Section 4.6 |
| 3 | Item history answers with both dates set and shows corrections | The history screen | Section 4.4 |
| 4 | The pulse counts the chosen kind and says "Not checked" | The pulse | Registers 2, 3 |
| 5 | Queue age and minutes per decision are recorded | Measures | Register 11 |
| 6 | A paired run against memory-off on real tasks | The evaluation | [grok-6+grok-7+grok-8] |

Every screen step is done only when seen on screen, as the repository requires.

## 8. Every claim with its verdict

### 8a. The sceptics' verdicts

| Id | Claim | Verdict | Evidence |
| --- | --- | --- | --- |
| grok-41+opus-2 | Effect 4.2.1 is in the root catalog; Domain beta.88-bd9d55b is pinned by 11 package.json files, all overridden to the vendored tgz and patched; no `@alchemy.run/ai`; no `packages/knowledge` | corrected | package.json:40,73,95,140; bun.lock:1151,1275. The lanes said 3 dependents |
| opus-19+opus-20 | The catalog's Actor holds memberId, role and an optional kernel AgentRun; its Session middleware provides CurrentActor | confirmed | catalog/domain/src/Actor/Actor.context.ts:17,39-51,76; Session.middleware.ts:24 |
| gemini-12+astra-19 | The kernel keeps CurrentActor and CurrentAgent apart; requireRole also checks the agent's maxRole | confirmed | kernel/src/Actor.context.ts:32,59-85; Agent.context.ts:30 |
| opus-21 | The kernel's AgentRun has agent and maxRole | confirmed | kernel/src/AgentRun.schema.ts:24-32,46-77 |
| opus-23 | Every machine credential in packages/access is read-only | confirmed | McpIssuer.config.ts:32,81,100; DeviceGrant.config.ts:3; KeyRules.config.ts:2-3 |
| opus-24+opus-25 | create-package offers six layers; a context domain starts with eight files and depends on @beep/identity and effect | confirmed | CreatePackage.schema.ts:62; CreatePackage.data.ts:108,490-502 |
| gemini-6+opus-28 | The query and projection kinds export nothing; the catalog has no ./*.query export | confirmed | Kinds.schema.ts:421,630,633; catalog/domain/package.json:9-31 |
| astra-18 | The catalog describes its model as running in memory | confirmed | Catalog.model.ts:6-7; the header looks stale beside apps/model/src/Catalog.host.ts:1-3 |
| opus-18 | apps/model keeps command receipts forever | confirmed | apps/model/src/Retention.data.ts:19; ModelRuntime.host.ts:27 |
| opus-16 | Nothing on main imports toMcp, toCli, toToolkit, Rewrite, Vault or ExternalSystem | confirmed | rg over packages/ and apps/: only test strings and the kinds table |
| kimi-28+kimi-29 | The briefings MCP has two read-only tools; its adapter downloads a whole generation before DuckDB | confirmed | Witness.mcp.ts:18-36; WitnessRead.adapter.ts:45-95 |
| grok-43+muse-1+muse-2+muse-3 | The four decisions: whole design pilot first; Benjamin and agents; apps/knowledge after domain and CLI/MCP; primitives in goal 1 | confirmed | decisions/2026-12-09-*.md |
| grok-42+kimi-31 | The briefings SPEC serves briefings and read-only SQL and excludes writes and agent notes | confirmed | goals/agent-briefings/SPEC.md:4,30-31,42-43 |
| kimi-30+muse-12 | agent-record keeps native bytes, redacts on the machine, emits receipts and keeps session cuts out of this repo | confirmed | goals/agent-record/SPEC.md:20-23,31-32,48-49,60-62 |
| opus-33+opus-34+gemini-13+kimi-32 | knowledge-substrate-ports is on a branch, plans 36 packages in six waves, waits on active modeling-ports | confirmed | git ls-tree origin/main is empty; branch head is now 000fcbd09c |
| opus-40+opus-41 | The ontology experiment merged in #1392; scratchpad depends on pkg.alchemy.run PR-3873 builds | confirmed | git show 79668c14d; scratchpad/package.json:14-15; root bun.lock has none |
| opus-37 | npm beta.88 holds all 208 Alchemy blocks imported on main | confirmed | goals/alchemy-off-the-pin/history/2026-12-05-step-1-npm-ceiling.md:4,9,11 |
| opus-42 | alchemy-domain decisions 50 and 51 are open | confirmed | explorations/alchemy-domain/DECISIONS.md:18,56-57 |
| muse-6+muse-7+muse-8 | Goals have SPEC and PLAN, one-word step status, completion by goals done; blocker headings vary (29, 9 and 6 of 96; Waits on in 37) | corrected | goals/README.md:15,20-25,49-52. The lane said one fixed format |
| muse-9+muse-10+muse-11 | Outcome, Decision and Command are taken; the Decision term does not say frozen | corrected | docs/terms/outcome.md:4; decision.md:4; command.md:4 |
| astra-1+kimi-45 | The captures require accept to commit decision, version, receipt and outbox together through one scoped journal | confirmed | capture/03:39,51; capture/01:69; capture/08:55-57 |
| astra-2+astra-3 | The three reads omit pending review; the PRD requires queue age | confirmed | capture/03:66-70; capture/07:23,45,58 |
| astra-8+muse-5 | 04:49 takes the latest qualifying acceptance by revision; T-17's outcomes agree across 04 to 08, its grain and closing step do not | corrected | capture/04:49,55-57; 05:120-123; 06:59; 07:32; 08:95-102,122 |
| astra-9 | T-17 clears at 10:00Z on 2 Dec, not at a day boundary | confirmed | capture/04:51,56 against capture/07:32 |
| opus-1 | The vendored Domain is 2.0.0-beta.88 | confirmed | tgz package/package.json:2-3; vendor/alchemy/sources.json |
| opus-3 | The envelope holds id, stream, seq, at, commandId and correlationId, and no scope position | confirmed | src/Aggregate.ts:57-73; src/Read.ts:27 |
| opus-4+opus-5 | On one aggregate a resend returns the receipt and other input fails CommandIdReused; a rejection is decided again; a Decision has no reuse check | corrected | src/Aggregate.ts:252-258; Model.ts:1508-1513; Platform.ts:337-339,395-397 |
| opus-6 | The reuse fingerprint covers the encoded command, not the actor | confirmed | src/Model.ts:1507-1513; Aggregate.ts:370; Platform.ts:418-423 |
| gemini-2+astra-15 | On a Decision a resend returns the cached receipt whatever the input; middleware runs, decide does not | corrected | src/TwoPhase.ts:291-303,350-355; Model.ts:1724-1730; Api.ts:849-854 |
| astra-16 | The Durable Object adapter keeps receipts 30 days by default | confirmed | src/DurableObjects.ts:355-361,388 |
| astra-17 | A reply lists stream and version pairs, with no scope-wide group end | confirmed | src/Command.ts:82-86,98-110 |
| opus-11+opus-12 | A View read can wait atLeast a stream version; a projection has a replay version | confirmed | src/View.ts:29-47,331-338; Projection.ts:100-106 |
| grok-38a | beta.88 dropped the command target; commands route by the aggregate's keyOf over an id in the input | corrected | beta.87 and beta.88 Command.ts; src/Aggregate.ts:190-194. The cited blog post does not say it |
| grok-39+opus-17+kimi-15 | Alchemy's local-first model records offline intents for a deciding server; no sync engine | confirmed | alchemy.run/domain/local-first; explorations/alchemy-domain/research/concepts/local-first.md:91-115 |
| opus-7 | Each instance is one Durable Object committing events, state, receipt and outbox in one transaction | confirmed | skills/alchemy-domain/references/hosting.md:3; src/DurableObjects.ts:1532-1543 |
| gemini-1 | Multi-aggregate Decisions commit by TwoPhase across instances, with no sequencer | confirmed | lib/TwoPhase.d.ts:176-186; src/DurableObjects.ts:3800 |
| opus-8+opus-9+opus-10 | A Decision's primary is its first read; no schedule or predict; held instances fail after about 13 s while the primary is down; lost races fail after about 20 s | corrected | src/TwoPhase.ts:5,255-261,362; DurableObjects.ts:1378. The lane said the Decision waits 13 s |
| gemini-3 | Prove returns Unknown past 4096 paths, 256 for lock checks | confirmed | lib/Prove/internal/Induction.js:41,67-70; Lock.js:12,36-39 |
| gemini-4+gemini-5 | Verify assumes schema-bounded externals, open middleware, unchecked projections and queries, atomic decisions, two extra items; relations proved only within a decision | corrected | lib/Prove.d.ts:208; src/Verify.ts:468-475; Relation.d.ts:38-41,61-65; the test is under catalog/domain/test/ |
| opus-13+opus-14+opus-15 | toToolkit and toMcp are in src/Ai.ts, toCli in src/Cli.ts; Prove loads z3 only when it runs | confirmed | src/Ai.ts:137,224; Cli.ts:486; Prove.ts:7 |
| grok-38b | beta.88 adds @alchemy.run/ai and Verify; its Effect peer is ~4.2.0, which 4.2.1 satisfies | corrected | npm peerDependencies of all three packages; package.json:140. The lane said about 4.1.7 |
| opus-38 | npm's latest Domain is 2.0.0-beta.88, published 3 Dec 2026 | confirmed | registry.npmjs.org dist-tags and time |
| grok-40+opus-39 | PR #3873 is an open draft (+16,353/-107, 133 files); its head 62821d8 removed Mention | confirmed | gh api pulls/3873; commit 62821d8 |
| astra-20+kimi-16 | A SQLite Durable Object has private, strongly consistent storage and a transactionSync that rolls back on throw | confirmed | developers.cloudflare.com, SQLite storage API |
| astra-21 | A zero-row conditional update succeeds inside D1 batch() | confirmed | developers.cloudflare.com, D1 batch |
| astra-22 | D1 sessions give sequential consistency, not isolation across calls | confirmed | developers.cloudflare.com, D1 read replication |
| astra-23+kimi-1 | SQLite has one writer at a time; WAL lets readers run beside it; synchronous=NORMAL can lose recent commits | confirmed | sqlite.org/isolation.html; sqlite.org/wal.html |
| astra-24+kimi-2 | DuckDB writes from one process only | confirmed | duckdb.org, concurrency |
| kimi-3+kimi-4 | DuckDB's persistent HNSW is experimental and can corrupt; its FTS indexes are static | confirmed | duckdb.org, vss and full_text_search |
| astra-25 | Cloudflare Queues deliver at least once | confirmed | developers.cloudflare.com, Queues delivery guarantees |
| gemini-21+grok-35+grok-36 | Datomic has transaction time only; XTDB v2 has SQL valid and system time; its production notes and a 2025 trial | confirmed | docs.xtdb.com; docs.datomic.com filters; XTDB 2.2.0 release notes |
| grok-1+muse-19 | arXiv:2603.27116 is The Price of Meaning, submitted 28 Mar 2026 | confirmed | arxiv.org/abs/2603.27116 |
| grok-2+gemini-28+muse-20 | Its Theorem 7 covers kernel-threshold memories under A1 to A5 and allows an exact record or verifier as a way out | confirmed | arXiv html v1, Theorem 7 |
| grok-5+gemini-36+kimi-36+muse-23+opus-45 | MemDev-Bench exists (20 Oct 2026, 555 base and 4,869 historical tasks); memory rescues and harms | confirmed | arxiv.org/abs/2610.27524 |
| grok-6+grok-7+grok-8 | MemDev-Bench: 35.3% to at best 42.6%, harm 4.8% to 9.9%; harm beats rescue on preservation under noisy and repo history; one configuration | confirmed | arXiv html v1, Tables 2 and 3, limitations |
| grok-9+muse-21 | VibeMemBench (20 Sep 2026) has 111 targets from 90 repositories, each kept when injected experience helped | confirmed | arxiv.org/abs/2609.23570 |
| grok-10+muse-22+opus-43+kimi-35 | 11 of 12 memory pairings did not beat memory-off; frozen injection helped 4 of 5 solvers | confirmed | arXiv 2609.23570 abstract |
| grok-11+grok-12+gemini-29+kimi-44 | DISCERN (Amazon, NeurIPS 2026 workshop) uses synthetic ENT-310 and LoCoMo; entity resolution on n = 15 | confirmed | arXiv 2611.15729, Tables 1 and 9 |
| grok-14+gemini-30+kimi-40 | Agent Zero's citation lock is syntactic, with no component ablations | confirmed | arXiv 2608.29606, Definition 2 |
| grok-15+gemini-31+kimi-39 | SodaMem's 92.8% is best of three, self-graded; its fusion weights are unablated | confirmed | arXiv 2608.08055, pp. 1, 5, 7 |
| grok-16+gemini-32 | RD-Forget keeps an archive and suppresses superseded slots, and uses a query-conditioned LLM curator | confirmed | arXiv 2609.10263, abstract and html |
| grok-17+gemini-33 | The Davidson Neo4j drop is 5/8 against 3/8, graded by token overlap | confirmed | arXiv 2607.26520, html |
| grok-19+opus-44+kimi-37 | PULSE has 1,573 questions over 30 synthetic histories; state oracle 78.1, citation oracle 66.9, ReAct 31.4, Graphiti 18.3; the oracles are diagnostic, not comparable; the metric name is unconfirmed | corrected | arXiv 2611.28374, Table 1 |
| grok-21+grok-18+gemini-34 | The other cited ids exist; Olympia (2611.41223) is an unimplemented position paper | confirmed | each arXiv abstract page |
| grok-22+gemini-35 | KM reports agents overstating proofs; a Lean development coexisted with wrong answers | confirmed | arXiv 2612.07506 |
| grok-23 | Required delegation lowered conflict detection from 16.2% to 13.2% | confirmed | arXiv 2611.22245, abstract |
| gemini-22+kimi-38 | Zep and Graphiti mix cosine, BM25 and graph search; some categories degrade; invalidation changes an edge in place | confirmed | arXiv 2501.13956, Tables 2 and 3, section 2.2 |
| kimi-34 | STALE: implicit invalidation fails widely; the best model scores 55.2% | confirmed | arXiv 2605.06527 |
| grok-24 | Claude Code auto memory is on by default locally, machine-local, loaded to 200 lines or 25 KB | confirmed | code.claude.com/docs/en/memory |
| grok-25 | A secondary page says Codex memories default off and Cursor removed Memories in 2.1 | confirmed | kitquarry.com, 12 Nov 2026; vendor pages not opened |
| grok-26+grok-27 | Graphiti's MCP server calls itself experimental with no authentication (mcp_server/README.md); a practitioner saw empty results from version skew and keeps write tools from agents | corrected | getzep/graphiti mcp_server/README.md:10-17; renezander.com, section 4 |
| grok-30 | Mem0 open-source v3 add() returns only ADD events | confirmed | docs.mem0.ai, migration from v2 to v3 |
| grok-31 | Hive, Erkle, TeamBrain and Attest gate shared memory on a person; Attest has no MCP approval tool | confirmed | each project's page |
| kimi-7+kimi-8 | Automerge and Yjs merge or persist changes; neither page speaks of authorization | confirmed | automerge.org; docs.yjs.dev |
| kimi-9+kimi-10+kimi-11+kimi-12+kimi-13+kimi-14 | Electric, PowerSync, Zero, LiveStore and Jazz leave writes and authorization to the app, or reject offline writes | confirmed | each vendor's documentation |
| kimi-19+kimi-20 | Obsidian stores Markdown; Sync's automatic merge can duplicate text | confirmed | obsidian.md help pages |
| kimi-21+kimi-22 | Claude Code's transcript format changes between versions; Codex SessionEnd skips subagents and may be late | confirmed | code.claude.com sessions; developers.openai.com hooks |
| gemini-15 | prov:Bundle is an Entity, prov:used has domain Activity, and Entity and Activity are disjoint | confirmed | w3.org/ns/prov-o.ttl; PROV-CONSTRAINTS, constraint 55 |
| gemini-16 | PROV-DM invalidation starts destruction, cessation or expiry, time limits and attribute changes included; alternateOf says two entities present aspects of a common thing | corrected | w3.org/TR/prov-dm, sections 5.1.8 and 5.5.2 |
| gemini-7+gemini-8 | In gist 14.1.0 Event is disjoint with six classes, Language included, not with Content; inventory.owl.ttl has 4 disjoint pairs | corrected | gistCore.ttl v14.1.0; Terms.vocab.ts:67-72 |
| gemini-9+gemini-11 | Gate 3 refuses prov: IRIs; Project.rules.ts lists refuse SKOS predicates; Lift mints three kinds of IRI | corrected | Constructs.rules.ts:467-468,543-549; Project.rules.ts:420-434; Lift.rules.ts:191,508,673 |
| gemini-20 | SQL:2011 has SYSTEM_TIME and user-named application-time periods; rows split only on FOR PORTION OF; no Unknown | corrected | Kulkarni and Michels, SIGMOD Record 41(3), 2012 |
| gemini-23+kimi-41 | Web Annotation counts code points; JavaScript offsets are UTF-16 units | confirmed | w3.org/TR/annotation-model; ECMA-262 |
| astra-30 | JCS keeps Unicode as it is and has no sets | confirmed | RFC 8785, sections 3.1 and 3.2.3 |
| gemini-26 | Zanzibar stops the new-enemy problem with external consistency plus zookie-bounded reads, which need client cooperation | corrected | Zanzibar, USENIX ATC 2019, section 2.2 |
| gemini-27 | Exact counts over query sets leak single records; applying it to coverage flags is the lane's inference | corrected | Denning, Denning and Schwartz, ACM TODS 4(1), 1979 |
| gemini-19+kimi-18+kimi-17 | Cryptographic erase needs no prior plaintext; SQLCipher cannot recall exported plaintext (a sound inference) | confirmed | NIST SP 800-88r2 FAQ, Q5 and Q9; zetetic.net |
| astra-28+astra-29 | OWASP ASI06 lists preventing self-reingestion; peer-reviewed work shows contaminated memory's effects | confirmed | genai.owasp.org ASI06; NeurIPS 2024 and 2025 |
| kimi-27+kimi-26 | MCP authorization is optional (SHOULD for HTTP, SHOULD NOT for stdio); Kimi hooks fail open | confirmed | modelcontextprotocol.io, 2025-11-25; kimi.com hooks |
| muse-25+muse-26+muse-27 | The Cisco figures hold (2,500 reviews, 200 to 400 lines, 60 to 90 minutes) but come from a vendor code-review case study; agent approval fatigue rests on practitioner writing | corrected | smartbear.com case study and guide; aipatternbook.com |
| muse-30+muse-24 | NBER 33348: no average gain, and unexplained surveillance cut output; SPACE warns against activity alone | corrected | nber.org/papers/w33348; the SPACE paper |

### 8b. Checked by this synthesis

| Id | Claim | Verdict | Evidence |
| --- | --- | --- | --- |
| own-1 | `evolve` receives each event's envelope, so state can keep `envelope.at` | confirmed | tgz src/Aggregate.ts:222-227 |
| own-2 | `decide` gets id, commandId, stream, version and `now`, and may read middleware context | confirmed | tgz src/Aggregate.ts:40-51,200-207 |
| own-3 | `Client.import` appends without `decide`, at now or a given earlier time, refusing disorder | confirmed | tgz src/Aggregate.ts:474-497 |
| own-4 | `Rewrite` keeps, replaces or removes stored events | confirmed | tgz src/Rewrite.ts:9-30 |
| own-5 | The no-bulk-accept rule for guesses is in agent-decisions.md, not proposals.md | confirmed | docs/standards/agent-decisions.md:25; rg "bulk accept" |
| own-6 | Passkeys are registered for signed-in members, user verification required | confirmed | packages/access/host/src/Passkey.config.ts:1-25 |
| own-7 | Only the catalog's server Api reads the acting-agent header | confirmed | catalog/domain/src/Actor/values/ActingAgent.value.ts:1-30 |
| own-8 | 04:49: unknown where no version applies, no older fallback, Cleared needs evidence, withdrawal hides all | confirmed | capture/04:46,49,57 |
| own-9 | `apps/model` hosts Usage, Usernames and Catalog | confirmed | apps/model/src/Models.host.ts:13-43 |
| own-10 | The last 200 commits on main have one author name, two addresses; 103 carry a Claude trailer | confirmed | git log origin/main -200 |

---
type: Research
title: "Lane report, Gemini 4 Neon: formal models and standards"
description: "Time, provenance, the entity model, the taxonomy, access control and invariants. The lane's own report, unedited and unchecked here; report 07 says which of its claims held."
---

# Federated Knowledge — Formal Model and Standards Research Report (GEMINI Lane)

## 1. Verdict

The packet splits into two incompatible architectures: `capture/01–08` define a scoped publication domain (`@inventory/knowledge-domain`), while `federated-agent-knowledge-architecture.md` bolts on a six-plane, three-tier PROV-O / OWL 2 DL stack that violates W3C PROV-O and live repository gates. Five structural defects inside `capture/01–08` will also break implementation:
1. `KnowledgeJournal`'s single-transaction scope journal contradicts `@alchemy.run/domain`'s per-key Durable Objects and `TwoPhase` runtime, whose `TwoPhase.decide` omits `requestDigest` conflict and live-auth checks on `commandId` replay.
2. Layered-override bitemporal queries resurrect stale `Blocked` versions after bounded corrections and cannot retract bad start dates without false `Cleared` or terminal withdrawal.
3. Permanent `Decision`/`DomainEvent` rows hold FKs onto TTL-prunable `CommandReceipt`; `actorKind`, `actingAgentId`, and `policyRevision` are missing; and six schema fields leak private sources.
4. Suppressed-item `"incomplete coverage"` flags and raw event positions create 1-bit differencing oracles on `ListOpenBlockers`.
5. The seed's PROV-O + gist 14.1.0 plan fails Gate 3, makes `ProvBundle` OWL-inconsistent, and relies on a false `gist:Event ⊥ gist:Content` premise.

Build natively on `@alchemy.run/domain` + `IdempotencyGuard`, SQL:2011 slice-splitting (`Blocked | Cleared | Unknown`), strict non-interference, an 8-term PROV-O export, and Quint/Alloy specs for Z3's blind spots.

---

## 2. Answers A to E

### A. The single most damaging flaw in the proposed design

**The write-architecture collision between `capture/03–04`'s single-journal contract and installed `@alchemy.run/domain`, compounded by missing `requestDigest` replay checks.** `capture/03` demands one scoped ACID journal allocating total-order `position`s across `Proposal`, `Publication`, `Decision`, `CommandReceipt`, `DomainEvent`, and `OutboxEntry`, yet `capture/02` invokes `@alchemy.run/domain` aggregates, `Knowledge.model.ts`, and `Prove`/`Verify`. Installed `@alchemy.run/domain` (`2.0.0-beta.88-bd9d55b`) isolates each aggregate key in its own Durable Object coordinated via `TwoPhase.twoPhase` (`TwoPhase.d.ts:176-180`) with no global scope sequencer, and `TwoPhase.decide` (`TwoPhase.js:122-133, 181-186`) returns cached `Decided` receipts solely by `commandId`—skipping `requestDigest` conflict and live authorization checks. Building `capture/02–04` verbatim forfeits either the repo's Z3/Cloudflare runtime or its command-conflict and atomicity guarantees.

### B. The part of the design you would delete from the pilot

**Delete the three-tier PROV-O OWL 2 DL / HermiT metamodel (`@beep/prov`, 13 `QualifiedInfluence` classes, dual-write `Lift.rules.ts`, Gate 8 `CQ-PROV-01–08`, Gate 9 `FC-PROV-01–06`) and the custom `src/Journal/` stack (`KnowledgeJournal.port.ts`, `OutboxEntry`, `DomainEvent.union.ts`).** Full PROV-O expands graphs 5–8×, fails Gate 3 (`Constructs.rules.ts:466-578`), and serves zero pilot consumers; a read-only 8-term PROV-O JSON-LD/Turtle serializer over DTOs suffices. Native `@alchemy.run/domain` (`Domain.Aggregate`, `Domain.Decision`, `Domain.Projection`, `ReceiptKey`) plus a thin `IdempotencyGuard` removes a duplicate event-sourcing framework.

### C. The part missing from the pilot that it cannot ship without

1. **Delegated agent identity (`actorKind`, `actingAgentId`, `policyRevision`):** Required to enforce and prove that agents (`CurrentAgent` present) only submit proposals while direct humans (`CurrentAgent` absent) ratify or withdraw.
2. **Bitemporal slice-splitting with explicit `Unknown` disposition + immutable `PublicationWithdrawal`:** Eliminates bounded-correction blocker resurrection, permits retracting erroneous start dates without false `Cleared`, and preserves who/why/when withdrew after retry caches expire.
3. **Closed-enum `ReasonCode` and strict non-interfering reads:** Closes leaks from free-text rejection strings, shared private `revisionRef`, unsalted digests, raw event positions, and ACL-driven `"incomplete coverage"` flags.

### D. With one human and many agents as the pilot's people, what changes in the product requirements

1. **Human-vs-agent separation replaces two-human self-review blocks (P-02, P-04):** Agents run under Benjamin's `CurrentActor` via `asAgent(run)` (`Agent.context.ts:37-85`); disallowing `submittedBy === decidedBy` deadlocks the pilot. Gate ratification/withdrawal on `CurrentAgent === None`.
2. **Review-queue flood control replaces human adoption friction (P-04, P-06):** Concurrent agent sessions require per-work-item proposal grouping, idempotent submission dedup, auto-stale markers when PRs merge or heads advance, and batch accept/reject.
3. **Agent CLI/MCP intake replaces offline laptop notes as primary producer (P-01, P-03):** Agents submit proposals citing scrubbed `agent-record` segments, commits, PRs, and CI runs via scoped CLI/MCP; offline SQLite queueing becomes secondary.
4. **Two-person ACL isolation moves to fixture proofs; secret hygiene stays live Day 1 (P-02, P-07, P-09):** Prove revocation/differencing on deterministic multi-identity fixtures (`decisions/2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md`) while running `@beep/redaction` + `quotesSession` guards live before `Released` promotion.
5. **Evaluation becomes matched rescue-vs-regression coding trials:** Following `VibeMemBench` (`2609.23570`) and `MemDev-Bench` (`2610.27524`), measure rescued tasks, memory-regressed tasks, and review minutes per ratified claim.

### E. Order of work for the first three goals, each with its definition of done

1. **Goal 1 — `knowledge-domain-core` (`packages/knowledge/domain` + formal specs):**
   - *Scope:* `bun run beep create-package knowledge --family context --layer domain`; Effect Schema v4 values, `Proposal` + `Publication` aggregates, `AcceptProposal` `Domain.Decision`, `Knowledge.model.ts`, `SupportVisibility.rules.ts`, bitemporal slice-splitting projection, `IdempotencyGuard`, and 8-term PROV-O export.
   - *DoD:* Test-first values/rules; Z3 `Prove` proves I1–I4 under a locked rule file (`require.proved`); `Verify.model` passes; Quint (`two-phase-fencing.qnt`) verifies I5/I6/I10 and Alloy (`scope-support.als`) verifies I8/I9; `fast-check` proves cold-rebuild equivalence, T-17, bounded non-resurrection, and twin-store non-interference; `bun run check:full` + `bun run beep goals done knowledge-domain-core` pass in CI.
2. **Goal 2 — `knowledge-cli-mcp` (`packages/knowledge/contract`, `host`, CLI + MCP):**
   - *Scope:* Durable `DomainCloudflare` / SQLite host + `ReceiptKey`, read-only `WorkItemDirectory` (GitHub PRs + `goals/`) and `EvidenceAccess` (`agent-record` + Git/CI), split `Domain.Api` surfaces (`AgentProposeApi` via `DomainAi.toMcp`/CLI, human-only `ReviewerApi`, `LeadReadApi`), and restart/concurrency/revocation/restore tests.
   - *DoD:* Agents propose live via CLI/MCP; Benjamin reviews/corrects/withdraws via CLI; T-17, revocation, and differencing pass across restarts; Markdown and JSON-LD exports match; `bun run check:full` + `goals done` pass in CI.
3. **Goal 3 — `knowledge-app` (`apps/knowledge`):**
   - *Scope:* Cloudflare Worker + Vite/React app (`@inventory/ui`) with Benjamin's grouped review queue and lead operational pulse (dual-clock picker, connector-only coverage banner, evidence drawer).
   - *DoD:* Non-production Alchemy deploy; headless Playwright QA verifies review, retroactive correction, withdrawal suppression, and evidence open; 20-task rescue-vs-regression trial logged; `bun run check:full` + `goals done` pass in CI.

---

## 3. Findings on the documents

### F-01. Seed falsely claims `gist:Event` is disjoint with `gist:Content`, breaking FC-PROV-01
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §4.3.1, §4.5 — *"In gist 14.1.0 (projected across 24 disjoint pairs …), gist:Content, gist:Person, gist:Organization, gist:Event, and gist:PhysicalIdentifiableItem are mutually disjoint."*
- **Found:** `Terms.vocab.ts:67-72`, `inventory.owl.ttl:25-58`, `11-gist-projection-and-alignments.md:233-263`. Live `inventory.owl.ttl` has **4** disjoint pairs (not 24), and in gist 14.1.0 `gist:Event` is disjoint only with `Aspect`, `Category`, `Magnitude`, `UnitOfMeasure`, `TimeInterval`—never `Content`, `Person`, `Organization`, or `PhysicalIdentifiableItem`. HermiT silently passes `FC-PROV-01`.
- **Action:** Add explicit local `DisjointGroup` to `@beep/vocabulary/Model` before any future OWL provenance projection.

### F-02. Seed's `ProvBundle` violates PROV-O domain axioms and self-contradicts FC-PROV-01
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §4.2 (L187), §4.4 (L227), `FC-PROV-04` — `prov:Bundle` carries `prov:used` / `prov:qualifiedUsage`.
- **Found:** W3C PROV-O (`https://www.w3.org/TR/prov-o/#used`) and PROV-CONSTRAINTS Constraint 55 (`https://www.w3.org/TR/prov-constraints/#entity-activity-disjoint`): `prov:Bundle ⊑ prov:Entity`, `rdfs:domain(prov:used) = prov:Activity`, and `Entity ⊥ Activity`. Attaching `prov:used` to `prov:Bundle` makes the graph OWL-inconsistent.
- **Action:** Attach `prov:used` to an explicit `ProposalReview`/`AnswerGeneration` `prov:Activity`; reserve `prov:Bundle` for named-graph metadata.

### F-03. Seed's PROV-O projection violates five hard rules of live Gate 3, `Project.rules.ts`, and `Lift.rules.ts`
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §4.1–4.3 (L145–214) — `ProvVocab`, dual-written SHA-256 qualified nodes in `Lift.rules.ts`, and `prov:SoftwareAgent ⊥ gist:Person`.
- **Found:** `Constructs.rules.ts:466-578`, `Project.rules.ts:44-51, 395-434, 510-528`, `Rdf.vocab.ts:145-150`, `Rules.rules.ts:423-427, 889-917`, `Lift.rules.ts:136, 486-540`: (1) `RdfVocab` whitelists only `rdf, rdfs, owl, skos, dcterms, xsd` (`prov:` fails Gate 3); (2) `owlPredicates` blocks W3C object IRIs outside `rdf:type`/`xsd:`; (3) no local disjointness field outside `gist.disjointPairs`; (4) `categoryParents` rejects external IRIs; (5) `RdfVocab.xsd.terms` omits numeric datatypes, and `Lift.rules.ts:508` mints `${subject}/${field.name}` without SHA-256 or dual-writing.
- **Action:** Keep PROV-O out of `packages/ontology` for the pilot; export 8-term PROV-O JSON-LD/Turtle from read DTOs.

### F-04. `capture/02` specifies an illegal `"./*.query"` export and legacy handler file
- **Doc & claim:** `capture/02` (L38–60) — `"./*.query": "./src/*.query.ts"` and `src/Knowledge.handlers.ts`.
- **Found:** `Kinds.schema.ts:560, 627-637, 666-671` and `packages/catalog/domain/package.json:9-31`: `query` and `projection` have `exportedBy: []` (exporting `"./*.query"` fails repo laws); queries expose through `Domain.Api` and wire inside `Knowledge.model.ts` (`Catalog.model.ts:209-226`).
- **Action:** Drop `"./*.query"`, expose audience-scoped `.api.ts` surfaces, and wire handlers in `Knowledge.model.ts`.

### F-05. `capture/03–04` contradict `@alchemy.run/domain` `TwoPhase` commit and `commandId` replay semantics
- **Doc & claim:** `capture/03` (L43, 51, 59), `capture/04` (L63–75) — one atomic scoped journal with global `position`; `commandId` payload conflict check; live auth check on receipt replay.
- **Found:** `TwoPhase.d.ts:15-42, 176-180` and `TwoPhase.js:122-133, 181-186`: `@alchemy.run/domain` runs isolated per-key DOs via `TwoPhase.twoPhase` (no global sequencer), and `TwoPhase.decide` returns cached `Decided` receipts by `commandId` alone without checking `requestDigest` or current read auth.
- **Action:** Use native `Domain.Decision` + `ReceiptKey`, drop global `position`, and guard `TwoPhase` with an `IdempotencyGuard` checking `(scopeId, commandId, requestDigest)` and live policy.

### F-06. `capture/04`'s layered-override bitemporal query resurrects stale blockers and cannot retract start dates
- **Doc & claim:** `capture/04` (L49) — max `versionNo` covering `validAt` at `<= knownAt`; narrower corrections leave outside dates intact.
- **Found:** Counterexamples: (1) V1 `Blocked [Dec 1, ∞)` + V2 `Cleared [Dec 2, Dec 5)` resurrects V1 `Blocked` on Dec 6; (2) bad start date on Dec 1 cannot revert to `Unknown` (`Blocked | Cleared` only); (3) backward NTP step inverts `knownAt` vs `publicationRevision`.
- **Action:** Add `Unknown` disposition, store non-overlapping SQL:2011 slices (`preserveTail = false` default), and enforce monotonic `recordedAt := max(now, prevRecordedAt)`.

### F-07. Fatal FK retention inversion onto TTL-bounded `CommandReceipt` and lost withdrawal audit data
- **Doc & claim:** `capture/04` (L45, 63–64, 73), `capture/06` (L67, 88, 92), `capture/03` (L62) — `Decision`/`DomainEvent` FK onto prunable `CommandReceipt`; `WithdrawPublication` writes no `Decision` row.
- **Found:** Expiring `CommandReceipt` breaks permanent FKs and erases who executed `WithdrawPublication`, which also lacks `reasonCode`, `policyRevision`, and `withdrawnAt`; `Decision.commandId` lacks `UNIQUE`.
- **Action:** Remove inbound FKs to `CommandIdempotency`, add `UNIQUE (scopeId, commandId)` on `Decision`, and add immutable `PublicationWithdrawal`.

### F-08. `capture/04` leaks private sources through six concrete schema fields
- **Doc & claim:** `capture/04` (L24, 26, 35, 45, 63–64) — `unique (revisionRef, evidenceClass)` in scope, unsalted `representationDigest`/`contentDigest`, free-text `reasonCode`, `replacesProposalId`, sequential `DomainEvent.position`.
- **Found:** Six leaks: shared `revisionRef` leaks private paths; unsalted digests allow low-entropy guessing (`review.md:128`); free-text `reasonCode` leaks reviewer rationale; `replacesProposalId` leaks rejected proposals; raw `position` gaps leak hidden event counts.
- **Action:** Store `Released` only in Team/Org scopes, mint random `releasedRevisionRef`, use scope-keyed HMAC digests, close `reasonCode` as an enum, split `amendsProposalId` from `supersedesVersionNo`, and sign opaque cursors.

### F-09. `capture/04` and `capture/06` omit `actorKind`, delegation, `policyRevision`, `workstreamRef`, and same-item composite keys
- **Doc & claim:** `capture/04` (L24–27, 35, 45, 47), `capture/06` (L78–94).
- **Found:** Missing `actorKind`, `actingAgentId`, `policyRevision`, `workstreamRef`, `transformVersion`; `Proposal.status` violates 3NF; unguarded FK diamond on `PublicationVersion`; duplicate `EvidenceSpan` selectors permitted; no composite FK enforcing same `workItemId`.
- **Action:** Adopt the BCNF model and ERD in §4.3.

### F-10. `capture/05` taxonomy conflicts with `packages/ontology` naming, predicates, and `inv:` classes
- **Doc & claim:** `capture/05` (L19–23, 47–63, 111–115) — slash codes, `skos:broader`/`scopeNote`/`changeNote`/`exactMatch`, new `record/Actor`/`Scope`/`Decision`.
- **Found:** `Model.schema.ts:162-164, 363-373`, `Project.rules.ts:362, 420-434`, `Constructs.rules.ts:410`, `inventory.owl.ttl:60-145`: requires `*Scheme` keys (`${namespace}${Scheme}-${notation}`), rejects those 4 SKOS predicates, marks commands `noTerm` (Decision 21), separates events from records (Decision 46), and already defines `inv:Person`, `Member`, `Tenant`, `AgentRun`, `AuditEntry`, `SourceRecord`, `IdentityDecision`.
- **Action:** Use flat SKOS `*Scheme`s, reuse `inv:` identity/agent classes, mark commands `noTerm`, and map `SupportSet` to AIF `RA-node`s.

### F-11. `capture/07–08` contain a 1-bit differencing leak in "partial coverage" reporting
- **Doc & claim:** `capture/03` (L68), `capture/07` (P-06), `capture/08` (L88, 123) — report partial coverage when items cannot be shown.
- **Found:** Denning, Denning & Schwartz (1979): flipping `coverage` when an unauthorized or revoked-support item suppresses leaks 1 bit per query, revealing hidden transitions via `knownAt` differencing.
- **Action:** Tie `coverage` solely to connector/infrastructure health; set `count === visibleItems.length` unconditionally.

### F-12. Seed misstates *The Price of Meaning* (Theorem 7)
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §1.1 (L17–29) — claims Theorem 7 requires exact episodic record **and** external symbolic verifier.
- **Found:** `arXiv:2603.27116v1` (pp. 2–5, 13): Theorem 7 is a **disjunction** (*"symbolic verifier **or** exact episodic record"*), holds only for kernel-threshold memories (A1–A5), calibrated $\beta=0.20$ to HIDE, checked SPP on 143 pairs, and never entails PROV-O.
- **Action:** Cite accurately as motivation for relational exact lookup + verbatim spans.

### F-13. Seed mischaracterizes DISCERN's read loop as "zero-LLM" and conflates `UPDATE` with a write
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §1.2 (L37), §3.1 (L100) — *"zero-LLM deterministic tool loop"*.
- **Found:** `arXiv:2611.15729v1` (pp. 4–5, 8–9, 11): only tools are zero-LLM; navigation is an **LLM agent loop** (4.1 turns, 7.6 s latency, losing to HippoRAG2 on 3/4 backbones in Table 6), entity resolution uses $n=15$ synthetic queries, and `UPDATE` (Eq. 1) is a read-time output mode.
- **Action:** Use direct deterministic SQL queries for pilot reads.

### F-14. Seed mischaracterizes RD-Forget, Agent Zero, SodaMem, and Davidson's study
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §1.2 (L38–42), §4.4 (L227).
- **Found:** Primary PDFs: **RD-Forget** (`2609.10263v1`, pp. 2–4) runs query-time LLM re-curation over full history (`Curate_θ`), not a pre-built DuckDB index; **Agent Zero** (`2608.29606v1`, pp. 3, 6, 9) Def. 2 requires semantic claim support beyond $C \subseteq O$ and uses PostgreSQL+pgvector; **SodaMem** (`2608.08055v1`, pp. 1, 5) 92.8% is best-of-3 self-graded excluding 235,840-fact ingest cost (18.3k mean tokens, unablated weights); **Davidson** (`2607.26520v1`, pp. 2–4) dilution is **5/8 vs 3/8 (two questions)** via token overlap and fails valid-time splitting.
- **Action:** Treat as Stage-3 hypotheses, never pilot requirements.

### F-15. Seed misuses `prov:wasInvalidatedBy` and `prov:alternateOf`
- **Doc & claim:** `federated-agent-knowledge-architecture.md` §4.2 (L180, 186), §4.3.4 (L209).
- **Found:** W3C PROV-DM (`https://www.w3.org/TR/prov-dm/`): `wasInvalidatedBy` means entity destruction (erasure), not bitemporal supersession; `alternateOf` asserts true co-reference, not unverified fuzzy matches.
- **Action:** Use `wasInvalidatedBy` for erasure only, `wasRevisionOf` + slices for supersession, and `Proposal` for unverified matches.

### F-16. Graphiti's bi-temporal edge invalidation fails T-17
- **Doc & claim:** `federated-agent-knowledge-architecture-review.md` §4 (L102) — Graphiti as temporal challenger.
- **Found:** `arXiv:2501.13956v1` (§2.2.3, p. 3): mutating old edge `t_invalid := new.t_valid` in place destroys `(validAt = Dec 2, knownAt = Dec 2)` after Dec 3 clearance.
- **Action:** Disqualify Graphiti from any store-of-record role.

### F-17. Vault notes overstate `KM` (Rust OWL 2 DL reasoner) Lean proof coverage
- **Doc & claim:** `capture/agent-knowledge-vault.md` §4.4 (L852) — *"KM (arXiv:2612.07506, Rust OWL 2 DL reasoner with Lean proof certificates)"*.
- **Found:** `arXiv:2612.07506v1` (p. 1): admits a Lean proof suite without admitted proofs coexisted for months with wrong answers from Rust bugs.
- **Action:** Keep pinned `ROBOT v1.9.11` (`packages/ontology/robot.lock.json:1-9`) + HermiT.

### F-18. Packet assumes PR `#1509` is near-ready while `main` is still on `goals/modeling-ports`
- **Doc & claim:** `capture/01` (L74), `capture/02` (L76), `README.md` (L34).
- **Found:** `goals/modeling-ports/SPEC.md:5, 20-45`: `modeling-ports` (~121k LOC, 20 packages) is still `status: active`; neither `#1509` (~289k LOC) nor `@beep/text`/`@beep/epistemics` exists in `main`.
- **Action:** Mirror narrow local `EvidenceSpan`/`EvidenceAccess` ports in Goal 1; swap only after `#1509` merges.

---

## 4. Lane research

### 4.1 Time: Bitemporal and multitemporal semantics

| System / Standard | Valid Time | Transaction Time | Retroactive Correction | Preserves T-17 `(valid, known)`? | Withdrawal / Delete |
|---|---|---|---|---|---|
| **Snodgrass (1999) / TSQL2** | `[V_s, V_e)` | `[T_s, T_e)` append-only | Splits overlapping valid intervals into new `T_s = now` rows; closes old `T_e = now` | **Yes** (exact 2D partition) | Closes `T_e = now`; earlier `knownAt` still sees row |
| **ISO/IEC 9075 SQL:2011** (Kulkarni & Michels 2012) | `APPLICATION_TIME` + `WITHOUT OVERLAPS` | `SYSTEM_TIME` (`FOR SYSTEM_TIME AS OF`) | `UPDATE FOR PORTION OF APPLICATION_TIME` splits valid slices and versions `SYSTEM_TIME` | **Yes** | `DELETE` closes `SYSTEM_TIME`; historical `AS OF` still returns row |
| **XTDB v2** | `_valid_from`, `_valid_to` | `_system_from`, `_system_to` | Native SQL `UPDATE FOR PORTION OF VALID_TIME` atomic rectangle split | **Yes** | `DELETE` closes tx/valid; `ERASE` purges across history |
| **Datomic** | User-modeled | Native immutable tx log (`as-of`, `history`) | Application must code valid-time splitting | Only if custom-built | Retraction closes tx time; `excision` removes history |
| **Graphiti / Zep** (`arXiv:2501.13956`) | `t_valid`, `t_invalid` | `t'_created`, `t'_expired` | Mutates old edge `t_invalid := new.t_valid` **in place** (§2.2.3) | **No** (corrupts T-17) | Soft invalidation only |
| **`capture/04` (proposed)** | `[validFrom, validUntil)` | `recordedAt` + `publicationRevision` | Layered override: max `versionNo` covering `validAt` at `<= knownAt` | **Partial** (bounded resurrection + no `Unknown` retraction) | `WithdrawPublication` hides all ordinary reads across history |

#### Are two clocks enough?
**Yes—two authoritative query clocks plus one non-temporal live governance coordinate (`policyEpoch`, `withdrawalState`)**, with capture/submission times kept as provenance metadata:
1. **Valid time $t_v \in [v_{\text{from}}, v_{\text{until}})$:** Half-open domain validity eliminates boundary collisions.
2. **Knowledge time $t_k$:** Backed by monotonic authority `recordedAt := max(clock.now, prevRecordedAt)` (fixing NTP step-back inversions against `publicationRevision`).
3. **No third query clock:** `sourceCapturedAt`, `queuedAt`, and `submittedAt` explain lag in provenance exports but serve no pilot 3D range query.
4. **Live governance is not a clock:** Unlike classical SQL:2011 `FOR SYSTEM_TIME AS OF`, `WithdrawPublication` and grant revocations are **non-monotonic in live governance state**—they suppress ordinary historical reads at `knownAt < withdrawnAt` immediately while remaining referentially transparent in $(t_v, t_k)$ at any fixed governance epoch.

#### Exact formal query semantics for "what did we know then?"
Represent `Publication` $P$'s bitemporal state as immutable slices $\mathcal{R}(P)$:
$$r = \langle \text{sliceId}, \text{versionNo}, \text{disposition} \in \{\text{Blocked}, \text{Cleared}, \text{Unknown}\}, [v_{\text{from}}, v_{\text{until}}), [k_{\text{from}}, k_{\text{until}}), \text{proposalId}, \text{decisionId} \rangle$$
maintaining the **Non-Overlapping Bitemporal Partition Invariant**:
$$\forall r_1 \ne r_2 \in \mathcal{R}(P):\quad ([r_1.k_{\text{from}}, r_1.k_{\text{until}}) \cap [r_2.k_{\text{from}}, r_2.k_{\text{until}}) \ne \emptyset) \implies ([r_1.v_{\text{from}}, r_1.v_{\text{until}}) \cap [r_2.v_{\text{from}}, r_2.v_{\text{until}}) = \emptyset)$$

On `AcceptProposal` at monotonic $k_{\text{now}}$ asserting disposition $d$ on $[a, b)$:
- For every active slice $r$ ($r.k_{\text{until}} = \infty$) overlapping $[a, b)$: close $r.k_{\text{until}} := k_{\text{now}}$ (never mutating $v$); if $v_1 < a$, emit left-remainder slice on $[v_1, a) \times [k_{\text{now}}, \infty)$ carrying $r$'s attribution; if $b < v_2$, emit right-remainder slice only when reviewer explicitly sets `preserveTail = true`, else emit `Unknown` on $[b, v_2) \times [k_{\text{now}}, \infty)$ (eliminating silent resurrection).
- Insert $\langle d, [a, b), [k_{\text{now}}, \infty), \text{proposalId}, \text{decisionId} \rangle$.

**Ordinary read $\text{Read}_{\text{ord}}(P, t_v, t_k, a, \rho_{\text{now}})$:**
1. If $P.\text{status}_{\text{now}} = \text{Withdrawn}$, return $\bot_{\text{unavailable}}$.
2. Select unique slice $S = \{ r \in \mathcal{R}(P) \mid r.v_{\text{from}} \le t_v < r.v_{\text{until}} \land r.k_{\text{from}} \le t_k < r.k_{\text{until}} \}$ **before** ACL filtering ($|S| \le 1$). If $S = \emptyset$, return `Unknown`.
3. On $r^* \in S$: if $r^*.\text{disposition} = \text{Unknown}$, return `Unknown` (if scope-readable, else $\bot_{\text{unavailable}}$). Else compute $\text{UsableSets} = \{ U \in \mathcal{S}(r^*) \mid \forall e \in U, \text{canRead}(a, e, \rho_{\text{now}}) \}$. If $\neg\text{canReadPub}(a, r^*, \rho_{\text{now}}) \lor \text{UsableSets} = \emptyset$, return $\bot_{\text{unavailable}}$ (**never** fall back to older slices).

**Audit read $\text{Read}_{\text{audit}}(P, t_v, t_k, \text{auditor}, \rho_{\text{now}})$:** Requires `AuditHistory` capability; evaluates withdrawal at $t_k$ (exposing `withdrawnAt` metadata if withdrawn after $t_k$), while still honoring cryptographic erasure tombstones.

**T-17 trace:** Dec 1 12:00 inserts $r_1 = \langle \text{Blocked}, [\text{Dec 1 09:00}, \infty), [\text{Dec 1 12:00}, \infty) \rangle$. Dec 3 09:00 closes $r_1.k_{\text{until}} := \text{Dec 3 09:00}$ and inserts $r_2 = \langle \text{Blocked}, [\text{Dec 1 09:00}, \text{Dec 2 10:00}), [\text{Dec 3 09:00}, \infty), \text{V1} \rangle$ plus $r_3 = \langle \text{Cleared}, [\text{Dec 2 10:00}, \infty), [\text{Dec 3 09:00}, \infty), \text{V2} \rangle$. Thus `(Dec 2 12:00, Dec 2 18:00) → r_1 (Blocked)`, `(Dec 2 12:00, Dec 3 12:00) → r_3 (Cleared)`, `(Dec 1 15:00, Dec 3 12:00) → r_2 (Blocked)`, and post-Dec-4 withdrawal suppresses all ordinary reads while `Read_audit` preserves `(Dec 2, Dec 2) → Blocked (V1)` marked `withdrawnAt: Dec 4`.

---

### 4.2 Provenance and attestation standards

| Standard (Status) | Core Model | Strengths | Weaknesses Here | Pilot vs Destination |
|---|---|---|---|---|
| **W3C PROV-O / PROV-DM / CONSTRAINTS** (W3C Rec 2013) | `Entity`, `Activity`, `Agent` + 22 props + 13 `QualifiedInfluence` classes | Universal lineage vocabulary; clean entity/activity split (Constraint 55) | Tier 3 causes 5–8× triple bloat; no valid-time slices or DNF support; `wasInvalidatedBy` means destruction | **Pilot:** Export-only **8-term subset**. **Destination:** Selective Tier 3 only for named SPARQL CQs—never "full PROV-O" as domain DB. |
| **Nanopublications** (Trusty URIs) | 4 named graphs: `head`, `assertion`, `provenance`, `pubinfo` | Cleanest claim / evidence / governance split; hash-bound immutability | Quad-store stack overkill for single authority | **Pilot:** Use the 4-part JSON-LD layout (`assertion`, `evidence`, `governance`, `integrity`). **Destination:** Optional TriG export. |
| **W3C Verifiable Credentials 2.0** (W3C Rec, 15 May 2025) | Signed claims (`validFrom`, `validUntil`, Bitstring Status List, Data Integrity / SD-JWT) | Selective disclosure (SD-JWT/BBS+), portable cryptographic proof, privacy-preserving revocation | Heavy DID/PKI/status-list lifecycle unnecessary inside one team | **Pilot:** Delete. **Destination (Stage 4 B2B):** Cross-org clearance attestations. |
| **RO-Crate 1.2** (Spec, 4 June 2025) | JSON-LD `ro-crate-metadata.json` + Schema.org `@graph` | Self-contained archival bundle for files, spans, transcripts | Packaging only; no transactional CAS or bitemporal queries | **Pilot:** Defer. **Destination:** Offline audit bundle export. |
| **in-toto v1 + SLSA v1.1/1.2** | DSSE-wrapped `Statement { subject: [{ name, digest }], predicateType, predicate }` | Compact digest-bound software/CI/agent execution evidence | No human dispute review, valid intervals, or DNF support | **Pilot:** Align machine `SourceRevision` metadata fields. **Destination:** Signed DSSE attestations for automated checks. |

#### Why "full PROV-O" as a destination is unsound, and what the seed gets wrong
W3C PROV-O is a descriptive interchange ontology, not a transactional control plane. Reifying every event into 13 content-addressed `QualifiedInfluence` classes adds 5–8× triple volume with zero domain invariants beyond what Effect Schema + Z3 already prove. The seed's specific PROV-O + gist 14.1.0 + OWL 2 DL plan fails on five defects (detailed in F-01, F-02, F-03, F-15): (1) `ProvBundle` carrying `prov:used` violates `rdfs:domain(prov:used) = prov:Activity` and Constraint 55; (2) `gist:Event` is not disjoint from `gist:Content` in gist 14.1.0, breaking `FC-PROV-01`; (3) Gate 3, `Project.rules.ts`, `Rdf.vocab.ts`, and `Lift.rules.ts` reject `prov:` IRIs, local disjointness, external `categoryParents`, numeric XSD types, and SHA-256 dual-writing; (4) `prov:wasInvalidatedBy` means erasure, not supersession; (5) `prov:alternateOf` asserts true identity, not fuzzy candidate matching.

**Pilot provenance subset (8 terms, read-only JSON-LD/Turtle export):** Classes `prov:Entity`, `prov:Activity`, `prov:Person`, `prov:SoftwareAgent`; properties `prov:wasGeneratedBy`, `prov:used` (strictly from `ProposalReview` activity), `prov:wasDerivedFrom`, `prov:wasAttributedTo`, `prov:actedOnBehalfOf`, and `prov:wasRevisionOf`.

---

### 4.3 The entity model (`capture/06` and `capture/04`): Normalization, keys, cardinalities, and privacy leaks

| Entity (`capture/04` & `06`) | Normalization / Key / Cardinality Defect | Privacy Leak | Fix |
|---|---|---|---|
| **Scope** | Missing `scopeKind: Personal \| Team \| Organization` | None if opaque | Add `scopeKind`, `policyAuthorityRef`. |
| **Actor** | Missing `actorKind: Human \| SoftwareAgent \| Service` | Email/name in `principalRef` leaks PII | Add `actorKind`; opaque IdP/harness subject ID only. |
| **WorkItem** | Missing `workstreamRef?` for `ListOpenBlockers` | None | Resolve via `WorkItemDirectory` or optional scoped attribute. |
| **SourceRevision** | `unique (scopeId, revisionRef, evidenceClass)` mixes `Private` and `Released` in shared scope | **Leaks #1–2:** Reused `revisionRef` leaks private paths; unsalted `representationDigest` enables guessing | Admits `Released` only (`ReleasedSourceRevision`); random `releasedRevisionRef`; scope-keyed HMAC `integrityTag`; `transformVersion`, `capturedAt`. |
| **EvidenceSpan** | Missing `UNIQUE (scopeId, sourceRevisionId, selectorCanonical)` | None if quote resolved dynamically | Add uniqueness over `(scopeId, sourceRevisionId, selectorKind, startOffset, endOffset, unit, transformVersion)`. |
| **Proposal** | **3NF violation:** `status` determined by `Decision.outcome`; lacks `actingAgentId`, `preserveTail`, `Unknown`, and same-item composite FK for `replacesProposalId` | **Leaks #3–4:** `replacesProposalId` leaks rejected proposals; unsalted `contentDigest` leaks rejected wording | Derive status in aggregate; add `actingAgentId`, `preserveTail`, `disposition`; split submitter-only `amendsProposalId` from `supersedesVersionNo`; keyed HMAC digest. |
| **SupportSet / Member** | Relational tables cannot enforce `≥ 1` set / `≥ 1` member alone | None once `Released`-only | Enforce `S.NonEmptyArray` inside immutable `ProposalSubmitted` payload. |
| **Decision** | Missing `UNIQUE (scopeId, commandId)` and `policyRevision`; **FK onto TTL `CommandReceipt` breaks retention** | **Leak #5:** Free-text `reasonCode` leaks private rationale | Drop FK to cache; store scalar `commandId` + `UNIQUE`; add `policyRevision`; closed `RejectionReasonCode` enum; composite UK for `PublicationVersion`. |
| **Publication / Version** | Couples `versionNo` to `revision`; unguarded diamond FK over `Proposal`+`Decision`; missing `PublicationWithdrawal` and `PublicationSlice` | Raw `revision` gaps leak hidden events | Decouple `latestVersionNo`/`revision`; add `PublicationWithdrawal` (`0..1`); composite FK `(scopeId, decisionId, proposalId, workItemId, outcome='Accepted')`; add `PublicationSlice`. |
| **CommandReceipt / Journal** | Mixes TTL retry dedup with permanent audit; polymorphic events lack FK; duplicates `@alchemy.run/domain`; checkpoint omits `policyWatermark`, `schemaVersion` | **Leak #6:** Raw `DomainEvent.position` leaks hidden event counts | Replace with standalone `CommandIdempotency` (no inbound FKs), native `@alchemy.run/domain` `TwoPhase` + `ProjectionCheckpoint(schemaVersion, policyWatermark)`, and HMAC-signed opaque cursors. |

#### Corrected Entity Relationship Diagram (BCNF-normalized, scope-isolated, bitemporal)

```mermaid
erDiagram
    Scope ||--o{ Actor : "binds"
    Scope ||--o{ WorkItem : "tracks"
    Scope ||--o{ ReleasedSourceRevision : "admits_released_only"
    Scope ||--o{ CommandIdempotency : "deduplicates"
    Scope ||--o{ ProjectionCheckpoint : "watermarks"

    ReleasedSourceRevision ||--o{ EvidenceSpan : "anchors_uniquely"

    Actor ||--o{ Proposal : "submitted_by_principal"
    Actor o|--o{ Proposal : "delegated_acting_agent"
    WorkItem ||--o{ Proposal : "concerns"
    Proposal o|--o{ Proposal : "amends_same_item"
    Proposal ||--|{ SupportSet : "justified_by"
    SupportSet ||--|{ SupportMember : "requires_all"
    EvidenceSpan ||--o{ SupportMember : "cited_in"

    Actor ||--o{ Decision : "decided_by_human"
    Proposal ||--o| Decision : "adjudicated_by"

    WorkItem ||--o| Publication : "has_at_most_one"
    Publication ||--|{ PublicationVersion : "publishes"
    Decision ||--o| PublicationVersion : "admits_when_accepted"
    Publication ||--o| PublicationWithdrawal : "terminally_withdrawn_by"
    Actor ||--o{ PublicationWithdrawal : "withdrawn_by_human"

    Publication ||--|{ PublicationSlice : "partitions_bitemporal"
    PublicationVersion ||--|{ PublicationSlice : "attributed_to_version"

    Scope {
        ID scopeId PK
        Ref scopeRef UK
        ScopeKind scopeKind
        Ref policyAuthorityRef
    }
    Actor {
        ID scopeId PK
        ID actorId PK
        Ref principalRef UK
        ActorKind actorKind
    }
    WorkItem {
        ID scopeId PK
        ID workItemId PK
        Ref itemRef UK
    }
    ReleasedSourceRevision {
        ID scopeId PK
        ID sourceRevisionId PK
        Ref releasedRevisionRef UK
        KeyedDigest integrityTag
        Text transformVersion
        Instant capturedAt
    }
    EvidenceSpan {
        ID scopeId PK
        ID evidenceSpanId PK
        ID sourceRevisionId FK
        SelectorKind selectorKind
        Nat startOffset
        Pos endOffset
        CoordUnit unit
    }
    Proposal {
        ID scopeId PK
        ID proposalId PK
        ID workItemId FK
        ID submittedByActorId FK
        ID actingAgentId FK
        ID amendsProposalId FK
        Text statement
        Disposition disposition
        Instant validFrom
        Instant validUntil
        Boolean preserveTail
        Nat basePublicationRevision
        KeyedDigest contentDigest
        Instant submittedAt
    }
    SupportSet {
        ID scopeId PK
        ID supportSetId PK
        ID proposalId FK
    }
    SupportMember {
        ID scopeId PK
        ID supportSetId PK
        ID evidenceSpanId PK
    }
    Decision {
        ID scopeId PK
        ID decisionId PK
        ID proposalId UK
        ID workItemId FK
        ID decidedByActorId FK
        ID commandId UK
        DecisionOutcome outcome
        KeyedDigest reviewedContentDigest
        RejectionReasonCode reasonCode
        Pos policyRevision
        Instant decidedAt
    }
    Publication {
        ID scopeId PK
        ID publicationId PK
        ID workItemId UK
        Pos revision
        Pos latestVersionNo
        PublicationStatus status
        Instant lastRecordedAt
    }
    PublicationVersion {
        ID scopeId PK
        ID publicationId PK
        Pos versionNo PK
        Pos publicationRevision UK
        ID proposalId UK
        ID decisionId UK
        Instant recordedAt
    }
    PublicationWithdrawal {
        ID scopeId PK
        ID withdrawalId PK
        ID publicationId UK
        ID withdrawnByActorId FK
        ID commandId UK
        WithdrawalReasonCode reasonCode
        Pos policyRevision
        Instant withdrawnAt
    }
    PublicationSlice {
        ID scopeId PK
        ID sliceId PK
        ID publicationId FK
        Pos versionNo FK
        Disposition disposition
        Instant validFrom
        Instant validUntil
        Instant knownFrom
        Instant knownUntil
    }
    CommandIdempotency {
        ID scopeId PK
        ID commandId PK
        ID actorId FK
        CommandType commandType
        KeyedDigest requestDigest
        Ref resultRef
        Instant committedAt
        Instant expiresAt
    }
    ProjectionCheckpoint {
        ID scopeId PK
        Text projectionName PK
        Pos generation PK
        Pos schemaVersion
        Pos policyWatermark
        Text streamCursor
        Instant appliedAt
    }
```

*Composite key constraints:* Every non-`Scope` table leads its PK/FK with `scopeId`. `Proposal` carries UK `(scopeId, proposalId, workItemId)`; `Decision` carries UK `(scopeId, decisionId, proposalId, workItemId, outcome)`; `PublicationVersion` holds a composite FK onto `Decision` constrained to `outcome = 'Accepted'` and matching `Publication.workItemId`. Private revisions never enter Team/Org tables.

---

### 4.4 The taxonomy (`capture/05`): SKOS, claim/evidence vocabularies, and repository ontology alignment

| Dimension | `capture/05` | W3C SKOS (2009) & Live `packages/ontology` | Recommended Alignment |
|---|---|---|---|
| **Scheme/Concept IDs** | Slash codes (`operational-state/Blocked`) | `Model.schema.ts:162-164` requires `*Scheme`; `Project.rules.ts:362` mints `${namespace}${Scheme}-${notation}` | Use `OperationalStateScheme`, `EvidenceClassScheme`, `RejectionReasonScheme`, `WithdrawalReasonScheme`, `TextCoordinateUnitScheme`. |
| **SKOS predicates** | Proposes `skos:broader`, `scopeNote`, `changeNote`, `exactMatch` | `Project.rules.ts:420-434` & `Constructs.rules.ts:410` admit only flat `topConceptOf`, `inScheme`, `prefLabel`, `altLabel`, `definition`, `notation`, `historyNote`, `owl:deprecated`, `dcterms:isReplacedBy` | Stay within the admitted flat SKOS profile (satisfying SKOS S13/S14 disjoint/unique `prefLabel`); defer hierarchy until needed. |
| **OntoClean / UFO KindTags** | Unassigned; mixes records, events, commands | `Model.schema.ts:363-373` & `Rules.rules.ts:570-613` enforce 9 `KindTag`s; Decision 21 marks commands/events `noTerm`; Decision 46 separates events from records | `Proposal`/`Publication`/`SourceRevision` → `Information` (`gist:Content`); `Decision`/`Withdrawal` → `Event` (`gist:Determination`, like `inv:IdentityDecision`); states → SKOS concepts (phases); commands/receipts → `noTerm`. |
| **Existing `inv:` overlap** | Mints `record/Actor`, `record/Scope`, `record/Decision` | `inventory.owl.ttl:60-145` already defines `inv:Person`, `inv:Member`, `inv:Tenant`, `inv:AgentRun`, `inv:AuditEntry`, `inv:SourceRecord`, `inv:IdentityDecision` | Reuse `inv:Member`, `inv:AgentRun`, `inv:Person`, `inv:Tenant`; keep `KnowledgeScope` distinct (one tenant can own multiple team scopes). |

**Claim & evidence vocabularies:**
- **schema.org `Claim`/`ClaimReview` (`https://schema.org/ClaimReview`):** Public fact-checking export only; lacks bitemporal intervals, DNF support sets, and scope isolation.
- **Argument Interchange Format — AIF (Chesñevar et al. 2006; Rahwan et al. 2007):** Exact formal isomorphism for `@inventory/knowledge-domain`! Propositions and `EvidenceSpan`s are **I-nodes**; each `SupportSet` is an **RA-node** (conjunctive support, with multiple RA-nodes giving disjunctive alternatives); opposing evidence for future `strength/Contested` (`capture/05:87`) maps cleanly to **CA-nodes** (attack/conflict without deleting support).
- **FEVER / SciFact labels (Thorne et al. 2018; Wadden et al. 2020):** `{SUPPORTS, REFUTES, NOT ENOUGH INFO}` directly captures why missing evidence yields `Unknown` (`NOT ENOUGH INFO`), never `Cleared` (`REFUTES`).
- **W3C Web Annotation (`https://www.w3.org/TR/annotation-model/`):** `oa:TextPositionSelector` uses half-open **Unicode code-point** offsets (matching `capture/04:27`'s `"A😀B"` test); convert native units + `transformVersion` deterministically on export.

---

### 4.5 Access control: Support sets, differencing, aggregate disclosure, and revocation

For `PublicationVersion` $v$ in scope $\sigma$ with frozen support family $\mathcal{S}(v) = \{S_1, \dots, S_m\}$ ($S_i \ne \emptyset$), principal $a$, and live policy epoch $\rho_{\text{now}}$:
$$\text{PermittedSets}(a, v, \rho_{\text{now}}) = \left\{ S_i \in \mathcal{S}(v) \;\middle|\; \forall e \in S_i,\; \text{canOpenSpan}(a, e, \rho_{\text{now}}) \land \neg\text{isErased}(e, \rho_{\text{now}}) \right\}$$
$$\text{CanServe}(a, v, \rho_{\text{now}}) \iff (P.\text{status}_{\text{now}} = \text{Active}) \land \text{canReadScope}(a, \sigma, \rho_{\text{now}}) \land (\text{PermittedSets}(a, v, \rho_{\text{now}}) \ne \emptyset)$$

Three formal problems govern visibility:
1. **Wording-Entailment Trap:** Monotone DNF support checks protect *citation* visibility, not free-text prose. If `statement` synthesizes a fact only in `S_2`, serving `statement` via `S_1` after `S_2` is revoked leaks `S_2`. Close either structurally (template-rendered statements from `{workItemId, disposition, validFrom}`) or via reviewer policy (each `SupportSet` must independently entail every fact in `statement`).
2. **Differencing, Tracker Attacks, and Strict Non-Interference (Denning, Denning & Schwartz 1979):** Any count, denominator, `"incomplete coverage"` flag, or monotonic event-position gap influenced by unauthorized or revoked-support records leaks 1 bit per query (yielding exact secret state under `knownAt` or filter differencing). Enforce **Server-Side Observational Non-Interference**:
   $$D_1 \sim_{a, \rho} D_2 \implies \text{Read}(D_1, a, \rho) = \text{Read}(D_2, a, \rho)$$
   where $D_1 \sim_{a, \rho} D_2$ iff both databases agree on all records authorized to $(a, \rho)$ and on connector health. Concretely: `count === visibleItems.length`; `coverage` reflects connector/sync health only; `OpenEvidence` returns one opaque `EvidenceUnavailable` error for absent/unauthorized/revoked/withdrawn IDs; cursors are HMAC-signed opaque tokens. Future cross-team org counts require static cohorts with $k \ge 5$ threshold + complementary suppression (Willenborg & de Waal).
3. **Zanzibar "New Enemy" (Pang et al., USENIX ATC 2019) & Cached Copies (NIST SP 800-88r2, 26 Sep 2025):** To prevent stale policy $\rho_1 < \rho_2$ from serving post-revocation content $c_2$, bind write receipts (`ReceiptKey`) and projection reads to `(streamRevision, minPolicyEpoch)` and require `livePolicyEpoch >= minPolicyEpoch`. For immutable server logs/backups, per-scope/record envelope encryption (`@alchemy.run/domain` `Vault.shred` AES-256-GCM) achieves NIST SP 800-88r2 Cryptographic Erase (Purge) upon ISO/IEC 19790-aligned key zeroization; already-decrypted local SQLite/Markdown/LLM copies remain outside cryptographic clawback (`maxOfflineTtl` is cooperative policy only).

| Property | Provable? | Mechanism | Remains Policy-Only |
|---|---|---|---|
| Server-side Non-Interference on reads | **Yes** | Alloy + twin-store differential `fast-check` tests | External out-of-band knowledge (e.g., Slack timing) |
| Zero cross-scope / `Private` reachability | **Yes** | Branded schemas + composite FKs + Alloy closure | Human manually pasting private facts into a released doc |
| Monotone DNF support & zero stale fallback | **Yes** | Pure `SupportVisibility.rules.ts` + Alloy + PBT | Independent semantic entailment of free-text `statement` |
| Causal policy freshness (no New Enemy) | **Yes** | Quint concurrency proof + `(rev, policyEpoch)` fence | Upstream IdP/GitHub revocation webhook lag |
| Server-side Cryptographic Erase | **Yes** (IND-CPA) | `Vault.shred` + `Prove.rewrite` + key zeroization | Decrypted Obsidian exports, screenshots, local LLM logs |
| Human-only ratification | **Yes** (trusted auth) | Z3 `Prove.decision` (`CurrentAgent = None`) + middleware test | Human rubber-stamping an agent proposal unread |

---

### 4.6 Formal checking: Z3 (`@alchemy.run/domain`), TLA+/Quint, Alloy, and property tests

Installed `@alchemy.run/domain` (`Prove.d.ts`, `Verify.d.ts`, `Relation.d.ts`, `Prove/internal/Induction.js:41`, `Lock.js:12`, `packages/catalog/domain/test/Catalog.verify.test.ts:287-295`) proves single-aggregate invariants, 2-aggregate `Domain.Decision`s, and fixed-arity `Domain.Relation`s universally—**strictly within `MAX_PATHS = 4096`** (`256` for lock checks). Its own `Verify.report.assumptions` list seven blind spots: (1) input collections bounded to `min + 2`; (2) `Domain.Decision` atomicity assumed (`ATOMIC`, `Prove.d.ts:208`); (3) projections, streams, and queries unchecked; (4) middleware permits all callers; (5) external ports uninterpreted; (6) model-wide invariants only bounded-searched (`depth = 2–3`, 200 walks); (7) array branching blows past 4,096 paths to `Unknown`. Keep aggregate state flat/scalar so Z3 stays under ~500 paths, and cover the blind spots with **Quint** (typed TLA+ targeting TLC/Apalache), **Alloy 6**, and **`fast-check`**.

| ID | Invariant | Formal Statement | Tool | Why This Tool |
|---|---|---|---|---|
| **I1** | Proposal Terminal Immutability | $\forall s, c, s'.\; s.\text{status} \in \{\text{Accepted}, \text{Rejected}\} \land \text{step}(s,c) = s' \implies s' = s \land \text{events} = []$ | **Z3 (`Prove.invariants`)** | Single-aggregate finite enum induction (< 20 paths), locked in CI. |
| **I2** | Human-Only Ratification & Digest Binding | $\text{AcceptProposal}(p, \text{pub}, c) \text{ commits} \implies c.\text{actingAgent} = \bot \land c.\text{reviewedDigest} = p.\text{contentDigest} \land p.\text{status} = \text{Pending}$ | **Z3 (`Prove.decision`)** | Pure scalar/Option guard on `Domain.Decision`; universal proof + middleware auth test. |
| **I3** | Atomic Acceptance & Head CAS | $\text{AcceptProposal} \text{ commits} \implies p'.\text{status} = \text{Accepted} \land p.\text{scopeId} = \text{pub}.\text{scopeId} \land p.\text{workItemId} = \text{pub}.\text{workItemId} \land p.\text{basePubRev} = \text{pub}.\text{rev} \land \text{pub}'.\text{rev} = \text{pub}.\text{rev} + 1 \land \text{pub}.\text{status} \ne \text{Withdrawn}$ | **Z3 (`Prove.decision` + `Domain.Relation`)** | Fixed-arity 2-aggregate relation changed in one `Decision` (`Relation.d.ts:62-65`). |
| **I4** | Terminal Withdrawal Monotonicity | $\forall \text{pub}, c, \text{pub}'.\; \text{pub}.\text{status} = \text{Withdrawn} \implies \text{pub}'.\text{status} = \text{Withdrawn} \land \text{pub}'.\text{latestVersionNo} = \text{pub}.\text{latestVersionNo}$ | **Z3 (`Prove.invariants` + `Prove.decision`)** | Single-step inductive monotonicity across `Publication` and `AcceptProposal`. |
| **I5** | Single-Head Concurrency & 2PC Crash Atomicity | $\square(\text{at most one } \text{tx} \text{ commits on } (\sigma, w, \text{baseRev})) \land \square(\text{Settled}(\text{tx}) \implies (\text{PropAccepted} \iff \text{PubVersionWritten})) \land \lozenge \text{Settled}(\text{tx})$ | **Quint (TLC / Apalache)** | Z3 assumes `ATOMIC`; Quint explores `TwoPhase` hold/prepare/crash/alarm interleavings. |
| **I6** | Idempotency & Payload-Conflict Exclusivity | $\text{Committed}(\sigma, \text{cid}, r_1) \implies (r_2.\text{digest} = r_1.\text{digest} \Rightarrow \text{ReplayNoEvents}) \land (r_2.\text{digest} \ne r_1.\text{digest} \Rightarrow \text{CommandKeyConflict})$ | **Quint + Host PBT** | Covers concurrent duplicate deliveries and real storage enforcement omitted by `TwoPhase.js:128-133`. |
| **I7** | Bitemporal Disjointness & Replay Equivalence | $\text{DisjointRectangles}(\mathcal{R}(P)) \land \text{ColdRebuild}(\text{Log})(t_v, t_k) = \text{Incremental}(\text{DupPermute}(\text{Log}))(t_v, t_k) \land \text{res}.\text{recordedAt} \le t_k$ | **Property Tests (`fast-check`)** | Projections/queries unchecked by `Prove`; arbitrary history length exceeds `+2` bound. |
| **I8** | Zero Stale-Version Resurrection | $(P.\text{status}_{\text{now}} = \text{Withdrawn} \lor \neg\text{CanServe}(a, \text{Slice}(P, t_v, t_k), \rho)) \implies \text{Read}_{\text{ord}}(P, t_v, t_k, a, \rho) = \bot_{\text{unavailable}}$ | **Alloy 6 + PBT** | Exhaustively checks relational configurations of versions, support sets, and grants. |
| **I9** | Cross-Scope Isolation & Non-Interference | $\text{TeamProposal}.\hat{}(\text{support}+\text{span}+\text{source}) \cap \text{PrivateSource} = \emptyset \land (D_1 \sim_{a,\rho} D_2 \implies \text{Read}(D_1) = \text{Read}(D_2))$ | **Alloy 6 + Twin-Store PBT** | Alloy proves transitive closure (`^`); twin-store PBT catches count/cursor/error differencing. |
| **I10** | Zanzibar New-Enemy / Policy Fence | $\text{revoke}(a, x, \rho_2) \prec \text{write}(c_2) \implies \text{Read}(a, c \ge c_2) \text{ evaluates } \rho \ge \rho_2 \land \neg\text{Serves}(a, x)$ (across lag & restore) | **Quint + Host Contract Tests** | Distributed interleavings of revocations, projection lag, caches, and backup restores. |

---

### 4.7 Verification of the agent-memory theory and cited 2026 papers

Every cited arXiv identifier across the packet exists (zero fabricated IDs), verified against 12 opened primary PDFs via `alphaXiv` plus live web verification of secondary papers. However, the seed materially overstates four anchor papers:

| Work | Verified Primary Citation | Seed Claim vs Primary PDF | Design Verdict |
|---|---|---|---|
| **No-Escape Theorem** | Barman et al. (Sentra/MIT), *The Price of Meaning*, `arXiv:2603.27116v1` (28 Mar 2026) | Metrics match (`d_eff=17.9`, `b=0.440/0.478`, 24/24 DRM). **Overclaims:** Theorem 7 (p. 5) is a **disjunction** (*"symbolic verifier **or** exact episodic record"*), holds only for kernel-threshold memories (A1–A5), calibrated $\beta=0.20$ to HIDE (p. 13), checked SPP on 143 Wikipedia pairs (p. 3), and never entails PROV-O. | Keep exact relational lookup + verbatim spans; drop PROV-O/six-plane extrapolation. |
| **DISCERN** | Ahuja et al. (Amazon), *DISCERN*, `arXiv:2611.15729v1` (11 Nov 2026) | Metrics match (`ENT-310` 0.861, abstention F1 0.924). **Misstatements:** Read loop is an **LLM agentic loop** (4.1 turns, **7.6 s latency**, trailing HippoRAG2 on 3/4 backbones in Table 6), not zero-LLM; entity resolution is $n=15$ synthetic queries; `UPDATE` (Eq. 1) is a read-time output mode. | Keep non-collapsing writes + abstention; use deterministic SQL reads, not LLM navigation. |
| **Agent Zero** | Zhu & Wu (Zero Labs), *Agent Zero Memory*, `arXiv:2608.29606v1` (30 Aug 2026) | Metrics match (95.60% LongMemEval, 93.60% LoCoMo). **Omissions:** Def. 2 (p. 3) requires $C \subseteq O$ **and** semantic claim support (seed checks only $C \subseteq O$); uses PostgreSQL+pgvector (§4.4); unablated cross-paper baselines (§6). | Keep span pointers; don't equate syntactic $C \subseteq O$ with semantic groundedness. |
| **SodaMem** | Wan, Wu & Lyu (Peking Univ.), *SodaMem*, `arXiv:2608.08055v1` (8 Aug 2026) | Metrics match (92.8% = 464/500, $0.00161 mean). **Omissions:** Best-of-3 (median 90.6%), **self-graded** by `deepseek-v4-flash`, excludes LLM ingest (235,840 facts) & judge cost, mean 18.3k tokens, unablated 0.4/0.2/0.1/0.05 weights. | Defer multi-tunnel fusion; never hardcode unablated weights in the pilot. |
| **RD-Forget** | Y. Li & Y. Li (Beihang/ECNU), *What Should an Agent Forget?*, `arXiv:2609.10263v1` (9 Sep 2026) | Ablation numbers match. **Mismatch:** Runs **query-time LLM re-curation** over full history (`Curate_θ(H, q)`, Fig. 1 p. 2), uses task-type labels in $h(q)$, and self-judges—not a pre-indexed DuckDB view. | Keep storage-vs-visibility split; reject query-time LLM re-curation. |
| **Davidson Bitemporal** | Niksarli & Baheti (Davidson College), `arXiv:2607.26520v1` (29 Jul 2026) | 60-question token-overlap eval; 62.5% → 37.5% dilution is **5/8 vs 3/8 (two questions)**; `update_memory` fails to split valid time; `delete_memory` conflates retraction and cessation. | Do not build dual HNSW indexes on a 2-question delta. |
| **Olympia Summit** | Tzitzikas et al. (21 authors), `arXiv:2611.41223v1` (30 Nov 2026) | Accurate summary of P1–P11 & $M_t = \langle W, E, S, P \rangle$. Position paper (no implementation); provenance is minimal `<source, time>` (p. 4); warns consistency ≠ factual correctness. | Keep explicit assurance tiers (P8) & negative knowledge; not a PROV-O mandate. |
| **Secondary & Eval Papers** | `2612.07506` (KM), `2610.27524` (MemDev-Bench), `2609.23570` (VibeMemBench), `2611.28374` (PULSE), plus `2607.27773`, `2609.38353`, `2610.23598`, `2610.35966`, `2611.26427`, `2611.22245` | **All exist.** `KM` admits Lean proofs coexisted with wrong Rust answers (p. 1). `PULSE` confirms explicit deterministic project state beats gold citations alone; `MemDev-Bench` & `VibeMemBench` prove stale memory causes coding task regressions. | Adopt `MemDev-Bench`/`VibeMemBench`/`PULSE` rescue-vs-regression protocol; keep pinned ROBOT. |

---

## 5. The design you would build

### 5.1 Core architectural shifts from the documents

1. **Native `@alchemy.run/domain` control plane:** Replace `src/Journal/` with `Proposal` and `Publication` aggregates, `AcceptProposal` `Domain.Decision`, `BlockerSlices` `Domain.Projection`, and three audience-scoped `Domain.Api` surfaces (`AgentProposeApi`, `ReviewerApi`, `LeadReadApi`), fronted by an `IdempotencyGuard` enforcing `(scopeId, commandId, requestDigest)` conflict and live read authorization before `TwoPhase`.
2. **True bitemporal rectangle partitioning + `Unknown`:** Deterministic SQL:2011 slice-splitting on `PublicationVersionPublished`, monotonic `recordedAt`, and `Blocked | Cleared | Unknown` (`preserveTail = false` default) eliminate both resurrection and irretractable start dates.
3. **Strict scope isolation & non-interfering reads:** `ReleasedSourceRevision` only in Team/Org scopes, opaque `releasedRevisionRef`, scope-keyed HMAC digests, closed `ReasonCode` enums, `count === visibleItems.length`, infrastructure-only `coverage`, and HMAC-signed opaque watermarks carrying `(streamCursor, policyEpoch)`.
4. **Export-only 8-term PROV-O (4-part Nanopub layout):** Pure read-time JSON-LD/Turtle serializer over `PublicationVersion` (`assertion`, `evidence`, `governance`, `integrity`) with `prov:used` strictly on `ProposalReview` `prov:Activity`, requiring zero changes to `packages/ontology` Gate 3.

### 5.2 Command, 2PC acceptance, bitemporal projection, and non-interfering read flow

```mermaid
flowchart TD
    Agent["Coding Agent (CurrentActor + CurrentAgent)"] -->|"SubmitProposal (Released spans only)"| Guard["IdempotencyGuard (scopeId, commandId, requestDigest) + Policy Check"]
    Human["Benjamin / Human Reviewer (CurrentAgent = None)"] -->|"AcceptProposal / RejectProposal / WithdrawPublication"| Guard

    Guard -->|"Changed digest on existing commandId"| ErrConflict["CommandKeyConflict (0 writes)"]
    Guard -->|"Valid and Authorized"| Engine["@alchemy.run/domain TwoPhase Runtime"]

    Engine -->|"Single-aggregate CAS"| PropDO["Proposal Aggregate (Pending -> Accepted | Rejected)"]
    Engine -->|"2PC Domain.Decision (AcceptProposal)"| PropDO
    Engine -->|"2PC Domain.Decision (AcceptProposal)"| PubDO["Publication Aggregate (Active -> Active | Withdrawn)"]
    Engine -->|"Single-aggregate CAS (WithdrawPublication)"| PubDO

    PubDO -->|"PublicationVersionPublished / PublicationWithdrawn"| Proj["BlockerSlices Projection (Bitemporal Split + policyWatermark)"]
    Proj --> ReadStore["Bitemporal Slice Store (SQLite / D1 / DuckDB)"]

    Lead["Lead / Agent Read (LeadReadApi)"] --> ReadGate["Read Gateway (livePolicyEpoch >= Fence + Live Withdrawal)"]
    ReadGate -->|"1. Unique slice (t_valid, t_known)"| ReadStore
    ReadGate -->|"2. DNF SupportSets at policyNow"| EvPort["EvidenceAccess Port (Scope + Erasure + Span)"]
    ReadGate -->|"3. Non-interfering DTO / 8-term PROV-O"| Out["ListOpenBlockers / GetWorkItemHistory / OpenEvidence"]
```

### 5.3 Effect Schema v4 sketches *(sketches, unchecked)*

Follows `docs/standards/schema-first.md` and `effect-imports.md` (whole-module imports, `S.Opaque` + `Encoded`, `LiteralKit`, `S.annotateKey` before `Option` transforms). **Unchecked sketches.**

```ts
// SKETCH (unchecked) — Disposition, ReasonCodes, ProvenanceActor, ValidInterval
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { $I } from "../internal/identity.ts"

export const WorkItemDisposition = LiteralKit(["Blocked", "Cleared", "Unknown"]).pipe(
  $I.annotate("WorkItemDisposition", { description: "Work-item state; Unknown retracts without asserting Cleared" })
)
export const RejectionReasonCode = LiteralKit([
  "InsufficientSupport", "UnreleasedEvidence", "StalePublicationBase",
  "ContradictsEvidence", "WordingNotCleared", "ScopeViolation", "DuplicateProposal"
]).pipe($I.annotate("RejectionReasonCode", { description: "Share-safe closed rejection reason" }))
export const WithdrawalReasonCode = LiteralKit([
  "PolicyRevocation", "SourceRetracted", "PrivacyRemediation", "AuthoritySuperseded"
]).pipe($I.annotate("WithdrawalReasonCode", { description: "Share-safe closed withdrawal reason" }))
export const ActorKind = LiteralKit(["Human", "SoftwareAgent", "Service"]).pipe(
  $I.annotate("ActorKind", { description: "Principal kind" })
)

export class ProvenanceActor extends S.Opaque<ProvenanceActor, { readonly brand: unique symbol }>()(
  S.Struct({
    actorId: S.NonEmptyString.pipe(S.annotateKey({ description: "Opaque actor id" })),
    actorKind: ActorKind.pipe(S.annotateKey({ description: "Principal kind" })),
    actingAgentId: S.NonEmptyString.pipe(S.annotateKey({ description: "Delegated agent run id" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("ProvenanceActor", { description: "Principal and optional delegated agent" }))
) {}
export declare namespace ProvenanceActor {
  export interface Encoded { readonly actorId: string; readonly actorKind: "Human" | "SoftwareAgent" | "Service"; readonly actingAgentId?: string }
}

export class ValidInterval extends S.Opaque<ValidInterval, { readonly brand: unique symbol }>()(
  S.Struct({
    validFrom: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Inclusive UTC start" })),
    validUntil: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Exclusive UTC end" }), S.OptionFromOptionalKey)
  })
    .check(S.makeFilter((i) => O.match(i.validUntil, { onNone: () => true, onSome: (u) => DateTime.lessThan(i.validFrom, u) }), { expected: "validUntil > validFrom" }))
    .pipe($I.annotate("ValidInterval", { description: "Half-open [validFrom, validUntil) interval" }))
) {}
export declare namespace ValidInterval { export interface Encoded { readonly validFrom: string; readonly validUntil?: string } }
```

```ts
// SKETCH (unchecked) — src/Proposal/Proposal.state.ts (flat scalar state keeps Z3 Prove < MAX_PATHS = 4096)
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { $I } from "../internal/identity.ts"
import { RejectionReasonCode } from "./values/ReasonCode.value.ts"

const StatusKind = LiteralKit(["Unsubmitted", "Pending", "Accepted", "Rejected"])

export class Unsubmitted extends S.Opaque<Unsubmitted, { readonly brand: unique symbol }>()(
  S.Struct({ _tag: S.tag("Unsubmitted") }).pipe($I.annotate("Unsubmitted", { description: "Absent proposal" }))
) {}
export class Pending extends S.Opaque<Pending, { readonly brand: unique symbol }>()(
  S.Struct({
    _tag: S.tag("Pending"),
    scopeId: S.NonEmptyString.pipe(S.annotateKey({ description: "Scope id" })),
    workItemId: S.NonEmptyString.pipe(S.annotateKey({ description: "Work item id" })),
    submittedByActorId: S.NonEmptyString.pipe(S.annotateKey({ description: "Principal id" })),
    hasActingAgent: S.Boolean.pipe(S.annotateKey({ description: "Delegated agent submission flag" })),
    basePublicationRevision: S.Natural.pipe(S.annotateKey({ description: "Expected head revision" })),
    contentDigest: S.NonEmptyString.pipe(S.annotateKey({ description: "Scope-keyed canonical digest" })),
    hasNonEmptyReleasedSupport: S.Boolean.pipe(S.annotateKey({ description: "Admitted with >= 1 released support set" }))
  }).pipe($I.annotate("Pending", { description: "Awaiting human review" }))
) {}
export class Accepted extends S.Opaque<Accepted, { readonly brand: unique symbol }>()(
  S.Struct({
    _tag: S.tag("Accepted"),
    scopeId: S.NonEmptyString.pipe(S.annotateKey({ description: "Scope id" })),
    workItemId: S.NonEmptyString.pipe(S.annotateKey({ description: "Work item id" })),
    contentDigest: S.NonEmptyString.pipe(S.annotateKey({ description: "Accepted digest" })),
    decisionId: S.NonEmptyString.pipe(S.annotateKey({ description: "Decision id" })),
    publicationVersionNo: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "Published version" }))
  }).pipe($I.annotate("Accepted", { description: "Ratified and published" }))
) {}
export class Rejected extends S.Opaque<Rejected, { readonly brand: unique symbol }>()(
  S.Struct({
    _tag: S.tag("Rejected"),
    scopeId: S.NonEmptyString.pipe(S.annotateKey({ description: "Scope id" })),
    workItemId: S.NonEmptyString.pipe(S.annotateKey({ description: "Work item id" })),
    contentDigest: S.NonEmptyString.pipe(S.annotateKey({ description: "Rejected digest" })),
    decisionId: S.NonEmptyString.pipe(S.annotateKey({ description: "Decision id" })),
    reasonCode: RejectionReasonCode.pipe(S.annotateKey({ description: "Closed rejection reason" }))
  }).pipe($I.annotate("Rejected", { description: "Terminally rejected" }))
) {}

export const State = StatusKind.mapMembers(() => Tuple.make(Unsubmitted, Pending, Accepted, Rejected)).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("ProposalState", { description: "Proposal aggregate lifecycle state" })
)
```

---

## 6. Build and vendor before the core, and the test-first order

### 6.1 Build / Reuse / Vendor / Defer matrix (before Goal 1)

| Component | Disposition | Location / Source | Rationale |
|---|---|---|---|
| **Event sourcing, 2PC, Z3 `Prove`/`Verify`, `ReceiptKey`, `Vault`, `DomainAi.toMcp`** | **Reuse directly** | `node_modules/@alchemy.run/domain` (`2.0.0-beta.88-bd9d55b`), modeled on `packages/catalog/domain` | Proven on 154 locked rules (`Catalog.verify.test.ts:254`). Do not block on `alchemy-off-the-pin` or `alchemy#3873`. |
| **Actor, `asAgent` delegation, Role ceiling, IDs** | **Reuse directly** | `packages/kernel/src/{Actor.context.ts, Agent.context.ts, Role.schema.ts}` | Already separates `CurrentActor` and `CurrentAgent`. |
| **Redacted segments & 3-pass scrubbing** | **Reuse directly** | `packages/foundation/modeling/agent-record-model/`, `packages/foundation/primitive/redaction/` | Provides redacted `Segment`s, `Receipt`s, and `Tombstone`s today. |
| **DuckDB & read-only MCP patterns** | **Reuse directly** | `packages/drivers/duckdb/`, `packages/agent-briefings/host/` | Reuses `@duckdb/node-api` `2.0.1-r.1` and stdio MCP without standing servers. |
| **Quint + Alloy 6 + `fast-check`** | **Add dev-only specs** | `packages/knowledge/domain/specs/{two-phase-fencing.qnt, scope-support.als}` | Closes Z3's 7 blind spots (I5–I10) with zero runtime dependency bloat. |
| **`@beep/text` & `@beep/epistemics` (`#1509`)** | **Defer; mirror locally** | Blocked behind `goals/modeling-ports` (~121k LOC) | Define a 40-line local `EvidenceSpan` + `EvidenceAccess.port.ts`; swap once `#1509` merges. |
| **`packages/ontology` PROV-O + `@beep/shacl`** | **Defer past pilot** | `packages/ontology/`, `packages/foundation/modeling/vocabulary/` | Requires Gate 3 / `Model.schema.ts` / `Lift.rules.ts` edits unnecessary for an export-only 8-term PROV-O projection. |
| **Graphiti, W3C VC 2.0, RO-Crate 1.2, Dreaming, HNSW** | **Defer (Stage 3–4)** | External | Graphiti breaks T-17; VC 2.0 awaits cross-org federation; dreaming/HNSW await measured volume. |

### 6.2 Test-first (TDD) implementation sequence

Per `decisions/2026-12-09-the-primitives-are-built-in-the-first-goal.md`, write failing tests first and verify each catches a planted bug:
1. **Wave 0 — Package & Formal Specs:** Run `bun run beep create-package knowledge --family context --layer domain`; write `two-phase-fencing.qnt` (I5/I6/I10) and `scope-support.als` (I8/I9) and confirm both reject planted bugs.
2. **Wave 1 — Value Schemas:** Failing tests for `ValidInterval`, `EvidenceSpan` (`"A😀B"` UTF-16 ↔ Unicode code points), `ProvenanceActor`, `WorkItemDisposition`, closed `ReasonCode`s, and non-empty `SupportSet`; implement `values/*.value.ts`.
3. **Wave 2 — Support-Set & Bitemporal Engines:** Failing tests + `fast-check` for DNF `(1 ∧ 2) ∨ 3` visibility, zero stale fallback, T-17 4-coordinate matrix, bounded correction non-resurrection (`preserveTail = false`), `Unknown` retraction, monotonic `recordedAt`, and `ColdRebuild == Incremental(DupPermute)`; implement `SupportVisibility.rules.ts` and `BitemporalSlice.rules.ts`.
4. **Wave 3 — Aggregates & `AcceptProposal` Decision + Z3 `Prove`:** Failing `*.prove.test.ts` for I1–I4 (including agent ratification attempt, stale base revision, digest mismatch, post-withdrawal publish); implement aggregates, commands, events, and `AcceptProposal.decision.ts`.
5. **Wave 4 — Model Verification, Non-Interference & 8-Term PROV-O Export:** Failing `Knowledge.verify.test.ts` (locked `require.proved`), twin-store non-interference PBT (I9), `IdempotencyGuard` conflict tests (I6), and PROV-O JSON-LD/Turtle parse tests (zero blank nodes, `prov:used` strictly on `Activity`); implement `Knowledge.model.ts`, projections, queries, `IdempotencyGuard`, and `ProvExport.rules.ts`.
6. **Wave 5 — Host Contract Suite, CLI/MCP, App (Goals 2–3):** Run `JournalContract.test.ts` (restart, duplicate delivery, concurrent accept, revocation-before-restore) against real SQLite/DO storage before shipping CLI/MCP and `apps/knowledge`.

---

## 7. Claims

1. `@alchemy.run/domain` (`2.0.0-beta.88-bd9d55b`) commits multi-aggregate `Domain.Decision`s via `TwoPhase.twoPhase` across per-key instances, not a global scope journal (`TwoPhase.d.ts:176-180`, high).
2. `TwoPhase.decide` replays cached `Decided` receipts by `meta.commandId` without comparing `requestDigest` or re-checking read auth (`TwoPhase.js:122-133, 181-186`, high).
3. `@alchemy.run/domain`'s Z3 prover aborts with `Unknown` past `MAX_PATHS = 4096` (`256` for lock checks) (`Induction.js:41`; `Lock.js:12`, high).
4. `Verify.report` assumes `min + 2` collection bounds, permissive middleware, uninterpreted ports, unchecked projections/streams/queries, and `ATOMIC` decisions (`Catalog.verify.test.ts:287-295`; `Prove.d.ts:208`, high).
5. `Domain.Relation` is proved by Z3 only when one `Decision` updates both sides atomically; model-wide `invariants` are only bounded-searched (`Relation.d.ts:38-42, 62-65`; `Catalog.model.ts:8-10`, high).
6. Live `Kinds.schema.ts` sets `exportedBy: []` for `query` and `projection`, forbidding `"./*.query"` exports (`Kinds.schema.ts:630, 633`; `packages/catalog/domain/package.json:9-31`, high).
7. In gist 14.1.0, `gist:Event` is disjoint only with `Aspect`, `Category`, `Magnitude`, `UnitOfMeasure`, and `TimeInterval`—never `Content`, `Person`, `Organization`, or `PhysicalIdentifiableItem` (`11-gist-projection-and-alignments.md:242-263`, high).
8. Live `inventory.owl.ttl` declares 4 disjoint pairs (not 24), and `Model.schema.ts` supports disjointness only under `gist.disjointPairs` (`Terms.vocab.ts:67-72`; `Model.schema.ts:1465-1470`, high).
9. Live Gate 3, `Project.rules.ts`, and `Rdf.vocab.ts` whitelist only `rdf, rdfs, owl, skos, dcterms, xsd` (`string, dateTime, boolean`), rejecting `prov:` IRIs and `skos:broader`/`scopeNote`/`changeNote`/`exactMatch` (`Constructs.rules.ts:410, 466-578`; `Project.rules.ts:44-51, 420-434`; `Rdf.vocab.ts:145-150`, high).
10. `@beep/vocabulary/Model` requires `ConceptScheme` keys ending in `Scheme`, projects `${namespace}${scheme}-${notation}`, and restricts `categoryParents` to local `Category` classes (`Model.schema.ts:162-164`; `Project.rules.ts:362`; `Rules.rules.ts:423-427`, high).
11. `Lift.rules.ts` mints `${subject}/${field.name}` path nodes only and cannot emit SHA-256 IRIs or dual-write qualified triples (`Lift.rules.ts:486-540`, high).
12. `packages/kernel` already separates `CurrentActor` from `CurrentAgent` (`maxRole`) and enforces both in `requireRole` (`Actor.context.ts:59-85`; `Agent.context.ts:37-85`, high).
13. Live `main` lacks `goals/knowledge-substrate-ports`, `@beep/epistemics`, and `@beep/text`, while `goals/modeling-ports` (~121k LOC) remains `status: active` (`goals/modeling-ports/SPEC.md:5, 20-45`, high).
14. `packages/ontology/robot.lock.json` pins `ROBOT v1.9.11` (`82,708,624` bytes, SHA-256 `53cd275c...7ab26`) on Java 17 (`robot.lock.json:1-9`, high).
15. In W3C PROV-O/PROV-CONSTRAINTS, `prov:Bundle ⊑ prov:Entity`, `rdfs:domain(prov:used) = prov:Activity`, and Constraint 55 declares `prov:Entity ⊥ prov:Activity` (`https://www.w3.org/TR/prov-o/`, `https://www.w3.org/TR/prov-constraints/#entity-activity-disjoint`, high).
16. In W3C PROV-DM, `prov:wasInvalidatedBy` means entity destruction/expiry and `prov:alternateOf` asserts true co-reference (`https://www.w3.org/TR/prov-dm/`, high).
17. W3C Verifiable Credentials Data Model v2.0 became a W3C Recommendation on 15 May 2025 (`https://www.w3.org/TR/vc-data-model-2.0/`, high).
18. RO-Crate 1.2 was released on 4 June 2025 as a JSON-LD + Schema.org archival packaging spec (`https://www.researchobject.org/ro-crate/specification/1.2/`, high).
19. NIST SP 800-88r2 (final 26 Sep 2025) defines Cryptographic Erase as Purge via ISO/IEC 19790-aligned key zeroization and defers media mechanics to IEEE 2883 (`https://csrc.nist.gov/pubs/sp/800/88/r2/final`, high).
20. ISO/IEC 9075 SQL:2011 defines bitemporal tables via `APPLICATION_TIME` (`WITHOUT OVERLAPS`) and `SYSTEM_TIME`, splitting valid slices on retroactive updates (`https://sigmodrecord.org/publications/sigmodRecord/1209/pdfs/07.industry.kulkarni.pdf`, high).
21. Datomic natively supports transaction time only, whereas XTDB v2 supports native SQL bitemporal valid-time and system-time partitioning (`https://docs.xtdb.com/`, high).
22. Graphiti (`arXiv:2501.13956`) mutates an existing edge's `t_invalid` in place on contradiction, corrupting historical `(valid_at, known_at)` queries (`https://arxiv.org/abs/2501.13956`, §2.2.3 p. 3, high).
23. W3C Web Annotation `oa:TextPositionSelector` counts half-open offsets in Unicode code points, not UTF-16 code units (`https://www.w3.org/TR/annotation-model/#text-position-selector`, high).
24. Nanopublications partition claims into four content-addressed named graphs (`head`, `assertion`, `provenance`, `pubinfo`) bound by Trusty URIs (`https://nanopub.net/`, high).
25. AIF separates propositions (`I-nodes`) from conjunctive support (`RA-nodes`) and conflict (`CA-nodes`), directly modeling DNF support sets and contested claims (`https://www.arg-tech.org/`, Chesñevar et al. 2006, high).
26. Zanzibar closes the "New Enemy" stale-ACL leak with causal consistency tokens (zookies) (`https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/`, Pang et al. 2019, high).
27. Exact counts or coverage flags over filterable sets with hidden records leak secrets via differencing and tracker attacks (`Denning, Denning & Schwartz, ACM TODS 1979`, high).
28. *The Price of Meaning* (`arXiv:2603.27116v1`) proves Theorem 7 only for kernel-threshold memories (A1–A5) as a disjunction (*"symbolic verifier **or** exact episodic record"*), with $\beta=0.20$ fitted to HIDE and SPP checked on 143 pairs (`https://arxiv.org/abs/2603.27116`, pp. 2–5, 13, high).
29. *DISCERN* (`arXiv:2611.15729v1`) drives deterministic tools with an LLM navigation loop (4.1 turns, 7.6 s latency, losing to HippoRAG2 on 3/4 backbones), tests entity resolution on $n=15$ queries, and defines `UPDATE` as a read-time output mode (`https://arxiv.org/abs/2611.15729`, pp. 4–5, 8–9, 11, high).
30. *Agent Zero Memory* (`arXiv:2608.29606v1`) requires both $C \subseteq O$ and semantic claim support in Def. 2, runs on PostgreSQL+pgvector, and lacks component ablations (`https://arxiv.org/abs/2608.29606`, pp. 3, 6, 9, high).
31. *SodaMem* (`arXiv:2608.08055v1`) reports 92.8% as best-of-3 (median 90.6%) self-graded by `deepseek-v4-flash`, excludes 235,840-fact LLM ingest and judge costs from $0.00161 (18.3k mean tokens), and leaves weights unablated (`https://arxiv.org/abs/2608.08055`, pp. 1, 5, 7, high).
32. *RD-Forget* (`arXiv:2609.10263v1`) re-curates full history with an LLM at query time (`Curate_θ`), injects task-type labels into $h(q)$, and self-judges (`https://arxiv.org/abs/2609.10263`, pp. 2–4, high).
33. Davidson's bitemporal study (`arXiv:2607.26520v1`) grades 60 questions via ≥50% token overlap, bases 62.5% → 37.5% dilution on 5/8 vs 3/8 (two questions), and closes both clocks on delete (`https://arxiv.org/abs/2607.26520`, pp. 2–4, high).
34. *Olympia Summit 2026* (`arXiv:2611.41223v1`) is an unimplemented position paper modeling provenance as `<source, time>` and warning consistency does not establish factual truth (`https://arxiv.org/abs/2611.41223`, pp. 1, 4, high).
35. *Kobayashi-MaRust (KM)* (`arXiv:2612.07506v1`) reports that a Lean 4 development without admitted proofs coexisted for months with wrong answers from Rust bugs (`https://arxiv.org/abs/2612.07506`, p. 1, high).
36. *MemDev-Bench* (`arXiv:2610.27524v1`) and *PULSE* (`arXiv:2611.28374v1`) show respectively that stale memory causes coding regressions and explicit project state beats gold citations alone (`https://arxiv.org/abs/2610.27524`, p. 1; `https://arxiv.org/abs/2611.28374`, p. 1, high).
37. Quint targets TLA+ model checkers (TLC/Apalache) for concurrent safety/liveness, complementing Alloy's SAT-based relational checking (`https://quint-lang.org/`, `https://alloytools.org/`, high).

---

## 8. Needs Benjamin

### Q1. How should a retroactive correction handle erroneous start intervals and bounded correction windows?
1. **(Recommended) Bitemporal slice-splitting + explicit `Unknown` disposition (`Blocked | Cleared | Unknown`), with bounded corrections defaulting to `preserveTail = false`.** *Reason:* Prevents silent blocker resurrection after bounded corrections and allows retracting a mistakenly early start date to `Unknown` without false `Cleared` or terminal withdrawal.
2. **Layered override with `Blocked | Cleared` only, forbidding non-null `validUntil` in the pilot.** *Reason:* Simpler projection, avoids bounded resurrection, but leaves no way to retract a bad start date except terminal withdrawal.
3. **Keep `capture/04` layered override verbatim (allowing bounded `validUntil`).** *Reason:* Zero spec change, but accepts silent blocker resurrection after `validUntil`.

### Q2. Should `@inventory/knowledge-domain` commit via native `@alchemy.run/domain` `TwoPhase` + `IdempotencyGuard`, or build `capture/03`'s single-journal `KnowledgeJournal`?
1. **(Recommended) Native `@alchemy.run/domain` (`Proposal`/`Publication` aggregates + `AcceptProposal` `Domain.Decision`) + thin `IdempotencyGuard` for `(scopeId, commandId, requestDigest)` conflicts.** *Reason:* Reuses proven Z3 `Prove`/`Verify`, `ReceiptKey`, Cloudflare DOs, and `DomainAi.toMcp` while closing `TwoPhase.js`'s missing digest-conflict check.
2. **Single-scope SQLite/D1 `KnowledgeJournal` (one ACID tx per scope, no `TwoPhase`).** *Reason:* Trivial scope-wide `position` and local ACID multi-stream writes, but forfeits `@alchemy.run/domain`'s `Prove.decision`, `Verify.model`, `ReceiptKey`, and `DomainAi.toMcp`.

### Q3. How should `ListOpenBlockers` treat unauthorized or revoked-support items in its `coverage` indicator?
1. **(Recommended) Strict non-interference: `coverage` reports infrastructure/connector health only; hidden/withdrawn/revoked items never change `count` or flip `coverage`.** *Reason:* Provably closes 1-bit differencing oracles and satisfies P-09.
2. **Flip `coverage` to `partial` when any item is permission-suppressed (without counts/IDs).** *Reason:* Alerts leads that hidden blockers exist, but provably leaks a 1-bit timing/differencing oracle.

### Q4. Should Goal 1 include standalone Quint and Alloy model specs alongside Z3 `Prove`/`Verify`?
1. **(Recommended) Yes — add `two-phase-fencing.qnt` (I5/I6/I10) and `scope-support.als` (I8/I9) in CI alongside Z3 and `fast-check`.** *Reason:* Directly verifies the concurrency, crash-recovery, and scope-isolation properties explicitly excluded by Z3's assumptions (`Catalog.verify.test.ts:287-295`).
2. **Z3 + `fast-check` only in Goal 1; add Quint/Alloy at multi-team federation (Stage 4).** *Reason:* Lighter Goal 1 CI toolchain, at the cost of testing rather than model-checking 2PC and New-Enemy races.

---

## What I could not do

- **No local execution or builds:** Per brief rules, no `bun run check`, Vitest, Z3 `Prove`, ROBOT/HermiT, Quint, or Alloy runs were executed; Effect Schema code in §5.3 is unchecked.
- **Uninspected remote PRs and sibling repos:** Draft PR `#1509` (`goals/knowledge-substrate-ports`), `alchemy-run/alchemy#3873` (`@alchemy.run/ontology`), and upstream `beep-effect` (`@beep/epistemics`, `@beep/text`) sit outside this checkout; findings rest on local `goals/modeling-ports/SPEC.md` and packet citations.
- **Direct raw download of `gistCore14.1.0.ttl`:** Verified gist 14.1.0 disjointness against the repository's primary audit (`explorations/erp-ontology/research/11-gist-projection-and-alignments.md:231-263`) and `packages/kernel/src/Terms.vocab.ts:48-83`, cross-checked via web search.
- **Secondary papers beyond the 12 opened PDFs:** Secondary arXiv papers `2607.27773`, `2609.38353`, `2610.23598`, `2610.35966`, `2611.26427`, and `2611.22245` were verified to exist via live web search, while full PDF page extraction via `alphaXiv` focused on the 7 anchor papers plus `2501.13956`, `2612.07506`, `2609.23570`, `2610.27524`, and `2611.28374`.

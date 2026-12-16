---
type: Research
title: "Lane 20, Gemini 4 Neon: two-way Markdown projection formal model"
description: "Formal analysis of Markdown files as both a projection of and an input to the immutable bitemporal event log: lenses, updatable views, bitemporality, multiplayer synced folders and web portal concurrency, block identity, and property-based tests."
---

# Two-way Markdown projection: formal model

This report tests the architecture raised in `capture/2026-12-09-files-as-the-editing-surface.md`: can people and
coding agents edit plain Markdown files with `bash` and any text editor while an identified-block reconciler turns
those edits into commands on the immutable bitemporal event log defined in [the spine](../design/00-spine.md),
[the domain design](../design/02-domain-design.md), and
[the entity model](../design/04-entity-model-and-data-dictionary.md)? It also models the follow-up in that capture:
one authoritative hosted log feeding both `N` near-real-time synced local folders for agents and a live web portal
with the same read and write abilities ("multiplayer for agents and humans"). It builds on the earlier formal lane
([report 04](04-lane-gemini-formal-models.md)) and incorporates the empirical measurements recorded in
`research/14-peer-lane-grok-capture-and-beep-ground-truth.md` (notably `beep-effect` S1, S2, S14, S14b, and S35).

Sources opened and checked directly carry full URLs. Classical papers read only through secondary citations or gated
behind paywalls or proof-of-work challenges are marked `(not verified)`.

## Verdict

**Sound under stated restrictions, and unsound as an unrestricted Notion-style or CRDT-backed free-text editor.**

The write-back pipeline is not a classical lens over the published event log. Because the log is append-only,
accepted truth requires Benjamin's passkey-signed ruling
([D16](../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)), and proposals may be rejected, strict
`PutGet` and strict `PutPut` fail by construction. Modeling the system honestly requires splitting it into two
coupled layers: (1) a well-behaved **quotient monadic delta lens** between a caller's own pending proposals and a
strictly typed Markdown draft surface, and (2) a **non-deterministic, human-gated view-update pipeline** between
pending proposals and the immutable published log. Extending the log to multiplayer across `N` synced local folders
and one direct web portal is likewise sound with optimistic concurrency (`baseHead` CAS) plus a push-invalidation
sync daemon and explicit withdrawal-purge semantics, with no CRDTs or OT required.

The design is formally sound if and only if the build enforces eight minimal restrictions:

1. **Proposal-only command ceiling (R1).** File reconciliation emits `SubmitProposal` only. `AcceptProposal`,
   `RejectProposal`, and `WithdrawPublication` never originate from file diffs because each requires a WebAuthn
   passkey assertion over the ruling digest ([D16](../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md),
   [D17](../decisions/2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md)).
2. **Updatable-view normal form (R2).** Only 1-to-1 blocks keyed by `WorkItemRef` (`goals/<slug>#<step>`) and
   partitioned solely by immutable keys are writable. Derived counts (`GetPulse`), filtered lists
   (`ListOpenBlockers`), rendered prose sentences
   ([D10](../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md)), joined multi-item blocks,
   historical version timelines, and withdrawn items are read-only projections.
3. **Quotient canonization (R3).** Equality on Markdown files is defined modulo a typed-AST formatting equivalence
   `~F`. Because `beep-effect` S1 measured `mdast` stringify preserving byte identity on only 13.1% of `goals/**`
   while raw-slice replay held 5,168 of 5,168, `reconcile` diffs parsed semantic values rather than raw strings,
   and `render` writes one deterministic canonical layout.
4. **Explicit valid time and correction kind (R4).** Filesystem timestamps never set `validFrom` or `recordedAt`.
   Every editable block exposes `validFrom` (UTC instant, `<= submitTime` per
   [D26](../decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md)) and, when
   `baseHead > 0`, explicit `correction` (`Changed` or `Refuted(rev)` per
   [D09](../decisions/2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md)).
5. **Nominal domain keys as sole alignment authority (R5).** Primary block alignment is an `O(n)` hash join on
   visible `WorkItemRef` plus pinned `baseHead`. Content hashes detect edits and guard CAS; tree edit distance or
   GumTree may surface diagnostic hints on stripped keys only, never auto-emit commands (`beep-effect` S2).
6. **Optimistic CAS per work item, no CRDT merge (R6).** `WorkItem` invariants are non-monotonic and
   non-I-confluent. Per-item `head` compare-and-set in Durable Objects
   ([D06](../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md)) plus distinct pending proposals
   is sufficient for both single-user and multiplayer surfaces; CRDTs, OT, and patch-merge graphs are over-built
   and corrupt contested invariants (`beep-effect` S14: Loro corrupted 48 of 70 contested nodes while CAS held 70
   of 70 with zero silent loss).
7. **Separated published view, dirty-edit protection, and withdrawal purge (R7).** Published truth (`render(log)`)
   stays separated from unreviewed drafts or dirty working files. A normal background re-render never overwrites
   an unreconciled dirty block; however, `PublicationWithdrawn` overrides published display immediately by
   quarantining any dirty local edit out of `published/` and replacing the item with its terminal `Withdrawn` stub.
   Because synced local folders introduce a local read cache, disconnected staleness must be surfaced explicitly
   (revisiting [D20](../decisions/2026-12-09-the-pilot-has-no-offline-queue.md)'s zero-cache premise).
8. **Zero agent prose in published blocks (R8).** Free text inside an editable file can map only to `Proposal.note`
   (Benjamin's queue only, [D10](../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md)).
   General narrative prose stays in `goals/<slug>/PLAN.md`, which raises challenges rather than mutating
   publications ([D08](../decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md)).

## The model

### Spaces and notation

Let `K = OrganizationId x WorkItemRef` be the aggregate key space
([D06](../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md),
[D07](../decisions/2026-12-09-a-work-item-is-a-goal-step.md)), and let `T_v` and `T_k` be sets of UTC instants
for valid time and recorded (known) time.

- **Hosted event log (`Log`).** `L : Map<K, List<(Envelope, WorkItemEvent)>>`, where each per-key Durable Object
  stream in `apps/model` is append-only with strictly increasing per-item `seq(k)` and publication `head(k)` over
  the five immutable events (`ProposalSubmitted`, `ProposalAccepted`, `PublicationVersionPublished`,
  `ProposalRejected`, `PublicationWithdrawn`). There is no organization-wide global sequence number on the
  aggregate streams ([architecture](../design/01-architecture.md), section 3). Folding `L` with `WorkItem.evolve`
  yields `state(L) : Map<K, WorkItemState>`.
- **Canonical block tree (`Blocks`).** `B` is a typed document tree whose editable nodes are keyed claim records
  `Block = { item, baseHead, state, reason, validFrom, correction, support, probes, note }` plus tagged read-only
  metadata regions (`recordedAt`, `ruledBy`, `signedWith`, `probes.answer`, `authorship`, rendered sentences,
  aggregate summaries).
- **Concrete Markdown files (`Files`).** `F : Map<Path, Bytes>`, linked to `Blocks` by a canonizer pair
  `(parse, print)` in the sense of Foster, Pilkiewicz, and Pierce (2008,
  [quotient-lenses.pdf](https://www.cis.upenn.edu/~bcpierce/papers/quotient-lenses.pdf), section 3):
  - `parse : Files -> Either<ParseError, Blocks>`
  - `print : Blocks -> Files`
  - Recanonize axiom: `parse(print(B)) = Right(B)` for all canonical `B`.
  - Formatting equivalence `~F`: `F1 ~F F2` iff `parse(F1) = parse(F2)` (both succeed with equal typed trees).
- **Live surfaces (`Portal` and `N` folder replicas).**
  - Direct web portal `P` (`apps/knowledge`, [D05](../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md))
    reads `WorkItem` DOs directly for single-item queries, reads D1 projections with `atLeast` fences for lists,
    submits proposals, and signs rulings with a passkey.
  - Each synced local folder replica `r in {1, ..., N}` holds rendered files `F_r`, a durable watermark vector
    `V_r : K -> Nat` (the highest applied `seq` per item, optionally indexed by an org-level feed cursor `c_r` in
    the hosted fan-out layer), and a manifest
    `mu_r : Map<WorkItemRef, { baseHead, baseSeq, baseBlockDigest, renderedAt, clock }>`.

### Forward and reverse maps

Following Diskin, Xiong, and Czarnecki (2011,
[article6.pdf](https://www.jot.fm/issues/issue_2011_01/article6.pdf), section 1) and Abou-Saleh et al. (2016,
[arXiv:1601.02484](https://arxiv.org/abs/1601.02484), section 2.3), the transformation separates a **pure forward
projection** (`render`) from a **three-stage reverse path** (`dif`, `translate`, and effectful server/human commit):

1. **Forward projection (`get`).** For an explicit clock pair `tau = (validAt, knownAt)` and read surface
   `S in {Published, Draft(actor)}`:
   - `project_S : (Log, tau) -> (Blocks, Manifest)` folds `state(L)` through `AsOf.rules.ts` (for `Published`) or
     `ListMyProposals` (for `Draft(actor)`).
   - `render_S(L, tau) = print(fst(project_S(L, tau)))`.
   - `render_S` is pure, total, and deterministic. Historical renders with `knownAt < now` carry `writable = false`
     in `mu`.
2. **Stage 1, delta discovery (`dif`).** Given edited files `F'`, rendered base `F_base`, and manifest `mu_r`:
   - `dif : (Files, Files, Manifest) -> Either<AlignRefusal, DeltaB>` parses `F'` and `F_base` into `B'` and
     `B_base`, aligns editable blocks strictly by nominal `WorkItemRef`, checks read-only fences for tampering, and
     classifies each key as `Unchanged`, `Edited`, `Inserted`, `Deleted`, `DuplicatedKey`, `MissingKey`, or
     `ReadOnlyTouched`.
3. **Stage 2, command translation (`translate`).**
   - `translate : (DeltaB, Manifest, Actor) -> Either<ViewRefusal, List<SubmitProposalInput>>` checks updatable-view
     and bitemporal rules (R2, R4) and constructs deterministic `SubmitProposal` payloads (never rulings) pinned to
     each block's `baseHead` and a caller-supplied or deterministic `proposalId`.
4. **Stage 3, server enrichment and asynchronous human adjudication (`admit` then `rule`).**
   - `Propose` calls `EvidenceReader` and `ProbeReader`, fills `digest`, `authorship`, and probe answers, and runs
     `WorkItem.decide(SubmitProposal)` on the target DO. This yields `Either<SubmitRejection, ProposalSubmitted>`.
   - Later and asynchronously, Benjamin uses portal `P` to sign `AcceptProposal`, `RejectProposal`, or
     `WithdrawPublication` with a passkey touch. Only `AcceptProposal` and `WithdrawPublication` advance `head` and
     change `render_Published(L)`, fanning out invalidations to all `N` folder replicas.

```mermaid
flowchart TD
    L["Authoritative Hosted Log (WorkItem DOs + D1 Projections)"]
    P["Web Portal (Direct DO/D1 Read + Propose + Passkey Rulings)"]
    SYNC["Push Stream + Catch-Up Sync (per-item seq watermark V_r)"]
    F["Synced Folder Replica r (published/ + drafts/ + mu_r)"]
    F2["Edited Files in Replica r (any editor or bash)"]
    DIF["Stage 1: parse + dif (nominal WorkItemRef join, modulo ~F)"]
    REF1["Named AlignRefusal or ViewRefusal (0 events)"]
    TR["Stage 2: translate (UV-1..UV-6 + explicit validFrom)"]
    PR["Stage 3a: Propose Route (Evidence + Probes + baseHead CAS)"]
    REJ["Typed SubmitRejection (HeadMoved / StartsTooEarly / NeedsProbe)"]
    PEND["WorkItem.pending (Draft view updates after sync)"]

    L <-->|"linearizable DO read / atLeast D1 + signed rulings (D16)"| P
    L -->|"render_S + atomic swap (purge on Withdraw)"| SYNC
    SYNC --> F
    F -->|"editor save"| F2
    F2 --> DIF
    DIF -->|"stripped/dup key or RO tamper"| REF1
    DIF -->|"DeltaB"| TR
    TR -->|"derived/ambiguous/missing validFrom"| REF1
    TR -->|"SubmitProposalInput (baseHead)"| PR
    PR -->|"invariant failed"| REJ
    PR -->|"ProposalSubmitted"| PEND
    PEND -->|"appears on Needs you queue"| P
    PEND --> L
```

## Laws that hold and laws that cannot

### Lens taxonomy applied to this system

In classical bidirectional transformations, an asymmetric state-based lens `(get : C -> A, put : A x C -> C)`
(Greenwald, Moore, Pierce, and Schmitt, [lenses.pdf](https://www.cis.upenn.edu/~bcpierce/papers/lenses.pdf),
Definition 3.1.2; journal version Foster et al. 2007, TOPLAS 29(3), `not verified`) is **well-behaved** if it
obeys `GetPut` (`put(get(c), c) = c`) and `PutGet` (`get(put(a, c)) = a`), and **very well-behaved** if it also
obeys `PutPut` (`put(a'', put(a', c)) = put(a'', c)`). Four refinements from the literature isolate which failure
modes are fixable by construction and which are structural properties of an audited event store:

1. **Quotient lenses** (Foster, Pilkiewicz, and Pierce 2008,
   [quotient-lenses.pdf](https://www.cis.upenn.edu/~bcpierce/papers/quotient-lenses.pdf), sections 2 and 3) relax
   equality to equivalence relations `~C` and `~A`, adding `GetEquiv` and `PutEquiv`. This resolves Markdown syntax
   noise (`~F`) without leaking whitespace into the event log. It also warns against overly weak laws: Hu et al.'s
   `PutGetPut` (`put(get(put(a, c)), put(a, c)) = put(a, c)`, cited in `quotient-lenses.pdf` section 1) admits a
   degenerate constant `put` that ignores every user edit.
2. **Asymmetric delta lenses** (Diskin, Xiong, and Czarnecki 2011,
   [article6.pdf](https://www.jot.fm/issues/issue_2011_01/article6.pdf), section 4, Definition 4) replace state
   pairs with categories of states and composable deltas, separating `dif_Y(B, B')` from `dput(b, A)`. Diskin et
   al. prove two points directly relevant here: first, state-based `PutPut` breaks even on ordinary databases when a
   delete followed by re-insert loses hidden attributes (their Melinda French/Gates example, section 3.1), because
   `dif_Y` cannot distinguish identity-preserving updates from delete-plus-insert; second, `GetPut` on deltas does
   not hold whenever source deltas touch unprojected state, and is replaced by `PutId` (`dput(id_B, A) = id_A`).
3. **Symmetric lenses** (Hofmann, Pierce, and Wagner 2011,
   [201009SL_full.pdf](http://dmwit.com/papers/201009SL_full.pdf), Definition 2.1: `putr`, `putl`, complement `C`,
   `PutRL`, `PutLR`) and **edit lenses** (Hofmann, Pierce, and Wagner 2012,
   [201107EL.pdf](http://dmwit.com/papers/201107EL.pdf), Definition 3.5: stateful monoid homomorphisms `V`, `W`
   preserving a ternary consistency relation `K`) fit peer replicas that each own unshared state or emit live edit
   monoids. Neither fits `federated-knowledge` as the primary model: published Markdown holds no independent
   authority (`beep-effect` 2026-11-09 ruling in `research/14-peer-lane-grok-capture-and-beep-ground-truth.md`), and
   plain text editors (`vim`, `sed`, `bash`) overwrite whole files rather than streaming monoid edit actions.
4. **Monadic lenses** (Abou-Saleh, Cheney, Gibbons, McKinna, and Stevens 2016,
   [arXiv:1601.02484](https://arxiv.org/abs/1601.02484), Definition 2.1 and Theorem 2.5) keep `mget : A -> B` pure
   while giving `mput : A -> B -> M A` monadic effects (failure via `Maybe`/`Either`, logging via `Writer`, user
   interaction, or non-determinism), obeying:
   - `(MGetPut)`: `mput a (mget a) = return a`
   - `(MPutGet)`: `do { a' <- mput a b; k a' (mget a') } = do { a' <- mput a b; k a' b }`
   Under an error monad (`Either Refusal`), refused edits short-circuit both sides of `(MPutGet)`, so `mget` need
   not be surjective (`arXiv:1601.02484`, section 2.3, `constMLens` and `absLens`).

### Why this is not a lens on published truth

Even monadic `(MPutGet)` fails when `mget` is `render_Published` and `mput` is the end-to-end file write path,
for three independent structural reasons:

- **Delayed, non-deterministic human gate.** `reconcile` succeeds and appends `ProposalSubmitted`, but
  `render_Published` does not change until Benjamin signs `AcceptProposal`. If Benjamin signs `RejectProposal`,
  the edit is resolved without ever appearing in `render_Published`, while the concrete log permanently retains
  `ProposalSubmitted` and `ProposalRejected`.
- **Append-only immutability breaks `PutPut`.** Applying edit `e1` (accepted as revision 1) then `e2` (accepted as
  revision 2) yields a log with two versions, `head = 2`, and two `recordedAt` instants. Applying `e2` directly from
  revision 0 yields one version and `head = 1`. Historical `AsOf` queries distinguish the two logs by design.
- **Server-computed and attested outputs.** `WorkItem` adds `recordedAt`, `head`, `authorship`, `probes.answer`, and
  `signedWith` during `Propose` and `Accept`. Rendered files therefore include information not supplied by `F'`.

### Law matrix: classical laws versus weakened laws

| Law | Classical form | Status on `Published` | Status on `Draft(actor)` | Exact failure witness or weakened replacement |
| --- | --- | --- | --- | --- |
| `GetPut` | `put(get(L), L) = L` | Fails on bytes; holds modulo `~F` as **W1** | Holds modulo `~F` as **W1** | Formatting noise breaks byte equality (`beep-effect` S1: 13.1% `mdast` match). Replaced by **W1 (Quotient PutId)**. |
| `PutGet` | `get(put(F', L)) = F'` | **Fails** | Holds as monadic **W3** | Rejected proposal or pending queue delay leaves `render_Published(L') != F'`. Replaced by **W2** and **W4**. |
| `PutPut` | `put(F2, put(F1, L)) = put(F2, L)` | **Fails** | **Fails** (log keeps `ruled`) | Two sequential accepts create `[v1, v2]` with `head=2`; direct `F2` creates `[v2]` with `head=1`. Replaced by **W5**. |
| `CreateGet` | `get(create(F')) = F'` | **Fails** (needs ruling) | Holds modulo `~F` + server fields | New `WorkItemRef` block creates `Unpublished` with 1 pending proposal; becomes `Published` only after signed `AcceptProposal`. |
| `PutGetPut` | `put(get(put(F', L)), put(F', L)) = put(F', L)` | Vacuously weak | Vacuously weak | Admits constant `put` (`quotient-lenses.pdf` section 1). Do not use as a correctness bar; enforce **W1-W6**. |

### The six weakened laws that hold (W1 to W6)

1. **W1 (Quotient `PutId` / No-op silence).** For all logs `L`, clocks `tau`, and edited files `F'`:
   `F' ~F render(L, tau)` implies `reconcile(F', F_base, mu) = Right([])`, emitting zero commands and zero events.
2. **W2 (Conditional accepted `PutGet`).** If `reconcile(F', F_base, mu) = Right(cmds)` succeeds, every
   `SubmitProposal` commits cleanly at `baseHead` with no intervening head move, and Benjamin signs `AcceptProposal`
   for each proposal yielding `L'`, then the editable fields of `parse(render_Published(L', now))` equal the
   editable fields of `parse(F')`.
3. **W3 (Immediate monadic `PutGet` on `Draft(actor)`).** Restricting `get` to the caller's own `ListMyProposals`
   staging view and `put` to `SubmitProposal` in `Either<Refusal | SubmitRejection, Log>` yields a genuine
   Abou-Saleh monadic quotient lens: `mget` is pure, `MGetPut` holds via W1, and `MPutGet` holds immediately upon
   either submission success (matching draft fields) or typed refusal/rejection (short-circuiting both sides).
4. **W4 (Rejection transparency on published truth).** If a proposal emitted from `F'` is rejected by
   `RejectProposal` yielding `L_2`, then `L_2 != L_0` (audit preserved in `ruled`), yet
   `render_Published(L_2, tau) = render_Published(L_0, tau)` for every `tau`, and `ListMyProposals` exposes the
   closed `ReturnReason`
   ([D25](../decisions/2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md)).
5. **W5 (Present-state `PutPut` equivalence, historical distinction).** Two sequential accepted edits `e1` then
   `e2` on item `k` (with `e2.validFrom > e1.validFrom` or `e2` refuting `v1`) produce a distinct log from a direct
   edit `e2`, but agree on the claimed fields of `answerAt(state, now, now)` while preserving distinct historical
   `answerAt(state, t_v, t_k)` answers.
6. **W6 (Deterministic refusal totality).** For every `F'`, `reconcile` terminates with either a typed command list
   or a structured `AlignRefusal`/`ViewRefusal` naming the offending block key and violated rule. No edit is
   silently dropped or heuristically guessed into a command.

**Direct answer.** On the published log, this architecture is **not a lens**; it is a **restricted database
view-update translator feeding a non-deterministic, human-gated, delayed monadic command pipeline**. Its staging
front-end (`Draft(actor)` <-> editable draft files) is a true **quotient monadic delta lens**, separated from
`Published` truth by Benjamin's passkey governance boundary.

## Updatable-view restrictions

### Classical view-update theory applied to Markdown projections

In database theory, Bancilhon and Spyratos (1981, ACM TODS 6(4), `not verified`; theorem summarized in
[lenses.pdf](https://www.cis.upenn.edu/~bcpierce/papers/lenses.pdf), section 6.1) proved that a view `v : S -> V`
admits a unique, side-effect-free update translator under a **constant complement** `c : S -> C` iff `(v, c)` is
injective and updates hold `c(s)` invariant. Dayal and Bernstein (1982, ACM TODS 7(3), `not verified`; summarized
in `lenses.pdf` section 6.1) characterized cleanly translatable views (exact performance, absence of extraneous
side effects, preservation of semantic consistency), Keller (1985/1986, `not verified`; `lenses.pdf` section 6.2)
enumerated the multiple competing translators for select-project-join views, Gottlob, Paolini, and Zicari (1988,
ACM TODS 13(4), `not verified`; `lenses.pdf` section 6.1) showed dynamic views correspond to well-behaved lenses
while constant-complement translators correspond to very-well-behaved lenses, and Cosmadakis and Papadimitriou
(1984, JACM 31(4), `not verified`; `lenses.pdf` section 6.2) established complexity bounds for projection view
updates and minimum complements.

Bohannon, Pierce, and Vaughan (2006, PODS, `not verified`) and its typed implementation in Horn, Fowler, and Cheney
(2020, [arXiv:2003.02191](https://arxiv.org/abs/2003.02191), sections 1 and 3) turned those results into concrete
typing rules for updatable views:

- Functional dependencies must be in **tree form** (acyclic, at most one incoming edge per column set;
  `arXiv:2003.02191`, section 3.1).
- A **selection view** (`WHERE P`) is updatable only if `P` ignores all outputs of functional dependencies
  (`P ignores outputs(F)`, section 3.3.1); otherwise editing a non-key field can move rows in or out of the view
  and break downstream predicates.
- A **projection view** (`drop`) is updatable only if the dropped column satisfies a lossless join decomposition
  (`LJD`, NP-hard or undecidable in general and checked syntactically via `LJD+`, section 3.3.2).
- **Joins** require explicit deletion policies (`delete_left`) plus key functional dependencies; **aggregations**,
  **duplicate elimination**, and **non-invertible derived expressions** are excluded.

### Which Markdown edits translate uniquely and which are ambiguous

In `federated-knowledge`, the **constant complement** of a published claim view consists of the entire event
history (`versions` prior to the current answer, `ruled` proposals, `pending` proposals from other sessions,
passkey `KeyId`s, `openedAt` measures, and server-verified probe/evidence digests). Every editable Markdown block
must leave that complement untouched except via an explicit `SubmitProposal` append.

| Markdown edit | Unique translation? | Why | Required reconciler action |
| --- | --- | --- | --- |
| Edit `state`, `reason`, `validFrom`, `correction`, `support`, `probes`, or `note` inside one keyed `WorkItemRef` block (`Unpublished` or `Published`) | **Yes** | 1-to-1 key map; all `SubmitProposal` inputs explicit; complement preserved | Emit one `SubmitProposal` pinned to `baseHead` |
| Insert a new block with a fresh valid `WorkItemRef`, `baseHead: 0`, `correction: None`, valid `support` and `validFrom` | **Yes** | Uniquely addresses a fresh `Unpublished` aggregate instance | Emit first `SubmitProposal` for that `WorkItemRef` |
| Edit a derived or aggregated line (e.g., `Blocked: 4` -> `Blocked: 3` in `GetPulse`, or `"3 sessions, 1 source"`) | **No (ambiguous)** | Non-invertible aggregation; infinitely many item-level edits produce count 3 | `Refusal: ReadOnlyDerivedBlock` |
| Edit a rendered prose sentence (`Sentence.rules.ts`, e.g., `"goals/forms#7 is blocked from..."`) | **No (ambiguous + violates D10)** | Lossy string projection omitting `support`, `probes`, and `correction`; risks injecting prose | `Refusal: ReadOnlyRenderedSentence` |
| Edit a block combining two claims (multi-item summary paragraph or joined `WorkItem` + `PlanRow` table) | **No (ambiguous)** | Classic join-update ambiguity; target aggregate and external git ownership indeterminate | `Refusal: MultiClaimBlockForbidden` |
| Delete a block showing a `Published` claim | **No (3-way ambiguous)** | Could mean `Cleared` (`Changed`), `Refuted`, or `WithdrawPublication` (which also needs a passkey) | `Refusal: AmbiguousBlockDeletion` |
| Delete a line showing a `Withdrawn` claim | **No (illegal)** | `Withdrawn` is terminal (`AWithdrawalIsFinal`); cannot erase immutable `PublicationWithdrawn` | `Refusal: TerminalWithdrawnImmutable` |
| Delete or edit a row in a state-filtered file (`open-blockers.md`, i.e., `WHERE state = Blocked`) | **No (violates `P ignores outputs(F)`)** | `state` is an FD output of `WorkItemRef`; row removal cannot distinguish `Cleared`, `Refuted`, `Withdrawn`, or `validAt` cutoff | `Refusal: FilteredViewReadOnly` |
| Edit a historical version row (`GetWorkItemVersions`) or an as-of snapshot (`knownAt < now`) | **No (illegal)** | Violates immutable transaction time (`RecordedTimeNeverGoesBack`, SQL:2011 `SYSTEM_TIME`) | `Refusal: ImmutableHistoryBlock` |
| Modify server-owned fields (`recordedAt`, `head`, `digest`, `authorship`, `probes.answer`, `ruledBy`, `signedWith`) | **No (security boundary)** | Forging probe answers, authorship labels, or passkey rulings violates `design/02-domain-design.md` section 4 | `Refusal: ServerOwnedFieldModified` |

### The updatable-view class for Markdown projections (UV-1 to UV-6)

To guarantee every accepted edit translates uniquely, the renderer must restrict writable Markdown files to the
following updatable-view normal form:

- **UV-1 (1-to-1 entity-block correspondence).** Every editable block binds to exactly one `WorkItemRef`. Never
  merge two work items or join a work item with external `PLAN.md` rows inside an editable block.
- **UV-2 (Key-only view partitioning).** Editable files may group or filter rows only by immutable key prefixes
  (`organizationId`, goal slug, `WorkItemRef`), never by mutable outputs (`state`, `reason`, `challenged`, `validAt`
  range). State-filtered views (`ListOpenBlockers`, `GetPulse`, `ListReviewQueue`, `GetWorkItemVersions`,
  `GetReviewMeasures`) are emitted strictly as read-only files.
- **UV-3 (Complete structured-field exposure).** Each editable block is a typed structured section (YAML frontmatter
  or a fenced `work-item` YAML block with a closed schema) exposing every sender-authored field of `SubmitProposal`:
  `item`, `baseHead`, `state`, `reason`, `validFrom`, `correction`, `support`, `probes`, and optional `note`.
- **UV-4 (Explicit read-only fences).** Any server-owned or derived metadata rendered alongside an editable block
  (`recordedAt`, `ruledBy`, `signedWith`, `probes.answer`, `authorship`, rendered sentence) sits inside a
  machine-checked read-only fence (or lives only in sibling read-only files). Modifying fenced lines raises a named
  refusal rather than silent ignore.
- **UV-5 (No implicit deletion semantics).** Removing a block never emits `Cleared`, `Refuted`, or
  `WithdrawPublication`. Every transition is an explicit field edit, and withdrawals occur only through the signed
  ruling path.
- **UV-6 (Clean split between published projections and editable drafts).** Published Markdown trees reflect
  `render_Published(L)` only; editable files either live in a dedicated draft directory (`drafts/<proposalId>.md`)
  or carry a per-block manifest hash that blocks automatic re-render overwrite while dirty.

### Bitemporality: transaction time, valid time, and correction kind

SQL:2011 (Kulkarni and Michels 2012,
[07.industry.kulkarni.pdf](https://sigmodrecord.org/publications/sigmodRecord/1209/pdfs/07.industry.kulkarni.pdf),
sections 2.1 to 2.3; building on Snodgrass 1999, `not verified`) draws a sharp operational boundary between the
two clocks:

- **System/transaction time (`SYSTEM_TIME` / `recordedAt`)** is `GENERATED ALWAYS` by the database at commit time;
  users cannot set, modify, or backdate it (`07.industry.kulkarni.pdf`, section 2.3, p. 39). In `WorkItem`,
  `recordedAt = max(lastRecordedAt, ctx.now)` is minted when `AcceptProposal` commits
  ([domain design](../design/02-domain-design.md), section 4).
- **Application/valid time (`APPLICATION_TIME` / `validFrom`)** is user-controlled because real-world facts can
  take effect arbitrarily before the system records them (`07.industry.kulkarni.pdf`, section 2.2, p. 35).

This creates an exact **information-theoretic boundary** for a text edit:

1. **What a text edit provides.** Only submission wall-clock time `t_submit` (when `reconcile` calls `Propose`),
   which establishes the upper bound `validFrom <= t_submit`
   ([D26](../decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md)), and later `recordedAt`
   when Benjamin signs `AcceptProposal`. Local filesystem `mtime` and git author timestamps are unauthenticated
   client metadata (corrupted by `git checkout`, `touch`, or clock skew) and must never set either clock.
2. **What a text edit cannot infer.**
   - *Retroactive `validFrom`.* In the packet's T-17 benchmark ([the spine](../design/00-spine.md)), a Dec 3 edit
     records that `goals/t-17#1` cleared on Dec 2 at 10:00. Nothing in the string diff `"Blocked" -> "Cleared"`
     contains `2026-12-02T10:00:00Z`. Defaulting `validFrom := now` silently corrupts `AsOf(2 Dec 12:00, 3 Dec
     10:00)` from `Not blocked` to `Blocked`.
   - *`Changed` versus `Refuted(rev)`.* Editing v1 (`Blocked` from Dec 1) into `Cleared` from Dec 2 is valid under
     both `Changed` (was blocked Dec 1 to Dec 2, cleared Dec 2) and `Refuted { refutes: 1 }` (v1 was wrong from the
     start; Dec 1 becomes `NotKnown`). Editing v1's `validFrom` from Dec 1 to Dec 3 while keeping `Blocked` is
     illegal as `Changed` (`StartsTooEarly`) and meaningful only as `Refuted { refutes: 1 }`. A text diff cannot
     infer intent between a world-state transition and an error retraction.
3. **How the file must expose bitemporal fields.** Every editable block must render `validFrom` explicitly as a UTC
   ISO-8601 instant (`S.DateTimeUtcFromString`) and, whenever `baseHead > 0`, render `correction` explicitly
   (`Changed` or `Refuted: <revision>`). If an editor modifies `state` or `reason` while leaving `validFrom`
   unchanged from `base.validFrom` under `Changed`, `reconcile` must fail closed with
   `Refusal: ValidFromUnchangedOnEdit` rather than silently reusing the stale timestamp (which fails
   `StartsTooEarly`) or fabricating `now`. An explicit opt-in token `validFrom: now` (expanded to UTC `now` before
   computing `proposalDigest`, and shown in a dry-run preview) gives fast ergonomic editing for real-time claims
   without silently corrupting retroactive corrections.

## Concurrency and consistency

### Why coordination-free merging fails domain invariants (CALM and I-confluence)

Two foundational distributed-systems theorems establish the exact boundary between what can merge without
coordination and what cannot:

- **CALM Theorem** (Hellerstein and Alvaro 2019, [arXiv:1901.01930](https://arxiv.org/abs/1901.01930), Theorem 1):
  a program has a consistent, coordination-free distributed implementation if and only if it is logically monotonic.
  Non-monotonic checks (testing absence, freshness, or exclusion) require coordination.
- **Invariant Confluence** (Bailis et al. 2014, [arXiv:1402.2237](https://arxiv.org/abs/1402.2237), Definition 6
  and Theorem 1): a globally `I`-valid system can execute a transaction set `T` with coordination-freedom,
  availability, and convergence if and only if every pair of divergent `I`-`T`-reachable states from a common
  ancestor merges into an `I`-valid state (`D_i |_| D_j` satisfies `I`).

Applying Bailis et al.'s Theorem 1 to `WorkItem`'s invariants ([domain design](../design/02-domain-design.md),
sections 4 and 6) proves that **intra-item writes are non-I-confluent**:

- `AcceptedAtTheReviewedHead` (`cmd.head == state.head`): two concurrent accepts from `head = 1` are each locally
  valid, but merging them produces conflicting claims at `head = 2`.
- `AWithdrawalIsFinal`: concurrent `AcceptProposal` and `WithdrawPublication` from `head = 1` are locally valid,
  but their merge publishes a version after terminal withdrawal.
- `EveryRulingIsSigned` and `DigestChanged`: merging two concurrent text edits produces a composite payload whose
  JCS+SHA-256 digest Benjamin never reviewed or passkey-signed, and whose probes were never verified.
- `StartsTooEarly` and `ProposalIdTaken`: inequality and uniqueness constraints fail I-confluence
  (`arXiv:1402.2237`, section 5).

This formal result explains the empirical failure recorded in
`research/14-peer-lane-grok-capture-and-beep-ground-truth.md` (S14): in `beep-effect`, the Loro CRDT mashed **48 of
70** contested nodes, while optimistic compare-and-set held **70 of 70** contested nodes with **0 of 100** silent
losses (and only 2 of 70 were genuine two-sided merges). Conversely, edits to **distinct `WorkItemRef` keys** are
trivially I-confluent and commute without cross-item coordination, matching D06's per-step Durable Object isolation.

### Paradigm comparison

| Concurrency model | Core mechanism and verified source | Fits `federated-knowledge`? | Why sufficient or over-built |
| --- | --- | --- | --- |
| **OCC (`baseHead` CAS) + keyed block diff** | Optimistic validation against base revision (Kung and Robinson 1981, `not verified`) + per-key `WorkItem` DO CAS ([D06](../decisions/2026-12-09-one-work-item-aggregate-instance-per-item.md)) | **Sufficient (recommended)** | Distinct `WorkItemRef` edits commute in `O(n)`; concurrent edits to one item submit as distinct `Pending` proposals or fail `HeadMoved` (`Behind`) with zero silent loss. |
| **Raw line `diff3` three-way merge** | LCS matching of `(O, A)` and `(O, B)` (Khanna, Kunal, and Pierce 2007, [diff3-short.pdf](https://www.cis.upenn.edu/~bcpierce/papers/diff3-short.pdf)) | **Unsafe as authority** | Proved non-idempotent (Fact 4.2.2), unstable even on conflict-free runs (Fact 4.4.2), fails near-success (Fact 4.3.2), and locality holds only for a single unique separator (Theorem 4.1.1; fails at `k = 2`). |
| **Operational Transformation (OT)** | Live keystroke transforms with TP1/TP2 (Ellis and Gibbs 1989; Sun et al. 1998; Imine et al. 2003, all `not verified`, cited in `arXiv:2305.00583` section 3) | **Incompatible and over-built** | Requires instrumented live editors emitting op streams (impossible for `bash`/`sed`/`vim`), needs central server transform, and classic OT algorithms suffer interleaving anomalies (`arXiv:2305.00583`, Table 1). |
| **Sequence CRDTs (RGA, Yjs, Fugue)** | Join-semilattice or commutative ops for Strong Eventual Consistency (Preguiça 2018, [arXiv:1806.10254](https://arxiv.org/abs/1806.10254); Baquero et al. 2017, [arXiv:1710.04469](https://arxiv.org/abs/1710.04469); Weidner and Kleppmann 2023/2025, [arXiv:2305.00583](https://arxiv.org/abs/2305.00583)) | **Over-built and unsafe on claims** | Guarantees syntactic convergence without coordination, cannot enforce global invariants (`arXiv:1806.10254`, section 2.3.2), needs tombstones until causal stability, and silently synthesizes unreviewed merged claims (S14: 48/70 mashed). |
| **Rich-text CRDT (Peritext)** | Inline formatting spans anchored to character IDs (Litt, Lim, Kleppmann, and van Hardenberg 2022, [cscw-publication.pdf](https://www.inkandswitch.com/peritext/cscw-publication.pdf)) | **Over-built and wrong data model** | Authors note Peritext covers inline formatting only, not block structures, split/join/move, or copy-paste (section 5, pp. 23-24), and CKEditor took ~42 person-years for rich-text RTC (section 2). Published claims hold zero rich prose (D10). |
| **Tree CRDT with Move** | `Move t p m c` with undo-do-redo log in total timestamp order (Kleppmann et al. 2021, [move-op.pdf](https://martin.kleppmann.com/papers/move-op.pdf)) | **Over-built and unsafe on claims** | Resolves concurrent moves by Lamport timestamp and silently ignores cycle-forming moves (section 3.5); log grows unboundedly until causal stability (section 3.7). `WorkItem` is a flat keyed map, not an offline peer-to-peer directory tree. |
| **Patch theory (Darcs, Pijul)** | Patch commutation (Roundy 2005; Jacobson 2009, `not verified`) or pushouts in free finite cocompletion (Mimram and Di Giusto 2013, [arXiv:1311.3903](https://arxiv.org/abs/1311.3903)) | **Over-built** | Solves decentralized line-patch cherry-picking without a central commit authority. Here, `WorkItem.pending` already holds competing proposals per key cleanly without line-level pushout conflict graphs or Darcs conflict-fight blowup. |

### Multiplayer architecture: hosted log, `N` synced folders, and direct web portal

Benjamin's addition to `capture/2026-12-09-files-as-the-editing-surface.md` specifies a multiplayer topology with
three roles:

1. **One authoritative hosted log `L`** in `apps/model`: per-step `WorkItem` Durable Objects (`seq(k)` and
   `head(k)` per key `k`, committed atomically with receipts and outbox) plus D1 projections (`VersionRows`,
   `ProposalRows`) and an optional org-level change feed assigning a monotonic delivery cursor `c` over outbox
   events. Note that because D06 intentionally omits a global cross-item transaction order on the DOs
   ([architecture](../design/01-architecture.md), section 3), the authoritative log position of any replica is a
   **per-item watermark vector** `V_r : K -> Nat` (bounded pointwise by `V_L(k) = max seq(k)`), even when a hosted
   fan-out feed packages incremental updates under a scalar feed cursor `c_r`.
2. **One direct web portal `P`** (`apps/knowledge`,
   [D05](../decisions/2026-12-09-the-app-is-a-new-app-apps-knowledge.md)): reads single-item `WorkItem` DOs
   directly, reads cross-item D1 projections with `atLeast(seq)` session tokens, submits proposals, and executes
   passkey-signed rulings (`AcceptProposal`, `RejectProposal`, `WithdrawPublication`).
3. **`N` local folder replicas `r_1, ..., r_N`** (each host, worktree, or agent container): each runs a local sync
   daemon subscribing to push invalidations (WebSocket or SSE) with watermark-based pull catch-up from `V_r`. The
   daemon writes updated Markdown files atomically (write temp file, `fsync`, POSIX `rename`) so agents running
   `cat` or `grep` never read torn bytes.

#### Consistency promises per surface

Using the classical session-guarantee definitions of Terry et al. (1994, PDIS, `not verified`: monotonic reads,
read-your-writes, writes-follow-reads, monotonic writes) alongside `atLeast` projection fences
([architecture](../design/01-architecture.md), section 6):

| Consistency property | Web portal `P` (direct DO + D1) | Synced local folder `r_i` (watermark `V_r`) | Conditions and hard limits |
| --- | --- | --- | --- |
| **Single-item freshness** | **Linearizable** on `GetWorkItem` and `GetWorkItemVersions` (reads DO directly) | **Bounded staleness `Delta_sync`** while connected (`Delta_outbox + Delta_push + Delta_render`) | During a disconnect or stopped daemon, bounded staleness fails; folder must expose `.sync-status` (`syncedAt`, `connected`, `V_r`). |
| **Cross-item list freshness** | **Bounded staleness `Delta_outbox`** on others' writes; `atLeast` on own writes | **Per-file monotonic**, not cross-file atomic by plain `rename` | Cross-file atomic snapshots require swapping a versioned directory symlink (`current -> snapshots/<c_r>`) atomically. |
| **Monotonic reads** | **Guaranteed** when session tracks `V_P <- max(V_P, V_seen)` | **Guaranteed** per item and per folder when daemon drops events with `seq <= V_r(k)` and updates via atomic `rename` | Never regresses `head(k)` across consecutive `cat`/`grep` reads on replica `r_i`. |
| **Read-your-writes (RYW)** | **Immediate** on `atLeast(receipt.seq)` for both proposals and signed rulings | **After sync only**, and split by plane: `Draft(actor)` shows own submitted proposal once `reconcile` pulls `atLeast(s)`; `Published` changes only after Benjamin accepts on `P` and `r_i` syncs | A folder save alone never gives RYW on `Published` (human passkey gate D16). |
| **Writes-follow-reads** | **Guaranteed** per item via `head` CAS and `digest` check | **Guaranteed** per item via `baseHead` in `mu_r` checked by `WorkItem.decide` (`HeadMoved`) | An edit prepared against stale `head = h` can never silently overwrite `head = h + 1`. |
| **Cross-surface visibility** | Portal ruling -> folder `r_i` within `Delta_sync`; folder proposal -> portal queue within `Delta_outbox` | Replica `r_i` proposal -> replica `r_j` `Published` only after portal accept + `Delta_sync` | Agents on `r_j` never see `r_i`'s unaccepted pending proposals ([architecture](../design/01-architecture.md), section 8). |

#### Replica obligations on `PublicationWithdrawn`

`PublicationWithdrawn` is terminal (`AWithdrawalIsFinal`) and immediately suppresses every `(validAt, knownAt)`
answer in `AsOf.rules.ts` step 1 ([the spine](../design/00-spine.md)). A local synced folder introduces a local
read cache that the original pilot avoided under [D20](../decisions/2026-12-09-the-pilot-has-no-offline-queue.md)
([architecture](../design/01-architecture.md), section 8: "An offline copy outlives a withdrawal"). When
`PublicationWithdrawn(item = k, revision = h + 1)` reaches replica `r`, the sync daemon must execute four mandatory
steps in order:

1. **Priority push delivery (zero debounce).** Withdrawal events bypass batching or debounce timers on the push
   channel so connected replicas converge within minimal `Delta_sync`.
2. **Immediate replacement of published content.** Atomically replace item `k` in `published/` with a minimal
   terminal stub (`item: k`, `status: Withdrawn`, `head: h + 1`, with zero prior `reason`, `validFrom`, `support`,
   or rendered sentence), or remove `k`'s file and record the tombstone in `mu_r`. If the daemon maintains
   versioned snapshot directories for atomic symlink swaps, delete every older snapshot directory holding `k`'s
   pre-withdrawal bytes immediately.
3. **Quarantine overriding local dirty edits (withdrawal beats dirty lock).** If replica `r` holds an unreconciled
   dirty edit on `k` when `PublicationWithdrawn` arrives, leaving the dirty file in `published/` would keep serving
   withdrawn claim text to agents. The daemon must move the dirty edit out of `published/` into a non-authoritative
   quarantine path (e.g., `.reconcile/quarantined/<item>-<ts>.md` tagged `reason: WorkItemWithdrawn`), immediately
   install the terminal `Withdrawn` stub in `published/`, and mark any local draft in `drafts/` for `k` as
   `itemWithdrawn: true` (matching `ProposalRows.projection.ts` in [domain design](../design/02-domain-design.md),
   section 8). Any later `reconcile` on `k` fails deterministically with `WorkItemWithdrawn`.
4. **Honest offline boundary (staleness TTL).** As proved in [report 04](04-lane-gemini-formal-models.md) section
   4.5 (citing NIST SP 800-88r2), no hosted server can force erasure on a disconnected laptop or inside an agent's
   already-populated context window. Therefore, replica `r` must record `syncedAt` and `maxFreshnessTtl` in
   `.sync-status`; once disconnected beyond TTL, tooling marks the local folder stale rather than fresh (and per
   D20, writes fail immediately while offline rather than queueing silently).

#### Does event-granularity multiplayer need anything beyond `baseHead` OCC?

**No for write correctness and conflict resolution; yes for three narrow operational helpers (none of which are
CRDTs or OT).**

In event-granularity multiplayer, humans on portal `P` and agents across `N` folders submit whole structured claim
proposals and passkey rulings, not concurrent character keystrokes inside shared prose:

- **Disjoint work items (`k1 != k2`):** Per-step Durable Objects execute in parallel with zero cross-item locks.
- **Same work item (`k1 == k2`), concurrent proposals at `baseHead = h`:** Multiple agents and Benjamin can submit
  concurrent proposals against `head = h` simultaneously without conflicting! Each gets its own `ProposalId` in
  `WorkItem.pending`, grouped on Benjamin's queue with source counts
  ([D11](../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md)).
- **Same work item, ruling races edit:** When Benjamin accepts a proposal on `P` (`head` moves `h -> h + 1`),
  matching pending proposals close automatically as `AlreadyPublished`
  ([D23](../decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md)), differing pending
  proposals become `Behind`, and any folder submitting against `h` receives `HeadMoved(expected: h, actual: h + 1)`,
  syncs `h + 1`, and decides whether to submit a correction against `h + 1`.

The three operational helpers needed around `baseHead` OCC are purely delivery and UX layers:

1. **Idempotent command keys (`commandId` + actor fingerprint):** Already built into `@alchemy.run/domain`
   ([architecture](../design/01-architecture.md), section 3) so daemon retries never duplicate proposals.
2. **Push invalidation + watermark catch-up (`V_r`):** Provides near-real-time read freshness; if WebSocket/SSE
   drops, polling from `V_r` recovers identically.
3. **Optional ephemeral presence hints:** If two agents frequently duplicate work on the same step, an ephemeral
   in-memory "currently drafting `goals/x#3`" indicator on `P` can reduce duplicate proposals without ever locking
   the log or storing presence events in `L`.

**Git versus event-sourced CQRS.** Answering Benjamin's git question in
`capture/2026-12-09-files-as-the-editing-surface.md`: running git fast-forward sync *as* the multiplayer knowledge
store fights CQRS, because concurrent edits from `N` agents and portal `P` create non-fast-forward branches, line
`diff3` merge conflicts (with Khanna-Kunal-Pierce anomalies), and unreviewed commits inside git history rather than
atomic per-item CAS and passkey rulings. Git and CQRS **play together** when they own distinct planes: git remains
the immutable source of code and `PLAN.md` evidence pointers (`GitRange`, `PlanRow`), while the synced knowledge
folder is a gitignored live projection cache driven by `apps/model` (with optional periodic clean export commits if
an offline archive is ever wanted).

### Checkable definition of eventual consistency

Define **Projected Eventual Consistency (PEC)** across the hosted log `L`, portal `P`, and `N` folder replicas by
four checkable predicates:

1. **Quiescent convergence (`Q -> F_r = render(L)`).** Once no new events enter `L`, no unreconciled dirty edits
   remain in connected replica `r`, and push/outbox delivery drains, every connected replica `r` reaches exact
   canonical byte equality: `F_r = render_Published(L, tau_curr)`.
2. **No lost edit (complete disposition).** Every saved edit `F'` with `F' !~F F_base` processed by `reconcile`
   yields a durable, inspectable outcome for every modified block: either (a) a committed `ProposalSubmitted` event
   in `L` matching `proposalDigest`, (b) a typed `SubmitRejection`, (c) a named `AlignRefusal`/`ViewRefusal`, or
   (d) a `.reconcile/quarantined/` artifact if superseded by `PublicationWithdrawn`. Normal re-renders must never
   overwrite a dirty block (`hash(parse(F')[k]) != mu_r[k].baseBlockDigest`).
3. **Monotonic reads and read-your-ruling (`atLeast` fence).** Portal `P` waits `atLeast(s)` after any ruling at
   sequence `s`, and each folder replica `r` enforces `V_r'(k) >= V_r(k)` with atomic `rename` swaps so files never
   regress to an older `head`.
4. **Cold-rebuild byte identity.** Deleting the entire rendered folder on replica `r` and running
   `render_Published(L, tau)` from scratch produces byte-for-byte identical output to incremental projection sync
   (matching `beep-effect` S1's 5,168/5,168 replays and Semantica C1's drop-and-rebuild check).

## Identity

### The three requirements and the uninstrumented-editor trilemma

A block identifier `id(b)` in a Markdown editing surface ideally satisfies three properties:

1. **Stability under edit:** mutating a block's payload preserves `id(b)` so `dif` emits an update rather than
   delete plus insert.
2. **Uniqueness under copy:** duplicating a block's text never silently aliases two blocks to one entity.
3. **Recoverability when stripped:** if a tool or human deletes the identifier, `dif` still recovers the unique base
   block.

In an **uninstrumented text editor** (which supplies only states `F_base` and `F'`, never keystroke traces), no
stateless identifier scheme can satisfy all three simultaneously without abstention:

- **Content-addressed IDs (`id = H(content)`):** satisfy (3) trivially (recomputable from bytes) but **violate (1)**
  (every 1-byte edit changes the hash, turning every edit into delete plus insert) and **violate (2)** (two copies
  share one hash).
- **Opaque nominal IDs (hidden UUID/ULID comments, Notion style):** satisfy (1) while intact, but **violate (2)**
  under copy-paste (copying text duplicates the hidden ID; if both copies are edited, no state-based diff can tell
  which copy is original) and **violate (3)** when stripped by formatters, editors, or users.
- **Visible natural domain keys (`WorkItemRef = goals/<slug>#<step>`):** strictly dominate hidden UUIDs here. The
  key is the semantic subject of the block, stays stable across all claim field edits, cannot be stripped silently
  by Markdown formatters, and makes copy-paste collisions deterministically detectable (`Refusal:
  DuplicateBlockKey`).

### Combining nominal keys and content digests

The two mechanisms belong in orthogonal roles rather than competing:

- **Nominal key (`WorkItemRef`, `ProposalId`)** carries **alignment identity** across edits (`O(n)` hash map join).
- **Content digest (`baseBlockDigest`, `proposalDigest` via JCS+SHA-256, `EvidenceRef.digest`)** carries **dirty
  detection, tamper checking, and passkey binding**. Per `beep-effect` S35, an external evidence hash mismatch is a
  re-verify challenge signal (84.5% of hash flags still held true), never automatic claim deletion.

### Alignment by tree edit distance (Zhang-Shasha, Demaine, RTED, GumTree)

If a system drops nominal keys (or tries to recover stripped keys automatically), it must align ordered labeled ASTs
by tree edit distance (TED) or heuristic AST differencing. Verified complexities from the opened literature show why
tree differencing cannot serve as the primary alignment authority:

| Algorithm | Operations | Time complexity (trees size `n`, `m <= n`) | Space | Empirical and semantic limits |
| --- | --- | --- | --- | --- |
| **Nominal key join (`WorkItemRef`)** | Exact key match + field diff | `O(n)` | `O(n)` | Zero mis-alignment; requires visible key per block (UV-1, R5). |
| **Zhang and Shasha (1989)** (`not verified`; analyzed in [arXiv:cs/0604037](https://arxiv.org/abs/cs/0604037) section 1 and [arXiv:1201.0230](https://arxiv.org/abs/1201.0230) section 8) | Insert, delete, relabel (no move) | `O(nm * min(h1, l1) * min(h2, l2))`; worst-case **`O(n^4)`** (`O(n^2 log^2 n)` balanced) | `O(nm)` | Degenerates on skewed trees: up to **2,290x** more subproblems than RTED at `n = 1,700` (`arXiv:1201.0230`, section 8). |
| **Demaine et al. (2006/2009)** ([arXiv:cs/0604037](https://arxiv.org/abs/cs/0604037), Theorem 1) | Insert, delete, relabel (no move) | Worst-case optimal **`O(nm^2 (1 + log(n/m))) = O(n^3)`** | `O(nm)` | Proved `Omega(n^3)` lower bound for all decomposition strategies; hits cubic cost even on balanced shapes where Zhang-Shasha is near-quadratic. |
| **RTED (Pawlik and Augsten 2011)** ([arXiv:1201.0230](https://arxiv.org/abs/1201.0230), sections 1, 8) (and **APTED** 2016, `not verified`) | Insert, delete, relabel (no move) | Optimal LRH strategy in `O(n^2)`; worst-case **`O(n^3)`**, matches best competitor on every shape | `O(n^2)` | Robust across shapes (`140 s` vs `694-908 s` for Zhang-L/R on `n ~ 1,000` mixed similarity join, Table 1); still `O(n^3)` worst case and ignores moves. |
| **Unordered TED / Ordered TED with move** | Adds subtree move or unordered siblings | **NP-hard** (Zhang, Statman, and Shasha 1992, `not verified`, cited in `arXiv:1201.0230` section 7; move AST diff cited in `arXiv:2011.10268` section III-C) | n/a | No exact polynomial algorithm exists unless `P = NP`. |
| **GumTree** (Falleri et al. 2014, `not verified`; analyzed by co-authors in [arXiv:2011.10268](https://arxiv.org/abs/2011.10268), sections III-IV) | Insert, delete, update, **move** (heuristic) | Top-down isomorphic subtrees + bottom-up Dice similarity (`BUM_SMT = 0.5`) + cubic TED recovery capped at `BUM_SZT = 1,000` | `O(n^2)` | Fast in practice on realistic files, but **heuristic**: Fan et al. measured **20% to 29% inaccurate mappings** on real file pairs, and hyperparameter tuning shortened edit scripts on **21.8% to 26%** (`arXiv:2011.10268`, pp. 2-3). |

**Realistic Markdown file sizes.** A single goal file of 20 to 50 steps has roughly 50 to 150 block nodes (trivial
even for RTED) but 400 to 1,500 full `mdast` token nodes; a multi-goal rollup file exceeds 2,000 to 10,000 `mdast`
nodes, where cubic TED takes seconds to minutes per diff and GumTree's 20% to 29% heuristic error rate risks
attributing an edit to the wrong `WorkItemRef`. Following `beep-effect` S2 (similarity may mint a candidate edge,
never transfer a claim), **TED/GumTree is restricted strictly to offline diagnostic hints inside `Refusal:
MissingKey`**.

## Properties to test

A test-first build (mirroring Goal 1's `fast-check` suite in [domain design](../design/02-domain-design.md), section
10; library docs at [fast-check.dev](https://fast-check.dev/) and
[github.com/dubzzz/fast-check](https://github.com/dubzzz/fast-check); QuickCheck origin Claessen and Hughes 2000,
`not verified`) should lock nine properties before shipping any reconciler or sync daemon code.

### Plain-language specification of the nine properties

1. **P1 (Canonizer recanonize).** Printing any well-typed canonical block tree and parsing it back yields the exact
   same block tree.
2. **P2 (Quotient `PutId` / no-op silence, W1).** Perturbing rendered Markdown with arbitrary formatting noise
   (line wrapping, CRLF/LF, blank lines, YAML key order, trailing spaces) produces zero commands and zero refusals.
3. **P3 (Conditional accepted `PutGet`, W2).** Any valid edit to an editable block, reconciled to `SubmitProposal`
   at a fresh head and accepted with a valid passkey ruling, re-renders to a tree whose editable fields match the
   edited file.
4. **P4 (Draft monadic `PutGet` and rejection transparency, W3 and W4).** Submitting a valid edit makes it appear
   immediately in `render_Draft(actor)`; signing `RejectProposal` then leaves `render_Published` byte-for-byte
   identical to before submission while recording the closed `ReturnReason`.
5. **P5 (Adversarial view-update refusal, W6).** Every forbidden edit (derived count edit, rendered prose edit,
   joined block, block deletion, withdrawn item edit, historical version edit, server-field tamper, duplicate key,
   stripped key, unchanged `validFrom` on `Changed`) returns a named `Refusal` and emits zero commands.
6. **P6 (Bitemporal integrity and T-17 invariance).** Reconciling a retroactive `Changed` or `Refuted` edit never
   alters `AsOf(t_v, t_k)` for any `t_k < recordedAt`, never accepts `validFrom > submitTime`, and never trusts
   client file `mtime` as `validFrom` or `recordedAt`.
7. **P7 (Cross-key commutativity and zero silent loss under contention).** Concurrent edits to distinct
   `WorkItemRef`s produce the same per-key states in any order; concurrent edits to the same `WorkItemRef` never
   silently merge or vanish (each edit yields either a `ProposalSubmitted` event or a named `HeadMoved`/refusal),
   and normal re-render never overwrites an unreconciled dirty block.
8. **P8 (Quiescent convergence and cold-rebuild byte identity, PEC).** After pending commands settle and the tree
   is clean, incremental projection updates across arbitrary duplicate or reordered outbox deliveries match a cold
   `render_Published(L)` byte-for-byte.
9. **P9 (Multiplayer replica monotonicity and withdrawal purge/quarantine).** Across `N` folder replicas receiving
   reordered or duplicate push events from portal rulings and agent proposals, (a) each replica's watermark
   `V_r(k)` and rendered `head(k)` never decrease; (b) once `PublicationWithdrawn(k)` is delivered to replica `r`,
   zero pre-withdrawal claim fields (`reason`, `validFrom`, `support`, sentence) remain in `r`'s `published/` tree
   or active snapshot directories; and (c) any dirty local edit on `k` is quarantined rather than silently dropped
   or left exposed in `published/`.

### `fast-check` pseudocode (TypeScript, unchecked)

```ts
// Pseudocode (unchecked): generators and properties for two-way Markdown projection and multiplayer sync
import * as fc from "fast-check"

// Generators (composed from packages/knowledge/contract schemas)
declare const arbLog: fc.Arbitrary<WorkItemLog>                 // 1..5 items, valid histories + withdrawals
declare const arbClock: fc.Arbitrary<ClockPair>                 // { validAt, knownAt } UTC instants
declare const arbFormattingNoise: fc.Arbitrary<(md: string) => string>
declare const arbValidBlockEdit: (base: EditableBlock, now: Instant) => fc.Arbitrary<EditableBlock>
declare const arbForbiddenEdit: (rendered: Files, mu: Manifest) => fc.Arbitrary<{
  readonly files: Files
  readonly expectedRefusal: RefusalTag
}>
declare const arbMultiplayerSchedule: fc.Arbitrary<MultiplayerTrace> // 1 portal + N=3 folders, dup/reordered push

// P1: Canonizer recanonize (Foster, Pilkiewicz, Pierce 2008)
fc.assert(
  fc.property(arbLog, arbClock, (log, tau) => {
    const [tree] = projectPublished(log, tau)
    const parsed = parseMarkdown(printMarkdown(tree))
    expect(parsed).toEqual(Right(tree))
  })
)

// P2: W1 Quotient PutId (formatting-only edits emit zero commands; catches S1 mdast drift)
fc.assert(
  fc.property(arbLog, arbClock, arbFormattingNoise, (log, tau, noise) => {
    const [baseTree, mu] = projectPublished(log, tau)
    const baseFiles = printMarkdown(baseTree)
    const noisyFiles = mapValues(baseFiles, noise)
    expect(reconcile(noisyFiles, baseFiles, mu, benjaminActor)).toEqual(Right([]))
  })
)

// P3: W2 Conditional Accepted-PutGet (accepted valid edits round-trip editable fields)
fc.assert(
  fc.property(arbLog, arbNow, (log, now) => {
    const [baseTree, mu] = projectPublished(log, { validAt: now, knownAt: now })
    const target = firstEditableUnwithdrawnBlock(baseTree)
    if (!target) return
    return fc.assert(
      fc.property(arbValidBlockEdit(target, now), (editedBlock) => {
        const editedFiles = printMarkdown(replaceBlock(baseTree, editedBlock))
        const cmds = unwrapRight(reconcile(editedFiles, printMarkdown(baseTree), mu, benjaminActor))
        const afterSubmit = applySubmits(log, cmds, now)
        const afterAccept = acceptAllWithPasskey(afterSubmit, cmds, benjaminPasskey, now)
        const [reRendered] = projectPublished(afterAccept, { validAt: now, knownAt: now })
        expect(editableFieldsOf(findBlock(reRendered, target.item))).toEqual(editableFieldsOf(editedBlock))
      })
    )
  })
)

// P4: W3 + W4 Draft Monadic PutGet and Rejection Transparency on Published View
fc.assert(
  fc.property(arbLog, arbNow, arbReturnReason, (log, now, reason) => {
    const [baseTree, mu] = projectPublished(log, { validAt: now, knownAt: now })
    const baseFiles = printMarkdown(baseTree)
    const target = firstEditableUnwithdrawnBlock(baseTree)
    if (!target) return
    const editedBlock = sampleOne(arbValidBlockEdit(target, now))
    const cmds = unwrapRight(reconcile(printMarkdown(replaceBlock(baseTree, editedBlock)), baseFiles, mu, agentActor))
    const afterSubmit = applySubmits(log, cmds, now)
    expect(draftViewContains(renderDraft(afterSubmit, agentActor), editedBlock)).toBe(true)
    const afterReject = rejectAllWithPasskey(afterSubmit, cmds, reason, benjaminPasskey, now)
    expect(renderPublished(afterReject, { validAt: now, knownAt: now })).toEqual(baseFiles)
    expect(afterReject).not.toEqual(log) // immutable audit trail retained
  })
)

// P5: W6 Adversarial View-Update Refusal (derived/prose/delete/withdrawn/tamper/dup-key/stale-validFrom)
fc.assert(
  fc.property(arbLog, arbNow, (log, now) => {
    const [baseTree, mu] = projectPublished(log, { validAt: now, knownAt: now })
    const baseFiles = printMarkdown(baseTree)
    return fc.assert(
      fc.property(arbForbiddenEdit(baseFiles, mu), ({ files, expectedRefusal }) => {
        const result = reconcile(files, baseFiles, mu, agentActor)
        expect(isLeft(result) && result.left._tag === expectedRefusal).toBe(true)
      })
    )
  })
)

// P6: Bitemporal As-Of Preservation (retroactive edits preserve past knownAt; mtime ignored)
fc.assert(
  fc.property(arbLog, arbNow, arbSkewedMtime, (log, now, skewedMtime) => {
    const before = snapshotAllAsOf(log, /* knownAt < now */)
    const after = applyRetroactiveValidFileEditWithMtime(log, now, skewedMtime)
    for (const [key, t_v, t_k, ans] of before) {
      expect(answerAt(state(after).get(key), t_v, t_k)).toEqual(ans)
    }
    expect(latestRecordedAt(after)).not.toBe(skewedMtime)
  })
)

// P7: Cross-Key Commutativity + Zero Silent Loss + Dirty-File Overwrite Guard
fc.assert(
  fc.property(arbLog, arbConcurrentEdits, arbNow, (log, { editA, editB }, now) => {
    if (editA.item !== editB.item) {
      const ab = applyEdit(applyEdit(log, editA, now), editB, now)
      const ba = applyEdit(applyEdit(log, editB, now), editA, now)
      expect(state(ab)).toEqual(state(ba))
    } else {
      const outcomes = applyConcurrentSameKey(log, editA, editB, now)
      expect(
        outcomes.every((o) => o.kind === "ProposalSubmitted" || o.kind === "HeadMoved" || o.kind === "Refusal")
      ).toBe(true)
      expect(tryBackgroundRerenderOverDirtyFile(editA.dirtyFiles, outcomes.log, outcomes.mu)._tag).toBe(
        "DirtyFileProtected"
      )
    }
  })
)

// P8: PEC Quiescent Convergence and Cold-Rebuild Byte Identity
fc.assert(
  fc.property(arbLog, arbDuplicateReorderedOutbox, arbClock, (log, deliveryOrder, tau) => {
    const incremental = projectIncrementally(deliveryOrder, tau)
    const cold = renderPublished(log, tau)
    expect(incremental).toEqual(cold)
  })
)

// P9: Multiplayer Replica Monotonicity + Immediate Withdrawal Purge and Dirty-Edit Quarantine
fc.assert(
  fc.property(arbMultiplayerSchedule, (trace) => {
    const run = simulatePortalAndFolderReplicas(trace)
    for (const replica of run.replicas) {
      expect(isMonotonicWatermark(replica.watermarkHistory)).toBe(true)
      for (const withdrawnItem of replica.deliveredWithdrawals) {
        expect(containsPriorClaimText(replica.publishedFiles, withdrawnItem)).toBe(false)
        expect(blockStatusInPublished(replica.publishedFiles, withdrawnItem)).toBe("Withdrawn")
        if (replica.hadDirtyEditBeforeWithdrawal(withdrawnItem)) {
          expect(replica.quarantinedEdits.has(withdrawnItem)).toBe(true)
        }
      }
    }
  })
)
```

## Findings

- **L20-1. The end-to-end file path is not a lens on published truth.** Because the event log is append-only and
  every publication requires Benjamin's passkey-signed ruling
  ([D16](../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)), strict `PutGet` fails whenever a
  proposal waits in `pending` or is rejected, and strict `PutPut` fails whenever two sequential edits build a
  two-version bitemporal history. The accurate formal model is a **quotient monadic delta lens** on the staging
  plane (`Draft(actor)` <-> editable draft files; Abou-Saleh et al. 2016,
  [arXiv:1601.02484](https://arxiv.org/abs/1601.02484), section 2.3) coupled to a human-gated view-update command
  boundary (laws **W1 to W6**).
- **L20-2. Formatting quotienting (`~F`) is mandatory because Markdown pretty-printers are non-idempotent on raw
  text.** Foster, Pilkiewicz, and Pierce (2008,
  [quotient-lenses.pdf](https://www.cis.upenn.edu/~bcpierce/papers/quotient-lenses.pdf), section 3) show that
  canonizers must sit explicitly at the concrete boundary to prevent whitespace noise from failing `GetPut`. This
  matches `beep-effect` S1 (`research/14-peer-lane-grok-capture-and-beep-ground-truth.md`), where `mdast` stringify
  preserved byte identity on only **13.1%** of `goals/**` while raw-slice projection held **5,168 of 5,168**
  replays.
- **L20-3. Only key-partitioned, 1-to-1 structured claim blocks are safely updatable views.** Applying Bancilhon
  and Spyratos's constant-complement principle ([lenses.pdf](https://www.cis.upenn.edu/~bcpierce/papers/lenses.pdf),
  section 6.1) and Horn, Fowler, and Cheney's relational lens typing rules
  ([arXiv:2003.02191](https://arxiv.org/abs/2003.02191), section 3.3.1: `P ignores outputs(F)`) proves that
  `GetPulse`, `ListOpenBlockers`, `GetWorkItemVersions`, `Sentence.rules.ts` prose lines, multi-claim joins, and
  `Withdrawn` blocks must be read-only. Deleting a `Published` block is three-way ambiguous (`Cleared` vs `Refuted`
  vs `WithdrawPublication`) and must return a named refusal.
- **L20-4. Text edits carry zero authoritative valid-time or correction-kind information.** Per SQL:2011 (Kulkarni
  and Michels 2012,
  [07.industry.kulkarni.pdf](https://sigmodrecord.org/publications/sigmodRecord/1209/pdfs/07.industry.kulkarni.pdf),
  sections 2.2-2.3), transaction time (`recordedAt`) is system-generated while valid time (`validFrom`) is
  user-asserted. Submission time provides only the upper bound `validFrom <= submitTime`
  ([D26](../decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md)); silently defaulting
  `validFrom := now` breaks retroactive T-17 corrections, and leaving `validFrom` unchanged on a state edit trips
  `StartsTooEarly` or misclassifies `Changed` vs `Refuted`.
- **L20-5. CALM and I-confluence formally disqualify CRDTs on the claim write path, explaining `beep-effect` S14.**
  By Hellerstein and Alvaro ([arXiv:1901.01930](https://arxiv.org/abs/1901.01930), Theorem 1) and Bailis et al.
  ([arXiv:1402.2237](https://arxiv.org/abs/1402.2237), Theorem 1), `WorkItem` invariants
  (`AcceptedAtTheReviewedHead`, `AWithdrawalIsFinal`, `EveryRulingIsSigned`, `StartsTooEarly`, `ProposalIdTaken`)
  are non-monotonic and non-I-confluent. Standard CRDTs cannot enforce global invariants (Preguiça 2018,
  [arXiv:1806.10254](https://arxiv.org/abs/1806.10254), section 2.3.2), and synthesizing a merged claim breaks
  passkey digest binding. This gives the formal reason why Loro mashed **48 of 70** contested nodes in `beep-effect`
  S14 while CAS held **70 of 70** with zero silent loss.
- **L20-6. Line-based `diff3`, OT, Peritext, tree-move CRDTs, and Darcs/Pijul patch graphs are each either unsafe
  or over-built.** `diff3` fails idempotence, stability, and multi-region locality (Khanna, Kunal, and Pierce 2007,
  [diff3-short.pdf](https://www.cis.upenn.edu/~bcpierce/papers/diff3-short.pdf), Facts 4.2.2, 4.3.2, 4.4.2); OT
  requires live instrumented editors and exhibits interleaving anomalies
  ([arXiv:2305.00583](https://arxiv.org/abs/2305.00583), Table 1); Peritext covers inline rich-text marks only, not
  blocks ([cscw-publication.pdf](https://www.inkandswitch.com/peritext/cscw-publication.pdf), section 5); Kleppmann
  et al.'s tree-move CRDT resolves conflicts silently by Lamport timestamp
  ([move-op.pdf](https://martin.kleppmann.com/papers/move-op.pdf), section 3.5); and Pijul's pushout conflict graphs
  ([arXiv:1311.3903](https://arxiv.org/abs/1311.3903)) duplicate what `WorkItem.pending` plus per-key `head` CAS
  already provides cleanly.
- **L20-7. Visible natural domain keys (`WorkItemRef`) sidestep the hidden-ID trilemma and `O(n^3)` AST diffing.**
  In uninstrumented text editors, content hashes break edit stability and hidden UUIDs break copy-paste uniqueness
  and strip-resilience. Using visible `WorkItemRef` as the nominal alignment key gives `O(n)` exact alignment and
  deterministic duplicate-key refusal, while JCS+SHA-256 content digests detect dirty edits. Ordered TED is
  `O(n^3)` worst-case optimal (Demaine et al. [arXiv:cs/0604037](https://arxiv.org/abs/cs/0604037); RTED
  [arXiv:1201.0230](https://arxiv.org/abs/1201.0230)), move-aware AST diff is NP-hard, and GumTree produces
  inaccurate mappings on **20% to 29%** of real file pairs ([arXiv:2011.10268](https://arxiv.org/abs/2011.10268),
  p. 2). Tree differencing must stay advisory only (`beep-effect` S2).
- **L20-8. Event-granularity multiplayer across `N` synced folders and a web portal needs nothing beyond `baseHead`
  OCC plus a watermark sync daemon.** The portal gets linearizable single-item reads (direct DO) and `atLeast` RYW;
  each folder replica gets monotonic per-item reads (atomic `rename` + `V_r(k)` guard), bounded staleness while
  connected, writes-follow-reads via `baseHead`, and RYW on `Draft(actor)` after sync. Concurrent proposals at the
  same `baseHead` land side-by-side in `WorkItem.pending` without conflict, and post-ruling races resolve cleanly
  via `AlreadyPublished` ([D23](../decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md))
  and `HeadMoved`.
- **L20-9. `PublicationWithdrawn` must override normal dirty-file locks via immediate purge plus quarantine, and
  synced local folders relax D20's zero-cache guarantee.** Connected folder replicas must immediately strip prior
  claim fields from `published/` (and old snapshot directories) and quarantine any dirty local edit on the
  withdrawn item. Disconnected replicas cannot be force-purged remotely
  ([report 04](04-lane-gemini-formal-models.md), section 4.5), so `.sync-status` must enforce an explicit freshness
  TTL.
- **L20-10. Git fast-forward sync fights event-sourced CQRS; git belongs on evidence, not as the live knowledge
  sync transport.** Using git commits to sync live multiplayer edits reintroduces non-fast-forward merge conflicts,
  `diff3` anomalies, and unreviewed history. Git and CQRS compose cleanly only when git owns source files and
  `PLAN.md` pointers while the synced local folder is a gitignored projection cache of `apps/model`.
- **L20-11. D10 and D16 survive intact; a Notion-style free-text body cannot enter `PublicationVersionPublished`.**
  Because publications hold structured fields and a closed reason code only
  ([D10](../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md)), the Markdown editing surface
  is a **typed structured-record syntax inside Markdown**, not an arbitrary free-prose wiki synced into accepted
  claims. Any free-text notes map exclusively to `Proposal.note` (Benjamin's queue only) or stay in `PLAN.md`
  ([D08](../decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md)).

## Open questions for Benjamin

1. **How should writable Markdown editing coexist with rendered published projections across synced folders and the
   web portal?**
   - **(Recommended) Split surface: gitignored read-only synced `published/<goal>.md` files (updated by push sync
     daemon with `V_r` watermarks) plus explicit writable `drafts/<proposalId>.md` files reconciled to
     `SubmitProposal`, paired with direct portal reads and passkey rulings.** *Reason:* Guarantees monotonic,
     zero-conflict convergence on `published/` without dirty-file races while proposals await review (W3, W4, PEC),
     and lets `bash`/`grep`/`cat` agents distinguish accepted truth from unreviewed drafts (D08, D15).
   - **In-place editing of synced `published/` claim files with a dirty-block re-render lock (overridden only by
     `PublicationWithdrawn` quarantine).** *Reason:* Lets editors modify the exact file they read, but freezes
     incoming portal updates on dirty blocks while proposals sit in the review queue.
   - **Read-only synced local folder for `bash`/`grep`/`cat` reads; keep all writes on `beep knowledge propose`
     (D14) and the web portal.** *Reason:* Captures the zero-tool read benefit and multiplayer freshness with zero
     AST reconciler or view-update machinery until file-write demand is measured.

2. **How should a synced local folder handle `PublicationWithdrawn` and disconnected staleness given D20 ("nothing
   is cached")?**
   - **(Recommended) Allow a gitignored local read cache with mandatory priority withdrawal purge, dirty-edit
     quarantine, and an explicit `.sync-status` freshness TTL (writes still fail immediately offline per D20).**
     *Reason:* Delivers near-real-time `bash`/`grep` reads while bounding stale-withdrawal risk and keeping D20's
     no-offline-write-queue invariant intact.
   - **Best-effort local folder cache with withdrawal purge on reconnect and no freshness TTL enforcement.**
     *Reason:* Simpler daemon with no stale-cache gating, at the risk of an agent acting on a withdrawn claim while
     the sync daemon is stopped or disconnected.
   - **Keep D20 strict (no persistent local folder cache); serve reads only via live CLI/MCP and the web portal.**
     *Reason:* Eliminates stale-withdrawal exposure entirely, at the cost of giving up local `grep`/`cat` over
     synced Markdown files.

3. **How should `reconcile` handle an edit to `state` or `reason` where the editor did not change `validFrom`?**
   - **(Recommended) Fail closed with `Refusal: ValidFromUnchangedOnEdit` unless the editor supplies a new UTC
     instant or writes the explicit token `validFrom: now` (expanded at submit time).** *Reason:* Prevents silent
     corruption of retroactive corrections like T-17 while offering an explicit, low-friction opt-in for real-time
     updates.
   - **Default `validFrom` to submission time (`ctx.now`) whenever `state` or `reason` changes and `validFrom`
     stays equal to `base.validFrom`.** *Reason:* Reduces typing for same-day edits, at the cost of silently
     recording wrong valid times whenever someone forgets to backdate a retroactive correction.
   - **Infer `validFrom` from a holding probe's timestamp (such as PR `mergedAt`) when available, else refuse.**
     *Reason:* Automates `Cleared` claims backed by a GitHub probe, but behaves inconsistently on `Blocked` claims
     and `WaitsOnBenjamin`/`WaitsOnStep` clears that carry no probe timestamp.

4. **Should writable Markdown claim blocks stay strictly structured fields keyed by visible `WorkItemRef` (D10,
   R5), or allow local prose complements and heuristic key recovery?**
   - **(Recommended) Strictly structured claim blocks keyed by visible `WorkItemRef` (plus `note` routed only to
     Benjamin's queue), refusing stripped or duplicated keys with optional RTED diagnostic hints only.** *Reason:*
     Preserves D10, guarantees `O(n)` exact alignment with 100% cold-rebuild equivalence (`beep-effect` S1/S2), and
     avoids GumTree's 20% to 29% mapping error rate.
   - **Add a non-authoritative local prose section preserved via a symmetric-lens complement on disk, with heuristic
     GumTree/RTED recovery for stripped keys.** *Reason:* Allows free-form marginalia and looser manual edits, at
     the cost of breaking cold-rebuild equivalence and risking silent mis-attribution to the wrong work item.

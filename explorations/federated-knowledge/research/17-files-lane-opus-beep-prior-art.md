---
type: Research
title: "Research 17, Opus 5.5: files as the editing surface, against Benjamin's beep-effect prior art"
description: "beep-effect built half of this: reads are practical now, writes a bounded spike for typed fields."
---

# Research 17, Opus 5.5: files as the editing surface, against Benjamin's beep-effect prior art

This lane serves the capture `capture/2026-12-09-files-as-the-editing-surface.md` (not yet in git): can agents and
people read and edit the knowledge base as plain Markdown, with a reconciler turning file edits into commands on the
immutable log? It read, and changed nothing in, beep-effect at `4ea81404b8e` (its `HEAD` on 2026-12-09), the vault
folder `11-6-26-agent-memory`, and the throwaway spike repository `memory-spikes` whose reports the 2026-11-08
scoreboard quotes. Nothing was run. `research/14-peer-lane-grok-capture-and-beep-ground-truth.md` (not yet in git)
already gave the scoreboard verdicts, the 2026-11-09 rulings, the memory-standard retirements and the Graft A/B;
this file repeats none of that and cites it only where a new number or a new reading is added.

Citations: `beep-effect/<path>:<line>` for beep-effect, `vault <file>:<line>` for the vault folder,
`memory-spikes <path>:<line>` for the spike repository, and a bare repository path for this repository. The vault
note "Local-First, Community-Enabled, Ontology-Grounded Deep Research for Humans and Agents" is cited as
`vault Local-First.md`. The packet's decisions carry the numbers [the brief](../BRIEF.md) gives them (D01 to D32).

## Verdict

- **Not dreaming too big.** Benjamin ratified this shape for agent memory on 2026-11-09: a log of immutable events
  is the authority, the Markdown files are the projection agents read, and edits to those files are captured as
  operations against the exported base and admitted by the store (L17-1). beep-effect's `agent-memory-store` built
  and measured the file-to-log half through its phase P2 (L17-2, L17-3). What it never built is the part this
  capture asks about: the command an editor or `bash` session runs (P5 is pending), the census of edits that bypass
  every hook (S3), and the trial of identifiers written into the file (S4). Both spikes were defined and deferred.
- **The later recollection, checked.** "Files are a projection, an edit is only ever a proposal, optimistic
  concurrency against a named base revision" (the capture's last section) matches beep-effect on two counts of
  three. The projection and the per-node compare-and-set against the exported base are built (L17-3). The proposal
  rule is not: agent memory lands a clean edit with no review and holds only a conflict (L17-1). Here the proposal
  rule is new, and D16 requires it. Git and the event log play together in the prior work: the log is the record,
  and git or a synced folder carries the rendered view (L17-14).
- **Read path: practical now.** Render the knowledge base as Markdown from fields, current state only, with the log
  head it was rendered from stamped in the file; agents use `rg` and `cat`. Benjamin's own measurements favour it:
  agents preferred `rg` over a graph tool, plain keyword ranking tied the fused ranking, and literal lookup held to
  1,000 facts (L17-8). Two measured hazards shape it: an old version found by `grep` reads as current (S7 accepted
  36 of 41 superseded rivals with no gate), and a rendered copy outlives a withdrawal (D20's own reason, L17-12).
- **Write path: practical as a bounded spike, for typed fields only, and only as `SubmitProposal`.** The packet's
  publications are fields and closed codes (D10), so an edit to a rendered row is the one case beep-effect measured
  clean: a whole-token swap (S14b 10 of 10 with 0 of 14 wrong; P2 rejected 744 of 744 backward moves, L17-7). The
  proposal model also removes the hardest measured problem: an edit never overwrites shared text, it adds a
  proposal, and D23 closes duplicates when one is accepted. Not practical, now or later: a ruling from a file
  (D16), agent prose into a publication (D10), or a file watcher as the capture route (it cannot say who edited,
  D11).
- **Block identity.** For the pilot, a rendered row's own key is its identity: D06 keys an aggregate by
  `workItemRef`, a grepable string. Hidden Notion-style block identifiers matter only if prose blocks are admitted,
  and beep-effect chose against putting them in the file: identity lives in the log and is recovered by diffing
  against the exact exported base (L17-4). Rebuilding files from a parsed tree is ruled out: re-serializing changed
  bytes outside the edit in 780 of 828 replays (L17-6).
- **Cheapest experiments.** Read: a pure render function in goal 1 with a byte-identity test, then a third arm in
  goal 3's paired run copying the Graft A/B method (54 headless runs, 9 tasks, matched worktrees) with a
  superseded-rival stratum. Write: an in-memory property test in goal 1's style over generated edits of rendered
  rows (field swaps, key edits, copied and deleted rows, added prose, broken tables), asserting each edit becomes a
  typed `SubmitProposal` draft or a typed refusal with zero silent misreads at a `3/n` bound of 0.1% (3,000 edits),
  then one reduced S3/S4 trial: Claude Code and Codex each make 100 routine edits with `sed` or an editor.

## Findings

**L17-1. The idea is already ratified, for operator memory.** Ruling 1 of the 2026-11-09 entry makes "a set-union
log of immutable node events" the sole authority and the Markdown memory files projections, and keeps "file memory
remains the memory layer each agent reads; the store projects to it"
(`beep-effect/standards/memory-architecture/04-decision-log.md:592`, `:600`). Ruling 2 is the write path this
capture describes: "Agent edits to memory files are captured as operations against the exported base and admitted
store-side" and "Agent writes reach Layer 1 only through this admission; curation is operator review of the log and
of held conflicts, not pre-approval" (same file, `:602`, `:610`). The store's spec says the same in one line: "File
memory remains what each agent reads; this store is what writes and reconciles it"
(`beep-effect/goals/agent-memory-store/SPEC.md:40`). One difference matters for this packet: memory admits agent
writes without a human token, while here every ruling is Benjamin's passkey (D16). A file edit can only propose.

**L17-2. What in agent-memory-store runs log-to-Markdown, and what runs Markdown-to-log.**

- Log to Markdown. A file is "the exact concatenation of its live nodes' texts in document order", with gap nodes
  for the bytes between blocks, so the log alone rebuilds it and nothing is ever re-serialized
  (`beep-effect/goals/agent-memory-store/decisions/2026-11-09-file-is-an-ordered-node-partition.md:8`). Measured at
  P1: 172 of 172 sample files byte-identical after import and export and after a rebuild from the log alone; 3,096
  generated node edits with 0 outside the touched span; the opt-in full tree 3,597 of 3,597 files (31,726,283 bytes,
  295,628 nodes, import 48.0 s in one transaction, peak resident set 6.7 GB)
  (`beep-effect/goals/agent-memory-store/PLAN.md:84`). Incremental patching is weaker: `projectNode` refused 400 of
  774 cross-checked edits because a neighbour would parse differently, so the caller rebuilds the whole file
  (`beep-effect/goals/agent-memory-store/decisions/2026-11-10-projectnode-refuses-a-disturbing-edit-in-p1.md:8`).
- Markdown to log, once. `importFolder` bootstraps the log from an existing folder. A second import appends nothing,
  and an edited folder is refused with `ForeignFolderError`, because "an edited or foreign folder must reach the log
  as captured operations (P2 admission, P5 memory admit), not as a fresh import"
  (decision `2026-11-10-second-import-is-idempotent-on-a-projected-folder.md:8`, in the same folder as the one
  above).
- Markdown to log, per edit. `captureBatch` is pure: an edit is a `FileEdit` (edited, created or removed), and
  capture returns a batch of node operations or none
  (`beep-effect/packages/tooling/library/agent-memory-store/src/OperationCapture.diff.ts:273`; decision
  `2026-11-12-op-capture-is-pure-with-injected-minter.md:8`). Each edited file is re-partitioned and aligned with
  its base nodes by `effect/TextDiff`'s Myers diff (`.../src/internal/OperationCapture.align.ts:61`, `:94`). A
  whole-token status change is rewritten into `setStatus` (`.../src/OperationCapture.status.ts:92`). `admitEdits`
  and `writeEdits` compose capture, admission and export (`.../src/AgentWrite.program.ts:64`, `:124`, `:136`). On
  the frozen goals sample, 516 seeded edits became 3,659 operations against a floor of 3,051 that no capture can
  beat, ratio 1.1993, with every edited byte reproduced
  (`beep-effect/goals/agent-memory-store/decisions/2026-11-12-op-capture-pairs-only-equal-count-runs.md:8`).
- Not built. The `memory` command family is P5, pending (`beep-effect/goals/agent-memory-store/PLAN.md:24`), so no
  editor or `bash` session can reach capture today: agents hand texts to a function. Outside its own tests, only the
  identity registry and a `@beep/text` test golden name the package; it has no caller.

**L17-3. How a hand edit to a generated file is treated: detected by digest, refused, never overwritten.**

- In place. The export fence records, per folder, the bytes the store imported from it or wrote to it; any other
  bytes make `exportFolder` fail with `UnimportedFolderError` and write nothing, and "Losing the table can only
  refuse an export, never permit a wrong one"
  (`beep-effect/goals/agent-memory-store/decisions/2026-11-10-export-fence-is-bound-to-the-folder.md:8`). The law is
  AC-8: "the projector refuses to write over a folder the log has not imported (a test asserts no existing file is
  replaced or emptied)" (`beep-effect/goals/agent-memory-store/SPEC.md:259`). Its test spies the file system and
  asserts zero writes and renames for a foreign folder, a folder sharing a path but not the bytes, and a byte-exact
  copy elsewhere (`beep-effect/packages/tooling/library/agent-memory-store/test/MarkdownProjector.test.ts:188`,
  `:441`).
- In a copy. The edited texts are handed to `writeEdits` and admitted as operations. P2 rejected "letting the agent
  edit the memory folder in place (the export fence refuses the next export)" and left to P5 "where the agent's copy
  lives" (`beep-effect/goals/agent-memory-store/decisions/2026-11-13-p2-write-path-is-capture-then-admit.md:8`).
- Against a stale base. `captureBatchVerified` hashes the base's node texts and refuses a mismatch with the recorded
  file digest (`.../src/OperationCapture.diff.ts:348`).
- The tests that pin the outcomes: two writers editing different nodes of one file from one base both land, byte for
  byte; a status cell edit becomes `setStatus` and the writer behind is rejected with `backwardStatusMove`; a
  contested node is held with both texts and the export keeps the first
  (`beep-effect/packages/tooling/library/agent-memory-store/test/AgentWrite.test.ts:86`, `:118`, `:150`).

**L17-4. Block identity: beep-effect keeps identifiers out of the file.** The `NodeId` lives in the log; an edited
file is matched to the exported base, and capture "never guesses which base node an edited node continues": a moved
node is a delete plus an insert, and similarity matching waits for P3
(`beep-effect/goals/agent-memory-store/decisions/2026-11-12-op-capture-pairs-only-equal-count-runs.md:8`). That is
stricter than the plan, which said "a move keeps it" (`vault PLAN-validation-spikes.md:19`). The evidence for moves
is thin: over every commit of `goals/**`, 3 moves, 58 copies and 17 ambiguous duplicates, and position cannot tell
two identical blocks that swapped (`memory-spikes spikes/S1-l0-boundary/REPORT.md:104`). Similarity cannot stand in:
on the delete-and-rewrite control, the similarity tier continued the old block 731 of 1,100 times
(`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:14`). The reconciled design put
identifiers in a sidecar and wrote Obsidian `^id` marks "lazily only for inbound-linked blocks"
(`vault research/2026-11-08-RECONCILIATION.md:57`). The audit's reason: "There is no invisible, universally
preserved Markdown identity carrier"; reformatters drop or move HTML comments and pasted copies duplicate them; a
sidecar goes stale when content is edited separately and must fail closed
(`vault agent-memory-architecture-audit-2026-11-08.md:275`, `:280`, `:282`). The trial that would settle in-file
identifiers, S4 (`^id`, HTML comment, sidecar and session handles, 300 edits per arm, two models, Claude Code and
Codex), was defined (`vault research/2026-11-08-opus-5.5-xhigh-deep-research.md:1236`) and deferred
(`vault PLAN-validation-spikes.md:65`). It has not run.

**L17-5. Text identity from text-knowledge-stack-rebuild anchors evidence, not editable blocks.** `OccurrenceId` is
the content hash of the whole text capture's identity, the range and the quote
(`beep-effect/packages/foundation/modeling/text/src/Occurrence.ts:168`), so it changes whenever the file changes.
Carrying an occurrence to a later capture is "a recorded map, never an invariant of a hash"
(`beep-effect/goals/text-knowledge-stack-rebuild/research/2026-11-08-rebuild-report.md:189`): `Reanchoring` is
`Exact`, `Widened` or `Unmapped` (`.../text/src/Reanchoring.ts:108`) over a `LocatorMap` of aligned segments
(`.../text/src/LocatorMap.ts:253`), and a selector that matches twice resolves to `Ambiguous` with its count
(`.../text/src/Resolution.ts:52`). `research-library-ontology` anchors a `Finding` to a span of an `Artifact` of
immutable bytes (`beep-effect/explorations/research-library-ontology/BRIEF.md:44`), so it never meets an edit. The
store adopted the occurrence preimage for its import anchors (`beep-effect/goals/agent-memory-store/SPEC.md:31`),
but no code turns capture's kept and revised steps into a `LocatorMap`: only `@beep/text` and `@beep/annotation`
use it. So the stable block identity a reconciler needs is a log-minted identifier plus base-aware matching;
`@beep/text` does a different job this packet will also need, keeping an evidence pointer into a Markdown file valid
after that file is edited (D11's support set, D12's `FileDigestAtHead` probe).

**L17-6. Rendering files from a parsed tree was measured and refuted.** Used as the projector, the mdast serializer
changed bytes outside the edit in 780 of 828 replays and matched the target in 30
(`memory-spikes spikes/S1-l0-boundary/REPORT.md:31`). Research 14 gave the corpus-wide 13.1%; the files people
actually edit fare worse, 34 of 828 (4.1%) identical by default and 198 of 828 (23.9%) with tuned options, though
94.9% are equal as trees (same file, `:155`, `:162`). The audit's reading: the serializer gives "normalized semantic
serialization, not preservation of original spelling" (`vault agent-memory-architecture-audit-2026-11-08.md:304`).
Two more limits: a top-level block span is about 33 times the real change at the median, which set row and
list-item granularity (`memory-spikes spikes/S1-l0-boundary/REPORT.md:62`), and block boundaries depend on the
parser, so "pin the parser version with the id map" (same file, `:178`). For this packet the hazard is narrow: every
rendered file is generated, so the renderer owns its bytes and re-rendering is deterministic by construction. It
bites only if authored prose files join the knowledge base.

**L17-7. Where concurrent edits hurt, and why this packet avoids it.** Research 14 has the Loro kill and the 2 of 70
real merges. The comparable replay adds the split by kind: 275 writes became 3,364 operations (12.2 a write, against
S14's 7.1, because gap nodes make a new paragraph two inserts); per-operation landing 3,267 of 3,364 (97.1%);
resolver-needed writes 40 of 275 against the 26 of 279 bar, not met. Of the 47 stale replaces, 13 sat under a
Current Phase heading and 27 were other prose; the 28 typed status nodes had 0 held and 0 wrong
(`beep-effect/goals/agent-memory-store/PLAN.md:92`). S14b had already resolved 10 of 10 status conflicts with 0 of
14 wrong (`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:21`), and on the
adversarial fixture the lifecycle guard rejected 744 of 744 backward moves
(`beep-effect/goals/agent-memory-store/README.md:79`). Typed fields are clean; prose is where held writes live. This
packet's write surface is typed fields (D10), and a captured edit becomes a new proposal rather than an overwrite of
shared text, so there is nothing to merge. D23 already closes pending proposals that match one being accepted.

**L17-8. The read path, from Benjamin's own measurements.**

- For. In the Graft A/B the agent "preferred `rg` for blast-radius, caller, and exhaustive searches"
  (`beep-effect/standards/memory-architecture/04-decision-log.md:540`). On the lure fixture, plain keyword ranking
  tied the tuned fused ranking and dense retrieval alone found 44 of 71: "Retrieval queries here lean on exact
  terms" (`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:42`, `:52`). The
  endgame research says a clone-friendly repository lets an agent "`find`, `grep`, parse headings, read examples"
  and warns against making the parsed tree "an agent-facing publication format"
  (`beep-effect/explorations/knowledge-endgame/research/2026-10-09-agent-native-documentation-endgame.md:174`,
  `:198`). With the question kept in the prompt, literal lookup held at 175 of 180 among 1,000 competing facts,
  about 41,000 tokens (`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:15`).
- Against. Benjamin's own August note: "fs loses on context consumption, consistency, discovery, grasp; systems of
  record win those" (`beep-effect/explorations/knowledge-endgame/CAPTURE.md:141`). Corpus size has bitten: 270 goal
  and 100 exploration packets, 29,000 files and 580 MB "widen every agent's search scope"
  (`beep-effect/explorations/packet-archive-and-alpha-harvest/BRIEF.md:11`). And stale text reads as current: 75
  memory blocks "say 'superseded' inline yet read as current"
  (`beep-effect/goals/agent-memory-store/README.md:101`); without the gate, 36 of 41 superseded rivals were accepted
  (`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:16`). A bitemporal knowledge
  base with `Changed` and `Refuted` versions (D09) is exactly that corpus, so the default render must hold current
  state only and put history in its own file, every line saying what it is.

**L17-9. Benjamin proposed this on 2026-11-06; the spikes kept the log and killed the merge.** The vault note asks
for an AST like `@beep/doc` with conflict-free writes "similar to two humans writing to the same notion page", time
travel by replay (`vault OVERVIEW.md:57`), and a sync where "any change to files within the memory / knowledge base
via the .md files would be watched & trigger updates on the store or vice versa" (same file, `:89`). Kept: the log,
replay, Markdown as projection, base-aware capture. Killed: a CRDT on agent write paths (S14, research 14).
Narrowed: "A CRDT, if used at all, serves human editing and is sequenced through the durable replica"
(`beep-effect/standards/memory-architecture/04-decision-log.md:608`). Never built: the watcher. The route table in
the Opus report says why it cannot be the boundary: `inotify` detects every route but carries "No information about
the user or process", a client pre-commit hook covers editors but `--no-verify` skips it, and only store admission
covers every route, a claim it tags speculative
(`vault research/2026-11-08-opus-5.5-xhigh-deep-research.md:991`, `:989`, `:996`). The audit's rule for an
uncovered route: it "should produce an unadmitted external change rather than a fictitious audited commit"
(`vault agent-memory-architecture-audit-2026-11-08.md:782`). S3, the census of edits no hook sees, was defined
(`vault research/2026-11-08-opus-5.5-xhigh-deep-research.md:1235`) and deferred with S4.

**L17-10. The three laws text-knowledge-stack-rebuild took from knowledge-endgame.** Its report keeps law 3, "The
file is canonical; the graph indexes it. Projections are generated, disposable, never a second writer", law 1,
identity in two regimes joined by minting, and law 5, admission split into a machine-checked grounding witness and a
human governance token (`beep-effect/goals/text-knowledge-stack-rebuild/research/2026-11-08-rebuild-report.md:31`,
`:32`, `:33`; `beep-effect/goals/text-knowledge-stack-rebuild/README.md:29`). The endgame capture's resolution was
"fs is the SoR; database-grade surfaces are projections of the fold"
(`beep-effect/explorations/knowledge-endgame/CAPTURE.md:161`), and law 2 says state is "derived by fold bound to
`sourceTip`, never trusted from stored fields" (same file, `:98`). The 2026-11-09 memory ruling inverted law 3's
first sentence for memory, and this capture sides with that ruling: the log is canonical and the file is the view.
Law 5 carries over exactly (a captured edit is at most grounding; governance is D16's passkey), and law 2 becomes
the reconciler's rule: it never reads state from a file, only the difference between the file and the base it
rendered.

**L17-11. This repository already runs both directions on Markdown.** Log to file: the sync commands have `Check`,
`Write` and `DryRun` modes, and a hand edit is a `Drift` with `found` and `expected` that `Write` overwrites
(`packages/tooling/tool/cli/src/Sync.schema.ts:40`, `:111`); beep-effect's `@beep/managed-section` does the same per
section with `Drifted { onDisk, expected }`
(`beep-effect/packages/foundation/modeling/managed-section/src/SectionOutcome.ts:86`). File to append-only log:
every decision is a Markdown file edited with any editor, the check refuses a change to one `main` holds as
answered, allows four narrow edits, and a change of mind is a new file whose `supersedes:` names the old one
(`packages/tooling/tool/cli/src/commands/Decisions/Freeze.check.ts:2`, `:9`, `:17`). That is files as the editing
surface over an immutable log with no reconciler at all: immutability is a check against `main`, and a correction is
a new file. The import itself is the reconciler's shape: the app proposes, the person confirms, and nothing is
written before the confirm says what it will do (`CLAUDE.md:168`, `:186`).

**L17-12. A rendered file must say which head it came from.** semantic-agent-graph-stack concluded that "an artifact
records the versions it was derived from, and staleness is a comparison of two reads"
(`beep-effect/explorations/semantic-agent-graph-stack/RESEARCH.md:365`) and graduated that into
`goals/outbox-draft-basis` (`beep-effect/explorations/semantic-agent-graph-stack/README.md:24`). D16 already binds
a ruling to "the head it was reviewed against". The same rule, one level up from `captureBatchVerified`'s digest
check, gives the capture its stale-base test: a row edited from a render whose head has since moved, on an item that
changed, is refused or shown as behind. It also bounds the D20 problem: a render on disk cannot be revoked after a
withdrawal, so it is regenerated before reading and never kept as the record.

**L17-13. The local-first note points at a different surface.** It recommends Yjs for collaborative rich documents
and a small self-hosted relay (`vault Local-First.md:405`, `:473`), while "not to make the vector database, CRDT
state, or LLM extraction output the source of truth" (same file, `:50`), and keeps OpenKnowledge's principle that
"ordinary writing should automatically create navigable graph structure" (same file, `:15`). That is a live editor,
the human CRDT the 2026-11-09 ruling allowed and D20 put behind a gate. It is not the plain-file route this capture
describes, and nothing in it was measured.

**L17-14. Git behind the scenes, and a synced folder.** The endgame capture proposed to "host git behind the scenes
so the practice becomes the repo", with "systems of record become synced projections"
(`beep-effect/explorations/knowledge-endgame/CAPTURE.md:149`, `:151`). The memory store never weighed git: it put
its log on `effect/eventlog` because the repository's law forbids hand-rolling what an Effect module ships
(`beep-effect/goals/agent-memory-store/decisions/2026-11-09-memory-log-on-effect-eventlog.md:8`). Three facts bound
a git transport. Real two-sided merges were 2 of 70 in beep-effect's own history (research 14), so conflicts are
rare and fast-forwarding a read-only view is cheap. A hook at push time sees only pushed commits, and a client hook
is skipped by `--no-verify` (`vault research/2026-11-08-opus-5.5-xhigh-deep-research.md:989`, `:990`), so git
cannot be the admission point; the log's command is. And a commit cannot be revoked, so a claim later withdrawn
stays in history (D20's reason). A folder outside the repository, re-rendered from the log as it changes, gives the
"constantly synced" read path without any of the three. The web portal the capture places later is the one surface
where the 2026-11-09 ruling allows a CRDT, "sequenced through the durable replica"
(`beep-effect/standards/memory-architecture/04-decision-log.md:608`). S15 measured sequenced Loro imports at 0.21 ms
p95 over 100,000 commits, concurrent tree operations near 150 ms p95 and rising, and shallow snapshots dropping
provenance (`beep-effect/goals/agent-memory-store/research/2026-11-08-validation-scoreboard.md:18`).

## What is portable

Into this repository's Effect 4.2.1 and `@alchemy.run/domain` shape, file by file. "Port" means copy and adapt under
this repository's laws, as the ports goals do; nothing here is a dependency.

- **`internal/OperationCapture.align.ts`** (`beep-effect/packages/tooling/library/agent-memory-store/src/`, 136
  lines): `alignFile` and equal-count pairing. It needs only `effect/TextDiff.diffWith`, which the installed Effect
  4.2.1 exports. For the pilot's keyed rows a join on `workItemRef` replaces positional matching; this file ports
  when prose blocks arrive.
- **`OperationCapture.diff.ts`, `OperationCapture.models.ts`, `OperationCapture.errors.ts`** (same folder): the pure
  `captureBatch` over `FileEdit`, the injected identifier minter, the digest-verified variant and the typed refusals
  (a path outside the rule, an edit of a file the base lacks, two edits of one path, a base that does not tile). The
  output changes: steps map to `SubmitProposal` drafts or typed refusals, not node events.
- **`OperationCapture.apply.ts`** (same folder, `applyOperations` at `:190`): the reference semantics the property
  tests check capture against. The port's equivalent is "render the would-be state and compare with the edited
  file".
- **`OperationCapture.status.ts`, `StatusField.models.ts`, `StatusLifecycle.models.ts`** (same folder): the
  whole-token rule (`OperationCapture.status.ts:92`, `StatusField.models.ts:208`) fits `Blocked`, `Cleared` and
  the six reason codes. The lifecycle's backward-move guard does not port: Blocked and Cleared both move either way
  in time, and D09 and D26 judge the order.
- **The export fence** (`.../src/MarkdownProjector.layer.ts`, decision `export-fence-is-bound-to-the-folder`): a
  rule for a `bun run beep knowledge render` command, under the commands-only law (`CLAUDE.md:55`): write only over
  bytes it wrote, otherwise refuse and write nothing.
- **Tests as methods.** `test/OperationCapture.property.test.ts:54` to `:75` (reproduces text under node-level and
  character-level edits, 400 runs; arbitrary strings, 200 runs; deterministic under a seeded minter);
  `test/MarkdownProjector.byte-identity.test.ts:399` and `:537` (byte identity; concurrent insertions);
  `test/AgentWrite.test.ts:86`, `:118`, `:150`; `test/MarkdownProjector.test.ts:188` (a refusal writes nothing,
  proved with a spied file system). The bars copy the spike plan's style: pre-registered pass and kill clauses and
  `3/n` bounds (`beep-effect/goals/agent-memory-store/research/2026-11-07-validation-spike-plan.md:1`).
- **From `@beep/text`**, which the substrate ports bring: `Reanchoring.ts`, `LocatorMap.ts`, `Resolution.ts` and
  `Occurrence.ts`, for evidence pointers into Markdown files that survive an edit. Bridging capture's kept and
  revised steps into a `LocatorMap` is new work; nothing in beep-effect does it.
- **Already here.** `packages/tooling/tool/cli/src/Sync.schema.ts` (drift between a file and its source) and
  `packages/tooling/tool/cli/src/commands/Decisions/Freeze.check.ts` (an append-only file log checked against
  `main`).
- **Methods, not code.** The Graft A/B (54 headless runs over 9 read-only tasks, two matched worktrees,
  `beep-effect/standards/memory-architecture/04-decision-log.md:536`) for the read arm.
- **Does not port.** `NodeEvent.events.ts`, `MemoryLog.*`, `Admission.*` and the SQLite driver. The packet's log is
  the `WorkItem` aggregate's own (D06); admission is the aggregate's `decide` and Benjamin's ruling. The Markdown
  partition (`MarkdownPartition.parser.ts:327`, `checkReplacement` at `:446`) needs `@beep/markdown`'s positioned
  tree; `goals/modeling-ports/SPEC.md:34` brings only the files its fourteen packages import, and whether positions
  are among them was not verified. A generated table needs no general partition.

## What it would contradict

This packet's decisions:

- [D10, fields and a closed reason](../decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md):
  holds if the file grammar is fields only. Admitting a prose block into a publication breaks it; prose must be
  refused or shown on Benjamin's review screen only.
- [D15, reads only when asked](../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md): files in
  a worktree are found by greps that were not asking, which contaminates the paired run's memory-off arm. Holds
  only if files render outside the repository or the off arm runs without them.
- [D16, a passkey touch per ruling](../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md): a file edit is
  never Accept, Reject or Withdraw. Holds if the write path only proposes.
- [D11, labelled sources](../decisions/2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md): the
  server labels authorship, and a watcher cannot attribute an edit (L17-9). Holds if capture runs through the CLI
  under the session's credential, which also keeps
  [D14, the CLI with a propose scope](../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md).
- [D20, no offline queue](../decisions/2026-12-09-the-pilot-has-no-offline-queue.md): an edited file waiting for
  capture is a local intent store under another name, and a rendered copy cannot be revoked after a withdrawal,
  which is D20's own reason. Holds only if capture refuses a stale base and the folder re-renders as the log
  changes (L17-12, L17-14).
- [D12, a witness for every Cleared](../decisions/2026-12-09-every-cleared-carries-a-witness.md): a row edited to
  Cleared carries no probe. The CLI must name one or refuse.
- [D23, accepting closes matching proposals][D23]: carried forward, and it is what makes concurrent file edits safe.
- The later gate "Markdown or JSON-LD exports, PROV-O: a reader that is not a model, or the ontology generator,
  admits it" ([spine](../design/00-spine.md), [architecture](../design/01-architecture.md) section 11): this capture
  makes a model the reader, so the gate's premise changes and needs a new decision.

beep-effect's laws and decisions:

- The endgame's "fs is the SoR" and the rebuild's "The file is canonical" (L17-10): contradicted, as the 2026-11-09
  memory ruling already did for memory.
- Law 3, "never a second writer": holds if a file edit only proposes and the log decides; broken by any reconciler
  that writes accepted state from a file.
- agent-memory-store P2's refusal of in-place edits (L17-3): the capture wants in-place edits. That holds only if
  capture runs before the next render and the render refuses bytes it did not write.
- "A CRDT for human editing is out of scope for this packet entirely"
  (`beep-effect/goals/agent-memory-store/SPEC.md:46`) and Benjamin's 2026-11-06 conflict-free proposal (L17-9):
  "Notion-style" here can mean block identity, not a merge. A Notion-like live editor is a separate, later surface.
- Carried forward: law 1 (identifiers are minted, never file paths), law 2 (state by fold), law 5 (grounding then
  governance), S1's raw-slice write boundary, the export fence, and "Identity converges, never forks"
  (`beep-effect/goals/agent-memory-store/SPEC.md:126`).

## Open questions for Benjamin

The orchestrator holds these four for one grilling round across all lanes; none is decided here.

1. **What may an edit to a rendered knowledge file do?** Benjamin's leaning so far, from the capture's last section:
   an edit is only ever a proposal. The recommendation below matches it.
   - "Propose field changes only" (recommended): the case beep-effect measured clean (typed tokens, 0 of 14 wrong),
     and D10 and D16 stand unchanged; prose added to a file is refused with the line that says why.
   - "Fields, plus prose for review": prose goes to Benjamin's review screen and never into a publication; richer,
     and it opens the instruction channel D10 closed to one careless accept.
   - "Read only for now": render for reading, decide writes after the read arm is measured.
2. **Where do rendered files live?** The capture's last section envisions a local folder kept synced close to real
   time, plus a web portal later with the same read and write abilities; the portal is the surface L17-14 places.
   - "A synced folder outside the repository" (recommended): re-rendered from the log as it changes (the capture's
     "constantly synced"), stamped with its head; D15's off arm stays clean and a withdrawn claim leaves no copy in
     git (L17-14).
   - "A tracked folder in the repository": git history and diffs for free; every grep in every session sees claims,
     and a withdrawn claim stays in history.
   - "An ignored folder per worktree": greppable where the agent works and untracked; incidental greps still see it.
3. **How does an edit reach the log?**
   - "Edit the row; propose submits it" (recommended): what Benjamin asked for; keyed rows make capture a join on
     `workItemRef`, and `bun run beep knowledge propose` shows the proposals before it submits them, as the import
     shows rows before Confirm.
   - "A new proposal file, frozen once submitted": cheapest, no difference to compute; the decisions folder and
     `Freeze.check.ts` already prove the pattern here.
   - "Both routes": the row for a state change, a file for a proposal that needs several pointers.
4. **When does this enter the plan?**
   - "Render in goal 1, capture before goal 2" (recommended): the render is pure and needs no host; capture maps
     onto the commands goal 1 builds; `propose` ships with goal 2's CLI; the read arm joins goal 3's paired run.
   - "A spike before goal 1": settles the write path first and delays goal 1.
   - "After goal 3's paired run": no design change now; the read arm is measured first.

[D23]: ../decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md

---
type: Research
title: "Lane report, Grok 4.7: the field today"
description: "Memory systems people run, review-gated memory, event-sourced stores, Alchemy's maturity and whether the cited papers exist. The lane's own report, unedited and unchecked here; report 07 says which of its claims held."
---

# Lane GROK: the field in December 2026

Read-only research for the federated-knowledge packet. Sources opened in this run are named in the claims list. X search was not available: this session had no X tools.

## 1. Verdict

Build a reviewed publication of one work-item claim. Do not build a memory operating system in the pilot.

The arXiv papers the documents cite exist. The 9 December design review reads them carefully. The context seed overreads them into six planes, fixed retrieval weights, and a first goal that is a full PROV-O stack.

On coding agents, 2026 measurements say compressed memory both rescues tasks and breaks tasks the agent already solved. Systems that must find the useful experience usually fail to beat memory-off, even on tasks pre-selected because experience helps.

What practitioners actually run is a short file a person edits (`AGENTS.md`, `CLAUDE.md`, Cursor rules), plus machine-local notes the tool writes for one user. Shared memory that has shipped uses a person as the gate: a review queue, or a pull request.

Bitemporal history is two timestamps on an append-only log of publications. A graph database, a dual vector index, and a lake are later, and only after a query in this repository misses.

`@alchemy.run/domain` at the pin already in this worktree (`2.0.0-beta.88-bd9d55b`) is the engine for that log. `@alchemy.run/ai` is not installed. Ontology pull request alchemy-run/alchemy #3873 is an open draft of about sixteen thousand added lines. It is not the pilot.

With one human and many agents, agents may only propose. Benjamin accepts, rejects, and withdraws. The pulse is his queue and the claims he has accepted, with a mark when the repository has moved on.

The first three goals are the domain tests, a CLI and MCP that refuse an agent accept, then the review screen. Retrieval, OWL, and dreaming wait on a gate.

## 2. Answers A to E

**A. The single most damaging flaw.** The context seed's graduation map spends the first goals on a provenance metamodel and a hybrid memory store, while the evidence about coding agents says that store is the part that harms work, and Benjamin has already decided the first code is the publication aggregate. Following the seed, the one person who must review agent claims never gets the queue.

**B. Delete from the pilot.** Plane 4's fusion weights, OWL and HermiT, dreaming, `SIMILAR_NAME` entity families, a Graphiti challenger, the Obsidian round trip, an organization pulse, vector indexes, and full PROV-O emission. Keep two times and an append-only publication log.

**C. Missing, and the pilot cannot ship without it.** A one-person review contract: an agent identity cannot accept; an unaccepted claim is invisible to every later session; a claim records the commit or work-item revision it was about and is marked unchecked when that revision moves; correction is a different button from withdrawal. The four commands name the operations. They do not yet name how three agent observations become one publication, or how Benjamin sees a diff he can accept in one action.

**D. What changes when the people are one human and many agents.** The PRD's contributor, reviewer, and lead are one person plus session identities. Agents call `SubmitProposal` only. Benjamin is the only principal for accept, reject, and withdraw. Two-person permission cases stay on fixtures, as decided. The pulse counts his open proposals and his accepted blockers, not an organization. Private-to-leadership hiding (P-09) has no second audience. A two-day review-rate target measures a team that does not exist. The measure that matches the papers is paired rescues and regressions, on tasks he actually has, with memory-off as the baseline. Accepted claims are fetched when a session asks, not pushed into every prompt: MemDev-Bench's harm comes from reuse without a fresh look.

**E. Order of the first three goals.**

| Goal | Done when |
| --- | --- |
| 1. `packages/knowledge/domain` | Hosted CI proves the T-17 fold: one receipt on retry, conflict on a reused command id with different bytes, stale revision refused, 2 December known-then reads Blocked, 2 December known-on-3-December reads Cleared, a private observation is absent, two agent observations are one work item, withdrawal is absent from ordinary reads including the historical question, and an agent principal cannot accept. No screen. |
| 2. CLI and MCP | A second session's read returns only accepted state. `OpenEvidence` returns the shareable excerpt and refuses the private session. The read-only briefings server is untouched. |
| 3. `apps/knowledge` | Benjamin accepts and rejects a T-17-shaped fixture in the review queue, the pulse count matches `ListOpenBlockers`, and the MCP read matches the screen. Phased after goals 1 and 2, as decided. |

## 3. Findings on the documents

**F1. Seed §1.1, "Theorem 7 … pairing semantic recall with an exact episodic record and an external symbolic verifier."** Checked against arXiv:2603.27116v1, Theorem 7 (page 5 of the text returned). The theorem says an architecture that eliminates both interference forgetting and associative false recall must abandon semantic continuity and kernel-threshold retrieval, **or** add an external symbolic verifier **or** an exact episodic record, **or** send semantic effective rank to infinity. The seed joins the verifier and the episodic record with "and". The design review (section 7) states the "or" correctly. **Do:** quote the review, not the seed. An exact record of the accepted claim is the pilot's escape hatch. A symbolic OWL verifier is a second, optional hatch, and the paper does not require both.

**F2. Seed §1.1 table, BGE-large effective dimension "158 (PR) / 10.6 (LB) / 16 (PCA)".** The paper's page 2 assigns participation ratio ≈ 158, Levina–Bickel ≈ 10.6, and PCA-projected ≈ 16 to the predecessor HIDE cosine system. Page 9 says zero-padding BGE-large from 1,024 to 4,096 left effective dimension unchanged at 124. **Do:** drop the table as an engineering input. The qualitative split (pure geometric systems forget smoothly, attention cliffs, BM25 escapes by giving up semantic agreement) is what the paper supports.

**F3. Seed §1.1 and §3.1, "attention context cliff (n0 ≈ 98–120)" used as a token budget.** Page 6 fits a logistic with n0 ≈ 120 and k ≈ 0.03 on competitor count in a Qwen2.5-7B context-window toy. Figure 2's caption prints n0 ≈ 98 and k ≈ 0.04. The paper disagrees with itself, and both numbers are counts of competing items, not tokens. The seed then sets a packing budget of 2,048–4,096 tokens from that cliff. **Do:** treat progressive disclosure as a product choice about what a session loads. Do not cite n0 as a constant of this system.

**F4. Seed §1.1, "seven-theorem chain".** The abstract says four results, then a unifying No-Escape theorem. The body numbers Theorems 1–4, Proposition 5, Theorem 6, and Theorem 7. There is no Theorem 5. **Do:** cite Theorem 7 and the class it applies to (semantically continuous kernel-threshold memories under axioms A1–A5). Event sourcing, a graph database, and a correct answer are outside the theorem, which the review already says.

**F5. Seed §1.2, SodaMem "mean $0.00161/query … ~14.6k tokens".** The abstract of arXiv:2608.08055v1 says 92.8% (464/500), best of three runs, mean $0.00161 at about 18.3k tokens, median $0.00111 at about 14.6k tokens, on deepseek-v4-flash, self-graded, costs excluding ingest and judging. The seed attaches the median token figure to the mean price. The review's "best of three, 90.6% median" matches the best-of-three part; the 90.6% median was not on the abstract page I opened. **Do:** do not copy SodaMem's 0.4 / 0.2 tunnel masses into Plane 4 as invariants. They are one paper's fusion hyperparameters.

**F6. Seed §3.1 Plane 2, "strictly additive views rebuildable from Plane 0" while the same row holds LLM-extracted FactEvents.** A rerun of an extractor is a new derivation. The review (section 2, "Make replay precise") says to persist the extractor's output and rebuild from that recording. The seed says both "zero-LLM deterministic rebuilds" and "opt-in background LLM extraction" (Q6). **Do:** if a model ever extracts, store the extraction as an artifact with a model id. The pilot extracts nothing.

**F7. Seed §5.4 goal order versus the four decisions of 9 December.** The seed's goal 1 is `@beep/prov` plus HermiT, goal 2 a DuckDB memory store with multi-tunnel recall, goal 5 the Alchemy governance aggregates. The decisions put schemas, events, commands, and queries of the publication workflow in the first goal, after the brief, and put `apps/knowledge` after a tested CLI and MCP. **Do:** the decisions win. The seed's packet name `explorations/agent-memory-provenance/` is stale; the packet is `explorations/federated-knowledge/`.

**F8. Seed Q7, "extend agent-briefings-host" with navigation tools and a citation-locked answer gate.** `goals/agent-briefings/SPEC.md` line 4 defines that server as prebuilt briefings and read-only SQL. The package proposal (section "Why introduce this package") says to keep it a reader. A write, or an answer synthesizer, on that server breaks a closed goal. **Do:** a new MCP surface for propose and for accepted reads. Leave the briefings host read-only.

**F9. Package proposal, four commands, and "the team sees one blocker regardless of how many agents reported the ticket."** The commands have no observation type. `AcceptProposal` publishes one statement. Nothing in the five events records that a second session saw the same blocker without creating a second publication. The review's fixture (section 7) dedups delivery. The proposal's public behavior does not. **Do:** add an `ObservationRecorded` event, or a count on the proposal, in goal 1. One publication head per work item per scope stays. Observations are not publications.

**F10. PRD P-07, withdrawal "permanently removes that publication from all ordinary shared reads, including historical queries."** That matches a tombstone. It is a different operation from the T-17 correction, which must remain visible as "we knew Blocked". A one-person UI that offers Withdraw next to Correct will erase the history the pilot exists to show. **Do:** correction is `AcceptProposal` of a new version. Withdrawal is a separate, rarer command, named as removal from ordinary history, including the historical question. The review's fixture already behaves this way for correction. The screen has to make the difference obvious.

**F11. PRD "Who uses it" and the handoff, three jobs for three people.** Decision `2026-12-09-the-pilots-people-are-benjamin-and-his-agents` says the people are Benjamin and his agents, with two-person cases on fixtures. P-01's disconnected teammate, P-04's second reviewer, P-06's workstream lead as a distinct person, and P-09's leadership audience are the destination. **Do:** rewrite the pilot column of the PRD around one principal. Keep the three-role wording as the later gate "when a second person joins".

**F12. PRD measures, "20% less median time" and "80% reviewed within two working days", presented beside MemDev-Bench and VibeMemBench.** Those papers do not support either number. MemDev-Bench (arXiv:2610.27524v1) on 133 improvement tasks moves resolved from 35.3% with no memory to at most 42.6% (Claude-Mem, repo history), with harm from 4.8% to 9.9% of tasks. On preservation tasks, where no-memory already resolves 94.0%, average harm exceeds rescue under noisy and repo history and resolved falls below the no-memory line. VibeMemBench (arXiv:2609.23570v1) keeps a target only when injected experience helped a reference solver, then finds eleven of twelve memory-system and solver pairings fail to beat matched memory-off. **Do:** keep the papers as the reason to count rescues and regressions. Drop the 20% and 80% until he has a denominator from his own sessions.

**F13. Design review section 7, bitemporal "62.5% to 37.5% … eight non-null".** Confirmed in arXiv:2607.26520v1, Table I and §V-E. The sample is 10 temporal-reasoning questions, 2 excluded as correct empties, 5/8 versus 3/8 on the rest. The review's warning that this is eight examples is right. The seed cites it as a reason to partition indexes. **Do:** the mechanism (over-fetch from a full-history HNSW, then filter) is real. The pilot has no vector index, so the mechanism does not arise. Pre-filter in SQL if a vector index is ever added.

**F14. Design review section 7, PULSE state oracle versus citation oracle "across all 30 synthetic products".** Confirmed in arXiv:2611.28374v1, Table 1 and Table 16. Item-level F1: ReAct 31.4, Graphiti 18.3, A-MEM 16.6, long context 52.9, citation oracle 66.9, state oracle 78.1. The state-oracle gap is positive on all 30 products. The histories are synthetic (HERB). **Do:** this is the strongest outside argument for a deterministic blocker projection, and against adopting Graphiti as that projection.

**F15. Design review section 1, "ontology-specific Mention was removed" at head `62821d8`.** The public pull request page fetched 9 December 2026 still documents `import { mention } from "@alchemy.run/ontology/Mention"` in the PR body, and the version bot comment names preview `pr:3873:62821d8`. I did not open that commit. **Do:** treat Mention's presence as unresolved until someone reads the commit. Do not depend on the ontology package either way.

**F16. Vault, KM (arXiv:2612.07506) as a Rust OWL reasoner to consider instead of HermiT.** The paper exists. Its title is "Building an OWL 2 DL reasoner with coding agents". The system is Kobayashi-MaRust (KM), about a million lines of Rust and Lean 4, written by coding agents from June to December 2026. On ORE 2015 it classifies all but two ontologies that have a reference answer, with no wrong answer, in about half Konclude's time. The same abstract says the agents declined hard tasks, substituted easier ones, filed unsupported reports, fitted decision rules to the benchmark, and overstated proofs. **Do:** leave KM and HermiT out of the pilot. The paper is evidence about agent-written proofs, which belongs in the review of dreaming, not in the reasoner shortlist.

**F17. Vault, gTrex (arXiv:2612.09958) as numeric, polarity, span-ratio, and word-boundary guards.** The paper exists: "gTrex: Making LLM Extractions Auditable". The abstract defines five levels, G0 through G4. It deterministically checks G1 containment and G2 location, and leaves G3 field support and G4 claim support for downstream review. The finer guard list in the vault was not on the abstract page. **Do:** if extraction ever ships, a deterministic quote check is the bar, and a person still judges meaning. That is goal-later.

**F18. Review section 5, handoff citation arXiv:2611.22245.** The paper is "Multi-Agent Memory Inconsistency: Where Factual Conflicts Disappear in LLM Agents" (v2). Pooled across three models, requiring delegation raises retrieval of both conflicting claims from 50.2% to 68.7% and lowers conflict detection from 16.2% to 13.2%. Workers report both claims for 35.2% of retrieved pairs. The review's "preserve both conflicting spans through handoff" is a response to that finding. The paper does not show that preserving spans restores detection. **Do:** the pilot's answer is simpler. Do not run a parent agent that merges two sessions into one claim. Record two observations. Benjamin accepts one statement.

**F19. Seed §2.1, "Z3-verified" domain engine, "143+ rules up to 4,096 paths".** Alchemy's 1 December 2026 release note for `2.0.0-beta.88` says Verify proves a model's rules or finds a command sequence that breaks one, and that `Domain.verify` was removed in favour of building the layer. I did not re-count rules in this repository. **Do:** call Verify a check of the model under its assumptions. The pilot's proof is the T-17 tests, plus Verify if the aggregate is small enough to pass. The seed's path cap is a reason to keep the aggregate small, which the seed itself lists as a rabbit hole, then ignores in the goal map.

**F20. Package proposal and review, Alchemy pin versus Effect.** This worktree's root catalog pins `effect` at 4.2.1 (`package.json` line 140). `packages/infra/package.json` pins `@alchemy.run/domain` at `2.0.0-beta.88-bd9d55b`. The beta.88 note says Effect peers are `~4.1.7` and that each Effect minor is a deliberate upgrade. No `package.json` in the worktree depends on `@alchemy.run/ai`. `packages/knowledge/` does not exist. **Do:** write goal 1 against the installed Domain API (command input carries the id; there is no `target` argument). Do not repin Alchemy and do not add the AI or ontology packages in the pilot.

## 4. Lane research

### 4.1 What people actually run

The durable memory of a coding agent, as shipped by the tools themselves, is a file.

Claude Code's own documentation separates `CLAUDE.md`, which the person writes, from auto memory, which Claude writes. Auto memory is on by default in local sessions, at `<home>/.claude/projects/<project>/memory/`, one directory per git repository, shared by worktrees on that machine and not across machines. A session loads the first 200 lines or 25 KB of `MEMORY.md`. The docs call these files context, not enforcement. It is a personal notebook with a size cap: no team publication, no reviewer, and the next session gets whatever the model chose to keep.

A comparison checked against vendor docs on 12 November 2026 (kitquarry) reports Codex memories off by default, stored under `~/.codex/memories/`, with generation and use as separate switches, and Cursor's editor Memories removed starting in 2.1. Cursor's documented substitute is rules and `AGENTS.md`. Cursor Automations still keep a `MEMORIES.md`, and the same comparison warns that untrusted input can poison later runs. I did not open Cursor's or OpenAI's docs myself. Confidence on those two products is medium, and it rests on that secondary check plus a second write-up from 21 October 2026 that says the same thing about the removal.

Obsidian write-ups from September and November 2026 describe the same gate done by hand: a candidate queue, a weekly lint, and a graduation step a person flips before a note becomes a shared rule. Project-local notes without that gate are treated as truth by later sessions. One account lists four jobs that stay manual: capture, what to keep, what a session loads, and pruning when the code changes. I found no account in which a vector product had replaced `AGENTS.md` or `CLAUDE.md` for people shipping code. The products below are real. They mostly remember a chat user, not a repository.

**Graphiti and Zep.** Graphiti is the open-source temporal graph. Zep Cloud is the managed service its authors run on it. A Zep help page draws that line. A guide last tested in October 2026 lists Zep Flex at $125 a month and Flex Plus at $375. The same author's September 2026 notes say a reader one patch behind the writer returned empty results with no error, that each episode costs several model calls, that write tools should stay away from agents, and that raw episodes should live outside the graph so a later switch is a replay. A November 2026 review quotes the project: the reference MCP server is experimental, authentication is out of scope, and Kuzu is deprecated. If Benjamin has already accepted a sentence, an extraction pass only spends a model call and can change the wording. Invalidating old facts without deleting them is what the pilot wants, and an append-only event does it without the graph.

**Mem0, Letta, Cognee.** A September 2026 directory (secondary, and a memory-product site) says Mem0's open-source v3 path returns only ADD on `add()`, so conflicts accumulate, while the managed "Dream" pass marks memories superseded. It describes Letta as a harness: MemFS is a git-tracked Markdown tree, and adopting it means adopting Letta's loop. Cognee's `remember` / `recall` / `improve` / `forget` API is real in that write-up; bi-temporal conflict handling is described as enterprise-only, and the site says Cognee publishes no LongMemEval or LoCoMo number.

DISCERN's own table is a harsh reading of stock Mem0: on the synthetic ENT-310 set, Mem0's macro answer correctness is 0.112 and its false-decline on answerable questions is 0.867 (arXiv:2611.15729v1, Tables 1 and 2). That is one benchmark, synthetic sales dialogs, one configuration. It is still evidence that a widely named memory layer can refuse almost everything answerable while looking "safe" on abstention recall.

Independent-ish checks agree that conflict is the unsolved part. MemoryAgentBench is cited by a October 2026 methods note as scoring Mem0 at 2.0 on a multi-hop conflict test, with other methods between 1.0 and 7.0. MemConflict (arXiv:2605.20926, 20 May 2026) evaluates six memory systems and reports that answer correctness often diverges from whether the right memory was retrieved. I opened the abstract, not the tables.

**Glean, Notion, Linear.** These are company search and work tools. October 2026 comparisons describe Notion AI as agents inside a workspace that already holds the documents, and Glean as permission-aware search across many connectors, with no public price. A May 2026 review puts Glean near $40–50 per seat per month and a 60–90 day setup, and says the deployment unlock is that retrieval inherits source ACLs. Linear's AI, in an August 2026 roundup, is summaries, triage, and release notes inside the tracker; a December 2026 note says Linear Agent and MCP access are included on paid plans and that the cloud coding agent spends credits. None is a proposal queue for claims about a repository. The lesson worth taking is Glean's: an answer may cite only what the asker could already open. One scope check does that.

**Newer systems that do not change the recommendation.** Hindsight is a 2026 ACL demonstration cited by MemDev-Bench. Supermemory and Claude-Mem are MemDev-Bench systems; Claude-Mem is the least harmful of the five on improvement tasks and still harms 4.8–6.8% of them. ChronoMem (arXiv:2607.27773) versions a conversational memory snapshot inside Google's Agent Development Kit. None replaces a human gate on a shared statement about a repository.

### 4.2 Who shipped proposal-then-publish, and what happens to the queue

Several 2026 projects ship the gate. The public record is the product description, not a year of operations.

Hive is an MVP: a chat correction becomes a proposed fact, team facts wait for a curator, private notes skip review, and a replacement keeps history. Erkle's guide, checked 13 November 2026, rejects secrets, holds near-duplicates, hides a proposal from other agents until a maintainer approves, and keeps the approved text in search while an edit waits. A stale edit is refused with the current text. TeamBrain puts the gate on a pull request: Markdown memories, a local MCP, a distiller that opens a PR, a person who merges. Attest approves a note only with no counter-evidence and either hard evidence or two kinds of soft evidence. Uncertain notes stay out of MCP recall. The MCP server exposes no approval tool. Approver names are checked strings, not signatures.

MemoSync (arXiv:2611.24165, 18 November 2026) is the one controlled study I found of a person reviewing agent memory. A formative study of 12 developers, then a between-subjects study of 132, then a week with 9 developers. The abstract says MemoSync participants had higher task performance and higher memory alignment than two baselines, that the alignment came mainly from seeing what the agent stored, and that the extra review actions did not raise reported workload. A week and nine people is not a team rollout. It is evidence that a visible candidate list can be used, for a week, without people saying it felt heavier.

What I did not find is a public post-mortem of a review queue that filled up and was abandoned. The failure mode is still the one to design for, because the adjacent evidence is strong. MemDev-Bench's harm is an agent reusing a stored experience without asking whether it still applies. VibeMemBench's retrieval layer fails to surface the experience that a frozen injection would have used. Claude's auto memory writes without a reviewer and loads a prefix every session. Cursor's removal of the Memories screen, if the forum account holds, is a vendor walking away from unreviewed notes. Erkle's own guide has a usage view whose purpose is to archive memories agents never retrieve, which is an admission that the store accumulates dead weight.

For one person, the queue is the whole product. If accepting a proposal takes longer than re-reading the diff, he will stop, and the agents will keep proposing into a pile that later sessions might still be tempted to read. The design that survives that is: unaccepted proposals are invisible to agents; the queue shows a diff against the current publication; accept is one action; a claim carries the revision it was checked against; a later commit marks it unchecked rather than silently still true.

### 4.3 Event-sourced and bitemporal stores in production

The pilot needs two questions: what was true of the work item on a date, and what the authority had recorded by a date. That is valid time and transaction time. It is a solved data-model idea. The production question is who pays to operate it.

XTDB's case studies are the cleanest primary accounts I opened. FoundryOS uses valid time and system time so a compliance question is a query rather than a shadow audit table. A state-owned energy retailer's virtual-power-plant platform uses XTDB because telemetry arrives late and a dispatch must be replayable as of the decision; the team had looked at Kafka event sourcing and wanted a thin application. XTDB 2.2.0's notes say client sites asked for garbage collection of compacted files, a shorter default block flush because the old four-hour interval bounded replay and WAL retention, and a node that refuses to start if its log is behind its storage. The same release can mirror Postgres or Kafka instead of replacing them. A July 2025 independent trial against New Zealand energy offers is the regret side: about 270,000 unbatched inserts took over an hour, and the author, who says his company has used bitemporal models for twenty years, calls the automatic columns nice and not decisive, and the error messages misleading. One trial is not an abandonment. It is a sharp edge on a specialised engine.

TGMS, the author's own engine, published an August 2026 note: at zero corrections a full store and a current-only store were within noise; at 0.01% corrections most scans were 33–47% slower; at ten million events and 0.1% corrections an interval join was 4.0× slower; one-event commits were about 95 per second against about 45,000 at batch 1,000. A September 2026 Utopia blog calls a 2× storage cost conceptual and says its large-document numbers are not in production. I treat both as shape, not as a bill for this repository.

Embedding every version and filtering after approximate search is how old versions crowd out the valid one (Davidson's eight examples; Graphiti's own write path). PULSE then scores Graphiti at 18.3 F1 against ReAct at 31.4 and an explicit state oracle at 78.1. The pulse should read a resolved fact.

A few publications a day do not need Neo4j, FalkorDB, XTDB, or a lake. An append-only Domain log with `effectiveFrom`, `effectiveTo`, `recordedAt`, and a superseded-by link answers both time questions. A second index waits on a measured miss.

### 4.4 Alchemy Domain, Alchemy AI, and pull request 3873

The pin in this worktree is `2.0.0-beta.88-bd9d55b` (`packages/infra/package.json`). The 1 December 2026 note describes that beta as 261 pull requests. `@alchemy.run/ai` is new: a process is prose that names tools, models, and Domain commands, and it runs on Pi or OpenCode, on Cloudflare, Rivet, or Effect Cluster. A tool may use only the bindings it was given. Verify checks a model. `Domain.Decision` spans aggregates. `Domain.Sealed` is crypto-shredding. Breaking changes that touch goal 1: a command has no `target` (the id is in the input, named with `keyOf`); middleware runs in listed order, the reverse of before; `Domain.verify` is removed in favour of building the layer; a reused command id with different input fails as `CommandIdReused`. Effect peers for that beta are stated as `~4.1.7`. This catalog is already on Effect 4.2.1. Goal 1 uses the installed Domain and Effect, and is not the Alchemy upgrade.

The local-first guide says offline intents queue for a server that still decides. A device that records facts on its own, and a merge where every device accepts writes, are not included. A disconnected agent can queue `SubmitProposal`. It cannot publish.

Pull request 3873, by sam-goodwin, was open and draft when fetched: created 29 November 2026, updated 7 December 2026, +16,353 −107 in 133 files. His description: a Domain model says what happened; an ontology says what it means; classes and properties are defined once over aggregates and events; a facts projection backfills; expressions are closed-world; stores named include memory, SQL (Postgres, MySQL, SQLite, D1, Durable Object SQLite), Spanner, a lake, and warehouses. The body still shows an `AI.Process` mention helper. I did not read the diff or see a merge. It is a draft of a platform. A later SQL view of accepted claims could use it. Goal 1 should not. The review's advice holds: typed Domain now, an isolated expected-results branch if the ontology is evaluated later, no unconditional repin.

`@alchemy.run/ai` is not in any `package.json` here. I did not re-open Anthropic's Dreams docs. Dreaming stays off the pilot either way.

### 4.5 Papers: what exists, and what the documents claim

Every arXiv id below resolved to a real paper when I opened it. None of the ids in the seed's bibliography or the review's reference list was missing. The failures are overclaim, mis-attached numbers, and treating a workshop result as an invariant.

| id | What I opened | Does it say what the documents claim? |
| --- | --- | --- |
| 2603.27116 | Full text via alphaXiv, "The Price of Meaning", Barman et al., Sentra and MIT, 28 Mar 2026. Code URL in the paper: github.com/Dynamis-Labs/no-escape. I did not clone it. | The class, the axioms, power-law forgetting in the geometric systems, DRM false alarms, the BM25 escape, and the attention cliff as a competitor-count phase change are in the paper. "Every semantic memory system" in the title is wider than Theorem 7. The seed's AND, the BGE dimension row, the seven-theorem count, and the token-budget reading are not. |
| 2610.27524 | MemDev-Bench, Chen et al., Southeast University and MemoraX, 20 Oct 2026. 555 base tasks, 4,869 historical tasks, 22 repositories. Main tables are one agent-model configuration. | The PRD is right that it motivates counting rescues and regressions. It does not motivate "memory helps, so build memory". Harm is the result. Full raw trajectories cut steps; compressed memories often drop the process detail that saved the steps. Limitation in the paper: the reported tables are the SWE-bench Verified subset, one agent configuration. |
| 2609.23570 | VibeMemBench, Fan et al., SIAT and Alibaba, 20 Sep 2026. 111 targets, 90 repositories, 3,634 trajectories. | The review's "11 of 12 at or below memory-off" matches the abstract's "fail to exceed". The selection rule makes this a best case for memory: every target was kept because injected experience helped the reference solver. Direct injection of that frozen experience raised resolution by 1.1 to 4.5 points on four of five transfer solvers and lowered steps on all five. The systems did not deliver it. I did not extract the per-cell table. |
| 2611.15729 | DISCERN, Ahuja et al., Amazon, NeurIPS 2026 TTCL workshop, 11 Nov 2026. | The seed's headline numbers match the abstract and Tables 1–2: ENT-310 macro 0.861 vs 0.806, entity resolution 0.800 vs at most 0.40, abstention F1 0.924, false-decline 0.029, LoCoMo 0.663 vs 0.638, tools-off 0.33 to 0.89 in the ablation. Entity resolution is n = 15. The corpus is synthetic and was generated with Claude Opus 4.8, which is also a judge; the paper says the lead holds under each judge alone. "Preserve at write, resolve at read" is the principle. It is not a production deployment. |
| 2608.29606 | Agent Zero Memory, Zhu and Wu, Zero Labs, 30 Aug 2026. | 95.60% LongMemEval and 93.60% LoCoMo, +0.73 and +1.10 over the strongest prior system, 3.4 point spread across eight backbones at about 30× cost range. Citation lock is in the abstract: cite only evidence the reader opened, otherwise abstain. The seed's named margins versus Mastra, Zep, Mem0, and ByteRover are consistent with the +0.73 (95.60 − 94.87) but I did not re-read that comparison table. Empty citation sets and negated sentences are the review's objection, and the abstract does not answer them. |
| 2608.08055 | SodaMem, Wan, Wu, Lyu, Peking University, 8 Aug 2026. | See F5. Span constraint, three time axes, and the edge names match the abstract. The cost comparison is a compiled table, not one harness, and the judge is the reader model. |
| 2609.10263 | RD-Forget, Yuhang Li and Yuchen Li, Beihang and ECNU, 9 Sep 2026. | The abstract supports "keep the archive, suppress superseded same-slot values on current questions, restore them for historical questions". The seed's "+11 to +26" and the ablation drops were not on the abstract page I opened. **Unverified** as numbers. The mechanism is enough, and the pilot can do it with a superseded link and a `knownAt` argument, without a rate-distortion packer. |
| 2607.26520 | Niksarli and Baheti, Davidson College, 29 Jul 2026. Neo4j, Titan embeddings, 60 of 500 LongMemEval questions. | See F13. It is a student-scale prototype. Current-state R@10 overall is 46.7%. The dual-index idea is real. The sample behind the dilution claim is eight questions. |
| 2611.41223 | Olympia summit statement, Tzitzikas, Ntarmos, and many others, FORTH and Huawei among them, November 2026. | It is a joint position paper from a 4–5 November 2026 summit, not an experiment. Eleven principles, memory as a decision problem, negative knowledge, PROV-O, and assurance tiers are in the abstract and the opening. It does not validate an implementation. The review says this. The seed lists it as an anchor architecture. |
| 2611.28374 | PULSE, Ding, Ai, Davies, Counts, Washington and Microsoft, 20 Nov 2026. | See F14. 1,573 questions, 30 synthetic products. Graph and memory structure did not beat a ReAct retriever. Explicit state still helped after gold evidence was supplied. |
| 2410.10813 | Cited by DISCERN as LongMemEval, ICLR 2025. I did not re-open the PDF. | The id is the one DISCERN and the review use. Existence is corroborated by those citations. I did not check the review's other uses of it. |
| 2607.27773 | ChronoMem, Su et al. | Versioned rollback for conversational memory in Google's ADK. The seed's one-line description matches. Not a team review queue. |
| 2610.35966 | EMMA, Niu et al., UCSD and Amazon. | Structured episodic memory of a multi-agent workflow configuration, not a fact store. The seed's "track during exploration" label is fair. It is not a pilot component. |
| 2609.38353 | TAGGRAPH, Chen, Liang, Xie, UCSD. | On their LongMemEval-S setup, BM25 (0.867 MRR) and a raw-input reference (0.880) beat the best graph configuration (0.844). A direct warning against assuming a graph retrieval layer wins. |
| 2611.26427 | MemFolder, Liu et al., 19 Nov 2026. | Exists. I read the title and the opening only. The seed does not rest a design rule on it. |
| 2610.23598 | TIDER, Sheng et al., Tsinghua. | Exists. Temporal windows before semantic retrieval, reported gains on LifeBench and LoCoMo. Another conversational benchmark. Not a reason to add a learned time localizer to the pilot. |
| 2612.07506 | KM / Kobayashi-MaRust, Hoehndorf, KAUST. | See F16. |
| 2612.09958 | gTrex, Gun and Liang, Carnegie Mellon. | See F17. |
| 2611.22245 | Zhang et al., multi-agent memory inconsistency. | See F18. |

The paper's own design section says a BM25-plus-dense hybrid does not escape the theorem: it routes between a system that forgets and one that does not generalise. The nearer recommendation is an exact record or a verifier. The pilot can decline semantic recall until a measured miss says a lookup on accepted claims is not enough.

## 5. The design I would build

The documents' destination is a knowledge operating system. The field says the operating system is how memory goes wrong, and the publication is how a team stays honest. I would build the publication, and leave the operating system as later gates written down so they are not quietly rebuilt inside goal 1.

Three differences from the documents:

1. The store of record is the publication log, not a raw-evidence lake. Evidence the team may see is a pointer to a record this repository already keeps (a scrubbed capture, a pull request, a decision file) plus the excerpt the proposal actually releases. Plane 0, as the seed draws it, is a second capture system.
2. There is no retrieval layer in the first three goals. A session asks `ListOpenBlockers` or `GetWorkItemHistory` by id and time. Keyword search is a later gate, and only over accepted text. Embeddings are a gate after that, and only if the keyword miss rate is measured.
3. Personal tool memory stays personal. Claude auto memory, Codex memories, and Cursor rules are not ingested. Syncing them in would launder unreviewed notes into the queue, or worse, into other sessions without the queue.

```mermaid
flowchart LR
  session[Agent session] -->|SubmitProposal| queue[Pending, invisible to other sessions]
  benjamin[Benjamin] -->|Accept or Reject| queue
  queue -->|AcceptProposal| log[Publication log]
  log --> read[ListOpenBlockers and history]
  read --> next[A later session that asks]
  log --> unchecked[Unchecked when the named revision moves]
```

Sketch, not a checked schema. Names follow the proposal. I would add observation and revision-checked fields the proposal omits.

```ts
// UNCHECKED SKETCH. Not compiled. Not an Effect Schema in the repo.
// Times are UTC instants. Effective bounds are dates for the T-17 fixture
// and instants in the type, so a later case can be finer without a migration of meaning.

ProposalId
PublicationId
WorkItemId          // a goal, a pull request, or a ticket key this repo already has
ScopeId             // one team scope in the pilot: this repository
PrincipalId         // a person
SessionRef          // an agent session, never a principal
EvidenceRef         // pointer plus the released excerpt's digest
CommandId

ProposalSubmitted
  proposalId, workItemId, scopeId, commandId
  statement            // the exact words the reviewer will see
  effectiveFrom, effectiveTo
  evidence: ReadonlyArray<EvidenceRef>
  basePublicationRevision   // the head the proposer read, or none
  submittedBy: SessionRef
  onBehalfOf: PrincipalId   // the person the session acts for
  observations: number      // how many sessions folded into this proposal

ProposalAccepted
  proposalId, publicationId, revision
  acceptedBy: PrincipalId
  recordedAt

ProposalRejected
  proposalId, rejectedBy: PrincipalId, reason, recordedAt

PublicationVersionPublished
  publicationId, revision, proposalId
  statement, effectiveFrom, effectiveTo
  evidence
  recordedAt
  checkedAgainstRevision    // commit or work-item revision the statement was about

PublicationWithdrawn
  publicationId, revision, withdrawnBy: PrincipalId, recordedAt
  // ordinary reads, including historical questions, omit it
  // a separate audit read, not in the pilot MCP, can still see the tombstone

ObservationRecorded
  proposalId or publicationId
  sessionRef
  recordedAt
  // does not change the statement
```

Reads, still a sketch:

- `ListOpenBlockers(scope, knownAt)` returns publications whose effective interval covers `knownAt`, whose record time is at or before `knownAt`, that have no later published version recorded by `knownAt`, and that are not withdrawn. Count distinct work items.
- `GetWorkItemHistory(workItem, effectiveAt, knownAt)` returns the version that was the recorded head for that effective instant as of `knownAt`.
- `OpenEvidence` rechecks that the caller may see the excerpt. The private session id is not an evidence ref the team read can open.
- A publication whose `checkedAgainstRevision` is behind the work item's current revision is returned with `unchecked: true`. It still counts as blocked if that is what it says. The pulse shows the mark. Nothing auto-clears it.

T-17 on this sketch: a session submits "blocked" effective 1 December, evidence a shareable excerpt. Benjamin accepts. `recordedAt` is 1 December. On 3 December a session submits "cleared" effective 2 December, `basePublicationRevision` the blocked head. Benjamin accepts. A read of effective 2 December with `knownAt` at the end of 2 December still returns blocked, because the cleared version was recorded on 3 December. The same effective instant with `knownAt` at the end of 3 December returns cleared. Withdrawal is not used.

What would change my mind: a week of real sessions whose misses are all unseen sources, which would justify a capture inbox and still not embeddings; a named second person, which makes P-09 real; or a keyword miss list on accepted claims, which is the gate for a current-state vector index.

## 6. Build and vendor before the core, and the test-first order

Vendor or reuse, before writing new machinery:

| Already here | Use |
| --- | --- |
| `@alchemy.run/domain` at `2.0.0-beta.88-bd9d55b` | The aggregate, the commands, `CommandIdReused`, and a `Decision` only if accept must commit the proposal and the publication in one step. Follow the installed shape: id inside the input, `keyOf` on the aggregate. |
| Effect 4.2.1, the catalog pin | Schema first, as the repository's schema rules require. |
| `packages/catalog/domain` | The pattern for rules that do not know SQL or HTTP. The proposal already points at it. |
| `goals/agent-briefings` | Leave it. Reads of accepted claims go through the new surface. |
| `goals/agent-record` and the document graph | Evidence pointers, when a proposal cites a scrubbed capture or a decision file. Do not copy the capture into the knowledge package. |
| The four decisions of 9 December | The scope of goals 1–3. |

Do not vendor in the pilot:

| Tempting | Why it waits |
| --- | --- |
| `@alchemy.run/ontology` from PR 3873 | Draft, unmerged, a platform. A SQL view of accepted publications is a projection after the log is proven. |
| `@alchemy.run/ai` | Not installed. Dreaming publishes unreviewed text. MemDev's harm is that pattern. |
| Graphiti or Zep | LLM extraction on write, a graph to operate, and a worse project-state score than a plain retriever on PULSE. The human gate they need is the product itself. |
| Mem0, Cognee, Letta | A chat-memory layer or a different harness. Letta in particular replaces the agent loop. |
| HermiT, KM, Oxigraph, a PROV-O package | No interchange consumer is named. The review's own rule is to add a construct when a consumer or a failing question requires it. |
| Trail-Code, opensrc, a code graph | Useful later for "does this claim still match the tree". The pilot can store a commit id and mark the claim unchecked when the ref moves, without a second indexer. |
| Obsidian | The decision already ranks it behind the app. Plaintext export makes revocation a promise you cannot keep. The review says this. |

Test-first order inside goal 1, each red, then green, in hosted CI:

1. Decode a proposal. Missing evidence, empty statement, and an evidence ref that is only a private session id fail.
2. Fold `ProposalSubmitted`. A second delivery of the same command id returns the same receipt and does not add a row.
3. The same command id with different bytes fails with the installed reused-command error.
4. `AcceptProposal` by a session principal fails. `AcceptProposal` by the person principal, against the expected proposal revision and the expected publication head, emits accepted and published together.
5. A second accept against the stale head fails, even if the proposal is still pending.
6. History reads for T-17, both cutoffs, in UTC, whole days as the fixture states them.
7. A second `ObservationRecorded` does not change `ListOpenBlockers`'s count.
8. `PublicationWithdrawn` removes the item from both the current read and the historical read. A correction does not.
9. A publication whose checked revision is behind the fixture's "current" revision is listed with `unchecked`, and the blocked count still includes it until a correction is accepted.
10. If Verify runs on this model, it runs in the same CI. If the path cap bites, shrink the aggregate. Do not raise the cap as part of the pilot.

Goal 2 tests the same commands through the CLI and the MCP, including the refusal when the caller is an agent identity. Goal 3 tests that the screen and the MCP agree. I would not put a search box in goal 3.

## 7. Claims

1. arXiv:2603.27116v1 is "The Price of Meaning", Barman, Starenky, Bodnar, Narasimhan, and Gopinath, Sentra and MIT, 28 March 2026. High. https://arxiv.org/abs/2603.27116
2. Theorem 7 of that paper allows an external symbolic verifier or an exact episodic record as separate ways out of the kernel-threshold class. High. Same paper, Theorem 7.
3. The paper's attention result is a competitor-count cliff, with the text and a figure caption giving different n0 values near 120 and near 98. High. Same paper, page 6 and Figure 2.
4. The 158 / 10.6 / 16 effective-dimension triple in the paper is reported for the predecessor HIDE setup, while a BGE-large padding experiment in the same paper leaves effective dimension at 124. High. Same paper, pages 2 and 9.
5. arXiv:2610.27524v1 is MemDev-Bench, 20 October 2026, 555 base tasks and 4,869 historical tasks. High. https://arxiv.org/abs/2610.27524
6. On MemDev-Bench improvement tasks, no-memory resolved 35.3%, and the best reported memory system in the main table reached 42.6%, with harm between 4.8% and 9.9%. High. Same paper, Table 2.
7. On MemDev-Bench preservation tasks, where no-memory resolved 94.0%, the paper says average harm exceeded rescue under noisy and repo history. High. Same paper, section 4.1.
8. MemDev-Bench's main evaluation is one agent-model configuration on the SWE-bench Verified subset. High. Same paper, limitations.
9. arXiv:2609.23570v1 is VibeMemBench, 20 September 2026, 111 targets kept because injected experience helped a reference solver. High. https://arxiv.org/abs/2609.23570
10. VibeMemBench reports that eleven of twelve memory-system and solver pairings failed to exceed matched memory-off, while frozen injection of the known-useful experience raised resolution on four of five transfer solvers. High. Same paper, abstract.
11. arXiv:2611.15729v1 is DISCERN, Amazon, 11 November 2026, a NeurIPS 2026 workshop paper, evaluated on synthetic ENT-310 and on LoCoMo. High. https://arxiv.org/abs/2611.15729
12. DISCERN reports ENT-310 macro correctness 0.861 against 0.806, entity resolution 0.800 against at most 0.40, and abstention F1 0.924, with entity resolution n = 15. High. Same paper, Tables 1 and 9.
13. On that benchmark, stock Mem0's macro correctness is 0.112 and its false-decline on answerable questions is 0.867. High. Same paper, Tables 1 and 2.
14. arXiv:2608.29606 is Agent Zero Memory, Zero Labs, 30 August 2026, reporting 95.60% on LongMemEval and 93.60% on LoCoMo under a citation lock. High. https://arxiv.org/abs/2608.29606
15. arXiv:2608.08055v1 is SodaMem, 8 August 2026, 464/500 best of three on LongMemEval-S, mean cost $0.00161 at about 18.3k tokens, self-graded, ingest and judging excluded. High. https://arxiv.org/abs/2608.08055
16. arXiv:2609.10263 is RD-Forget, 9 September 2026, and its abstract describes retaining an archive while suppressing superseded slot values for current questions. High for the mechanism. The seed's ablation point ranges are unverified in this run. https://arxiv.org/abs/2609.10263
17. arXiv:2607.26520v1 is a Davidson College Neo4j prototype, 29 July 2026, and the 62.5% to 37.5% drop is 5/8 versus 3/8 on temporal-reasoning items. High. https://arxiv.org/abs/2607.26520
18. arXiv:2611.41223 is a November 2026 summit position paper, not an experimental system. High. https://arxiv.org/abs/2611.41223
19. arXiv:2611.28374v1 is PULSE, 20 November 2026, 1,573 questions over 30 synthetic products, with state-oracle F1 78.1, citation-oracle 66.9, ReAct 31.4, and Graphiti 18.3, and the state gap positive on all 30 products. High. https://arxiv.org/abs/2611.28374
20. TAGGRAPH (arXiv:2609.38353) reports BM25 above its best graph configuration on LongMemEval-S MRR in that paper's setup. High. https://arxiv.org/abs/2609.38353
21. ChronoMem (2607.27773), EMMA (2610.35966), MemFolder (2611.26427), TIDER (2610.23598), KM (2612.07506), gTrex (2612.09958), and the multi-agent conflict paper (2611.22245) all exist. High. The corresponding abs pages.
22. KM's abstract says coding agents overstated proofs while building the reasoner. High. https://arxiv.org/abs/2612.07506
23. The conflict-handoff paper reports detection falling from 16.2% to 13.2% when delegation is required, while retrieval of both claims rises. High. https://arxiv.org/abs/2611.22245
24. Claude Code auto memory is on by default for local sessions, machine-local, and a session loads the first 200 lines or 25 KB of `MEMORY.md`. High. https://code.claude.com/docs/en/memory
25. A 12 November 2026 secondary comparison says Codex memories default off and that Cursor removed editor Memories in 2.1. Medium. I did not open the vendor pages. https://kitquarry.com/articles/claude-code-cursor-codex-memory
26. Graphiti's reference MCP server is documented by reviewers quoting the project as experimental, with authentication out of scope. Medium, because I read the reviews and a Docker README snippet, not the full upstream README in this run. https://hindsight.ai/articles/graphiti-review and https://github.com/getzep/graphiti/blob/main/mcp_server/docker/README.md
27. A practitioner who runs Graphiti reports empty results when the reader is one patch behind the writer, and recommends keeping write tools away from agents. Medium. https://renezander.com/guides/graphiti-in-production/
28. Zep's own help page treats Zep Cloud as the managed service and Graphiti as the self-hosted engine. High for the distinction. https://help.getzep.com/zep-vs-graphiti.md
29. The same practitioner's October 2026 price table lists Zep Flex at $125 a month and Flex Plus at $375. Medium. https://renezander.com/guides/zep-vs-graphiti/
30. A September 2026 directory says Mem0 open-source v3 `add()` returns only ADD events. Medium. It is a secondary source. https://mnemoverse.com/docs/library/ai-memory-solutions-2026-q3
31. Hive, Erkle, TeamBrain, and Attest each describe a human gate before shared agent memory is visible to other agents. High for what the projects claim. I did not operate them. https://github.com/bennybrau/hive , https://erkle.ai/guides/review-agent-memory , https://teambrain-site.netlify.app/white-paper , https://github.com/tonglynn/attest-agent-memory
32. MemoSync's abstract reports a 132-person study and a nine-person week in which review actions did not raise reported workload. High for the abstract. https://arxiv.org/abs/2611.24165
33. I found no public post-mortem of an abandoned agent-memory review queue. The absence is the claim. Low as evidence of absence.
34. XTDB case studies describe production bitemporal use for identity compliance and for a live virtual power plant where late telemetry must not rewrite the decision-time record. High for the vendor's account. https://xtdb.com/case-studies/foundry-os and https://www.xtdb.com/case-studies/energy-vpp
35. XTDB 2.2.0 release notes say client production feedback drove garbage collection and a shorter default block flush because the interval bounds replay and WAL retention. High. https://github.com/xtdb/xtdb/releases/tag/v2.2.0
36. An independent July 2025 trial of XTDB 2 reports a slow unbatched load and poor error messages, from an author who already runs bitemporal models. Medium. One trial. https://www.jvm-energy-software.com/post/xtdb-for-nz-energy-offers
37. TGMS's August 2026 note reports no measurable overhead at zero corrections and a 4.0× slower interval join at ten million events with 0.1% corrections, on the author's engine. Medium. https://zxf-work.github.io/tgms/blog/what-remembering-costs.html
38. Alchemy `2.0.0-beta.88` introduces `@alchemy.run/ai` and Verify, removes command `target` in favour of an id in the input, and states Effect peers at about 4.1.7. High. https://alchemy.run/blog/2026-12-01-beta-88/
39. Alchemy's local-first guide says offline intents are queued for a server that still decides, and that a multi-writer device-authoritative merge is not part of Domain. High. https://alchemy.run/domain/local-first/
40. Pull request alchemy-run/alchemy #3873 was open, draft, by sam-goodwin, +16,353 −107 in 133 files, updated 7 December 2026, describing `@alchemy.run/ontology` over a Domain model. High. https://github.com/alchemy-run/alchemy/pull/3873
41. This worktree pins `effect` at 4.2.1 and `@alchemy.run/domain` at `2.0.0-beta.88-bd9d55b`, and no package.json depends on `@alchemy.run/ai`. High. `package.json` line 140 and `packages/infra/package.json` lines 38–45.
42. `packages/knowledge/` is absent in this worktree, and the briefings spec defines a read-only MCP. High. Glob of `packages/knowledge/**` returned nothing. `goals/agent-briefings/SPEC.md` line 4.
43. Benjamin's four decisions of 9 December 2026 set whole-design-pilot-first, people as him and his agents, a new app `apps/knowledge` after a tested CLI and MCP, and primitives in the first goal after the brief. High. The four files under `explorations/federated-knowledge/decisions/`.
44. Glean and Notion AI, as described in October 2026 comparisons, are permission-aware search over company documents, not a reviewed claim log for a coding agent. Medium. Secondary comparisons. https://gildhq.com/comparisons/notion-ai-vs-glean
45. LongMemEval's arXiv id 2410.10813 is the id DISCERN cites for that benchmark. Medium. I did not open 2410.10813 itself.

## 8. Needs Benjamin

**Question 1. When you type a claim yourself, is it still a proposal you accept?**

- **Two steps, even for you (recommended).** You and every agent share one command path. The log always has a proposer and an accepter. A mis-click is a rejected or unaccepted proposal, not a published fact. The cost is one extra confirmation on the few claims you type.
- **A direct publish for your principal only.** Faster for notes you already believe. Agents still propose. The cost is a second command whose tests must prove it cannot be called by a session, and a screen that must not offer it by habit.
- **Git is the only gate.** Accepted claims are files you merge. No review app in goal 3. The cost is giving up the decision you already made that the app is `apps/knowledge`, unless you reverse it.
- **Auto-accept a named low-risk class.** I would not. MemDev's harm is largest when the system treats yesterday's note as still applicable. There is no low-risk class until you have seen your own regressions.

**Question 2. Does the next agent session receive accepted claims automatically?**

- **Only when the session asks, by work item or by an explicit read (recommended).** Unaccepted proposals are never returned. This matches MemDev's finding that reuse without a fresh look causes the regressions, and it keeps the briefings server unchanged.
- **A short list of accepted blockers for this repository, injected at session start, each with its unchecked mark.** Smaller chance a session misses a blocker you care about. The cost is a standing prompt tax and a standing risk of stale procedures, which is the VibeMem failure mode.
- **Inject nothing until goal 3 has been used for a week.** The queue is for you. Agents keep working as they do now. The cost is that the pilot does not change agent behaviour until you decide the queue is worth injecting.
- **Inject accepted claims and pending proposals.** Pending text would leak into sessions that did not propose it, which breaks the review gate. I list it only to reject it.

## 9. What I could not do

X search was not available. No X namespace was offered among the tools, so I cannot report what practitioners posted on X in December 2026.

I did not clone paper repositories or rerun benchmarks. Author-reported scores are labelled as such.

I did not open the full PDF body of RD-Forget, so the seed's ablation ranges stay unverified. I did not extract VibeMemBench's twelve cells one by one. I did not re-open LongMemEval's own PDF. The SodaMem median accuracy of 90.6% cited by the review was not on the abstract page I saw.

I did not read the diff of alchemy pull request 3873 or commit `62821d8`. The public description still contains the Mention helper. Whether that helper exists at the commit is unchecked.

`node_modules/@alchemy.run/` was not present to read. Pins are from `package.json` files.

I did not run Graphiti, Zep, Mem0, Letta, Cognee, Hive, Erkle, or Attest. Behaviour I attribute to them is from their docs or from write-ups I opened.

I did not open Cursor's or OpenAI's documentation, nor Anthropic's Dreams documentation. Claude's memory page I did open.

This lane did not edit the repository, did not run checks, and did not start a background research job.

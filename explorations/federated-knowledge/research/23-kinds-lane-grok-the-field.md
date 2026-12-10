---
type: Research
title: "Lane 23: how many kinds of knowledge, and how strict each is"
description: "How the literature and shipped systems divide knowledge, and which split the evidence supports."
---

# Lane 23: how many kinds of knowledge, and how strict each is

Read on 9 December 2026 for the open question in
[which kinds the design names](../decisions/2026-12-10-which-kinds-of-knowledge-the-design-names.md).
The settled design, which this lane does not reopen, is in
[the spine](../design/00-spine.md), [the brief](../BRIEF.md), and
[the pilot decision](../decisions/2026-12-10-the-pilot-builds-claims-and-designs-the-other-kinds.md):
the pilot builds claims of record, and the freer kinds are designed now and built later.
[Lane 10](10-peer-lane-astra-agent-memory-and-lifecycle.md) already compared eighteen
memory systems against the pilot's signing rules.
[Lane 19](19-files-lane-grok-tools-against-bash-evidence.md) already measured
retrieval cost. This lane does not repeat those tables. It asks how many kinds
a shared store should name, and how strict each kind is.

Primary pages and papers were opened in this session. A number below is one
read in the cited source. Where a figure was only in an earlier lane, it is
not restated.

## Verdict

Name three strictness regimes, not the cognitive four, and not one regime
for everything that is not a claim.

The field agrees on three separations. A raw episode is not the extracted
fact. A note the agent keeps for itself is not an instruction other agents
load every session. Neither of those is an answer other people will rely on.
Scope (whose it is, who may read it) is an axis beside kind, in Claude Code,
Codex, Mem0, LangMem, Google Memory Bank, and Copilot Studio.

The field does not agree on a count. Papers still recite working, episodic,
semantic, and procedural memory, and two surveys from 2025 and 2026 cut the
same literature differently. Products mostly ship "a log, plus facts taken
from it, plus a file the person wrote." Almost none of them put a person
between a write and the next read, except by a separate store the caller
may refuse, a read-only mount, or an instruction file the person owns.

No source opened here measures free-write memory against person-gated memory
on accuracy, staleness, contamination, and token cost together. What is
measured is that a write which later gets retrieved will keep affecting
later sessions, including a poisoned one, and that a four-network memory
can beat stuffing the transcript into the window. Those are different claims.

For this packet the three regimes are:

1. **Private memory.** The session's scratch and the agent's own notes.
   The writer is the session. Versions and rollback. Not loaded into
   anyone else's session. Not an answer about a work item.
2. **Guidance.** Text other sessions load in order to behave: a project
   instruction, a team rule, a shared policy. A person writes it, or
   accepts it before others rely on it. History in the file's versions.
3. **Claims of record.** Already designed. A proposal, then a ruling.
   Bitemporal versions. The only answer to whether a step is blocked.

The pilot still builds only the third, as already decided. The first two
are named so the model leaves room for them.

## Taxonomies

"Measured" means this lane read a result in the source. "No" means the
source is a design, a survey, or a product page without a strictness
comparison. Retrieval benchmarks are marked as retrieval, not as a test
of a gate.

| Source | Date | Kinds | Who writes | Gate | Measured |
| --- | --- | --- | --- | --- | --- |
| CoALA, arXiv:2309.02427, HTML v3 | arXiv id Sep 2023 | Working; episodic; semantic; procedural (weights and code) | Designer must initialize procedural code. Learning actions write the others. Procedural writes called riskier than episodic or semantic writes. | None stated | No. A framework. |
| Generative Agents, arXiv:2304.03442 | Published 2023-04-07 | Experience record; reflections synthesized from it; plans | The agent | Reflection is automatic | Ablation: observation, planning, and reflection each matter for believability. Not a write-gate study. Scores not in the abstract read here. |
| MemGPT, arXiv:2310.08560 | Published 2023-10-12 | Fast context and slower tiers, moved like an operating system | The model, via interrupts | None in the abstract | Document analysis and multi-session chat. The abstract does not name core, archival, and recall. |
| Zhang et al., arXiv:2404.13501 | Published 2024-04-21 | Not named in the abstract read here. A 2026 survey says this paper organizes write, manage, and read. | Not in the abstract | Not in the abstract | Survey |
| Hu et al., Memory in the Age of AI Agents, arXiv:2512.13564 | Published 2025-12-15, updated 2026-01-13 | Forms: token, parametric, latent. Functions: factual, experiential, working. | Not a system | Not a system | Survey. Says long-term versus short-term is not enough. |
| A Survey of Agent Memory in the Second Half, arXiv:2602.06052, HTML v4 excerpt | arXiv id Feb 2026 | Sensory, working, episodic, semantic, procedural. Also user-centric versus agent-centric subject. | Not a system | Not a system | Survey. Excerpt read, not the whole PDF. |
| Memory for Autonomous LLM Agents, arXiv:2603.07670, HTML v1 excerpt | arXiv id Mar 2026 | Working, episodic, semantic, procedural, described as one stack. Episodic corrections can consolidate into a semantic preference. | Not a system | Consolidation described, not gated by a person | Survey. Excerpt read. |
| Hindsight, arXiv:2512.12818v1 | 14 Dec 2025 | World, experience, opinion (text, confidence, time), observation | Retain classifies input into a network. Reflect may add opinions. | Automatic. Opinion updates when new evidence arrives. No person in the loop in section 3. | Retrieval, not a gate. Abstract: open 20B model, 39% to 83.6% against full context with the same backbone; 91.4% on LongMemEval and up to 89.61% on LoCoMo against 75.78% for the strongest prior open system. |
| MemOS, arXiv:2507.03724 | Published 2025-07-04 | Plaintext, activation, parameter, wrapped as a MemCube | The system schedules them | Metadata is described as holding provenance and versioning | Abstract describes the design. No strictness result in the abstract. |
| Letta MemFS and shared memory, docs.letta.com | Fetched 9 Dec 2026 | Per-agent MemFS (root files in context, deeper files behind `MEMORY.md`); org shared repository; legacy blocks, archival, conversation search | The agent commits. A person can edit files and `/remember`. | Shared repo: agents commit and push, no approval in the page. Dreaming: "Agent reviews before applying" "does not ask you for approval." Legacy blocks can be `read_only`. | No accuracy table on these pages. Free plan 5 MiB and Pro 50 MiB per repository, latest snapshot, not Git history. |
| LangMem conceptual guide | Fetched 9 Dec 2026 | Semantic (profile or collection), episodic, procedural | An LLM extracts or a prompt optimizer rewrites instructions. Hot path: during the turn. Background: after. | No person. Namespaces separate org, user, and app. | No measurement on the page. |
| Mem0, docs "How Mem0 Works" | Fetched 9 Dec 2026 | Extracted facts. Raw text only if `infer=False`. Graph entities are links, not a stricter kind. | The app calls `add`. Extraction is additive. `update` and `delete` are explicit. | No person. Scope filters: `user_id`, `agent_id`, `run_id`. | This page has no table. LoCoMo figures stay in lane 19. |
| Zep / Graphiti, arXiv:2501.13956 and the context-block docs | Paper text read from the PDF rendering; docs page fetched 9 Dec 2026 | Episode subgraph, semantic entities, facts, community subgraph | Ingestion extracts and resolves entities | Automatic. Product context block shows facts with a valid date range. | Retrieval paper. Figures stay in lane 19. This lane uses it for the hierarchy only. |
| AWS Bedrock AgentCore memory | Docs fetched 9 Dec 2026 | Short-term events. Long-term strategies: semantic, user preference, summary, episodic. | The caller writes events. Strategies extract records. | If no strategy is set, no long-term records are extracted. Consolidation is automatic. No person on the pages read. | "Predefined algorithms optimized and benchmarked" is the docs' phrase. No table on the pages read. |
| Google Memory Bank | Docs page, last updated 2026-12-09 UTC | One record shape: a fact. Scope is a separate map (the example uses `agent_name` and `user`). | `GenerateMemories` extracts, or `CreateMemory` writes a fact directly. Background generation is offered. | No per-fact ruling. TTL, revisions, and IAM by scope. The governance section names memory poisoning and points at Model Armor, red teaming, and human review of critical actions. | No accuracy number on the page. |
| OpenAI, Memory in ChatGPT | Help page fetched 9 Dec 2026 ("Updated: 8 days ago" on the page) | Saved memories; reference chat history; custom instructions; memory summary; files and connected apps as further sources | The person asks, or ChatGPT saves. Improved memory updates a summary. | After the write: the person corrects, deletes, or turns a source off. Deleted saved-memory logs may be kept up to 30 days. Temporary chats do not create memories. | No accuracy table. |
| Codex memories and `AGENTS.md` | learn.chatgpt.com, fetched 9 Dec 2026 | `AGENTS.md` instructions, separate from generated local memories | The person writes `AGENTS.md`. Codex generates memories in the background. | Memories are off by default. Generate and use are separate switches. Chats that used MCP or web search can be kept out of generation. The page says not to hand-edit the files as the control surface. | No accuracy table. Combined `AGENTS.md` stops at `project_doc_max_bytes`, 32 KiB by default. |
| Claude Code memory | code.claude.com/docs/en/memory, fetched 9 Dec 2026 | Instruction scopes: managed policy, user, project, local. Auto memory types: `user`, `feedback`, `project`, `reference`. | The person writes `CLAUDE.md`. Claude writes auto memory. | Not a ruling. The page says these files are context, not enforced configuration. A hook blocks an action. Auto memory loads the first 200 lines or 25 KB of `MEMORY.md`. | The 200-line rule is the product rule, not an accuracy result. |
| Anthropic, components of agent memory | Published 2026-11-06 | Session notes; representations built while dreaming; an injected top layer | Claude writes notes in session. Dreaming rewrites against transcripts. | Dreaming is a later pass, not a person at write time. The injected layer is kept small because a wrong note is then in every session. | One Pokemon narrative, read in the post: with the corrected note the run reaches Cerulean at action 1,935; the uncorrected note never does. Not a gated-versus-free trial. |
| Claude Managed Agents memory and dreams | Docs fetched 9 Dec 2026. Dreams are marked research preview. | A memory store mounted as files. A dream's output is another store. | The agent writes the mount. The API can seed, edit, and delete. | `read_only` rejects writes. `read_write` keeps versions attributed to the session. A finished dream is not applied by itself: the caller attaches the output store or discards it. | No accuracy table on these pages. |
| Mukta, "Learning while you sleep", YouTube `tTcxVv8HHNw` | AI Native DevCon, June 2026. Transcript read this session. | Org knowledge, mid levels, an agent's scratchpad. Memory as Markdown files. | Agents write with ordinary file tools. People and agents share files. | Org-wide context "probably" read-only. Scratchpad write. Hash checked before the write. Versions and rollback. Dreaming is a later pass over transcripts, steered by instructions. The transcript text does not say a person accepts each dream. | Talk. She names stale and malicious writes as production failures. No table. |
| Microsoft Copilot Studio memory | Page `ms.date` 2026-11-18, last updated 11/19/2026 | One memory store, with content categories (person, feedback, ongoing work, references, running records). Knowledge, conversation history, and tools are other sources, not memory. | The agent decides, within maker instructions. | After the fact: a contradiction in the current conversation wins, and the memory is corrected or removed. Memory "isn't a source of authority." | No table. Per user account, or shared if the agent has its own account. |
| Cursor rules URL, resolved page | Fetched 9 Dec 2026. `https://cursor.com/docs/rules` returned `https://docs.grok.com/build/agents-window/rules`. | Project rules (`.cursor/rules`), user rules, team rules, `AGENTS.md` | A person, or the agent when asked to write a rule. Team admins write team rules. | Team rules can be enforced so a member cannot turn them off. Precedence stated as team, then project, then user. | No accuracy table. The page says models do not retain memory between completions, and that rules are the persistent context. A separate Memories product is not on this page. |
| MINJA, arXiv:2503.03704 | Published 2025-03-05, updated 2026-02-12. Rates read in the HTML of v5, not repeated by the API abstract. | The memory bank the agent retrieves as demonstrations | Any user, through queries only. The agent stores the bridging steps itself. | None. That is the attack. | HTML text: across three agents and four victim-target pair types, average injection success 98.2%, average attack success 76.8%. |
| MemoryGraft, arXiv:2512.16962 | Published 2025-12-18 | Retrieved "successful" experiences, distinct from factual RAG | An attacker who can leave artifacts the agent reads during a task | None at write time | Abstract: a small number of poisoned records can account for a large fraction of later retrievals. No fraction in the abstract. |

Cognee and Honcho are not given a row of their own because this lane did not
open a primary taxonomy page for either. Cognee's overview URL returned 404.
Search excerpts of the datasets page describe a dataset as the scope and
`remember`, `improve`, `memify`, and `forget` as operations, not as Tulving
kinds. Honcho's peer observations are already sourced in
[lane 10](10-peer-lane-astra-agent-memory-and-lifecycle.md); this lane did
not re-open that repository. Microsoft Kernel Memory, from the package
description returned in search, indexes documents. This lane did not open a
page that splits it into episodic and semantic memory.

## Findings

**L23-1. The cognitive four is how papers file the work, and CoALA already
treats one of the four as a different write.** Working memory is the live
context. Episodic memory is what happened. Semantic memory is facts about
the world. Procedural memory is how to act, either in weights or in code.
CoALA's learning section says writing procedures is riskier than writing
episodes or facts, because it can introduce bugs or subvert the designer.
That is a strictness claim. The paper does not measure it.

**L23-2. Surveys from this past year do not share one cut.** Hu et al.
(December 2025) say long versus short is not enough, and they sort function
into factual, experiential, and working memory, with form (tokens,
parameters, latent state) as another axis. The February 2026 survey excerpt
keeps five cognitive kinds and adds a subject axis, user versus agent. The
March 2026 survey excerpt keeps the four and describes consolidation from
repeated episodes into one semantic preference. Naming all four in the
product would be choosing a citation, not following a result.

**L23-3. Shipped systems separate the log, the extracted fact, and the
person's instructions.** MemGPT's abstract is the tier story. Letta's
current docs make it files: root Markdown is in context, the rest is
indexed, conversation search is separate, and a shared repository is a
second Git repo owned by the organization. Mem0 stores extracted facts and
keeps the raw message only when inference is off. Zep keeps episodes, then
entities, facts, and communities. AWS keeps events, then runs a strategy.
OpenAI keeps saved memories apart from chat history and apart from custom
instructions. Copilot keeps memory apart from knowledge. Claude Code keeps
`CLAUDE.md` apart from auto memory, and says who writes each.

**L23-4. Scope is not a kind.** Claude Code loads managed, user, project,
and local instruction files in that order, and keeps auto memory per
repository, including worktrees, and not across machines. Codex walks
global then project `AGENTS.md`, one file per directory, closer files
later. Mem0 filters on user, agent, and run. LangMem namespaces can be
organization, user, and application. Google attaches an arbitrary scope
map to each fact and isolates consolidation and retrieval to that scope.
Copilot keeps a memory per user account, and uses a shared memory when the
agent has its own account. Hindsight's four networks are epistemic roles
inside one bank, not these scopes. A design can vary who may read without
adding a kind, and it can add a kind that exists at several scopes.

**L23-5. The gates that exist are permissions, a later pass, or a store the
caller must adopt.** Letta shared memory is free for every attached agent:
commit and push. Letta dreaming can ask the agent to review a proposed
edit, and the page says that review does not ask the person. Legacy Letta
blocks can be marked read-only, which is the org-policy case. Managed
Agents reject writes on a read-only mount and keep a version for a
read-write mount. A dream writes a new store. Nothing in the dreams page
attaches that store for you. Google will extract facts in the background,
or accept a fact the agent writes, and tells the operator to review
critical actions rather than each fact. OpenAI and Copilot let the person
correct after. Codex will not generate memories until the feature is on.

**L23-6. The Mukta transcript matches the permission range, and it does not
say a person accepts each dream.** Read from the caption track of
`https://www.youtube.com/watch?v=tTcxVv8HHNw`: Markdown files, search with
bash and grep, autonomy when agents write, versions and rollback,
provenance of which session and which actor, a hash taken before the edit
and checked before the write, and org-wide context that one agent should
not update. She says a bad write to context that every agent reads would
be disastrous, and she names malicious injection. Dreaming, in the portion
read, is an orchestrator and a fleet of subjects over transcripts, steered
by what the builder calls important. The words accept, reject, and approve
do not occur in the transcript returned. The
[capture](../capture/2026-12-09-files-as-the-editing-surface.md) says a
person accepts or rejects dream proposals. This lane cannot confirm that
sentence from the transcript it received.

**L23-7. A free write that is later retrieved is a persistent control
channel.** MINJA's HTML (v5) reports 98.2% average success at planting a
record through ordinary queries, and 76.8% average success at eliciting
the malicious reasoning later, across the settings they ran. The attacker
never edits the bank. The agent writes the record because the query asked
it to remember a line of reasoning. MemoryGraft's abstract, 18 December
2025, is the same shape for procedures: poisoned "successful" experiences
are retrieved on later similar tasks. Google's Memory Bank page, updated
the day of this reading, tells the operator that a false fact will be
used in later sessions. None of these papers compare that failure rate
with a person approving each write. They do show why a fact that other
sessions treat as evidence cannot share a write path with a scratchpad.

**L23-8. This lane found no measurement of free-write against gated-write
on the four outcomes the question asks about.** Accuracy, staleness,
contamination, and token cost are not in one table anywhere opened here.
Hindsight's gains are against full context and against other memory
architectures. They do not include a human gate. Anthropic's Pokemon
passage is one corrected note against one uncorrected note. Lane 19's
retrieval numbers are about how a store is read, not about who was
allowed to write it. "Not verified" is the right mark for a claim that
gating is worth a stated number of points of accuracy or a stated token
cost.

**L23-9. Working memory is the context window, so it is a poor stored
kind.** CoALA, the 2026 surveys, and the products that say "core" or
"root files" all mean text that is present on the turn. Letta puts that
text in root Markdown and leaves the rest behind an index. Claude Code
loads a capped index and reads topic files on demand. Storing a scratchpad
as its own record class duplicates the session. The strictness difference
people feel, write versus read-only, shows up when the same text is loaded
for someone else.

**L23-10. The packet's claim is already the strict end, and nothing in
this survey replaces it.** A claim is a proposed answer about one goal
step, ruled by a person, kept as versions with two times. That is stricter
than every memory product above, and it matches the reliance those
products refuse to give their own notes: Copilot says memory is not
authority, Codex says required guidance belongs in `AGENTS.md` rather than
in generated memories, and Claude Code says instruction files are not
enforcement. [D14](../decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md),
[D15](../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md),
and [D16](../decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)
stay the right gate for that answer. Auto memory, dreaming, and shared
Git repos are the wrong gate for it.

**L23-11. Private notes and shared guidance do not have the same write
rule in the systems that run both.** Claude Code: you write `CLAUDE.md`,
Claude writes auto memory. Codex: you write `AGENTS.md`, generation of
memories is optional and off by default. Letta: the agent's MemFS is its
own, and the shared repository is the organization's, even though both are
Git and both currently allow the agent to commit. The Mukta transcript
puts read-only on the org tier and write on the scratchpad. Collapsing
those into one "free memory" kind matches Letta's shared repo and misses
the instruction files every coding agent actually loads.

**L23-12. Expiry follows reliance.** Google offers a TTL so stale facts
disappear. OpenAI may keep deleted-memory logs for 30 days and schedules
chat-derived memory for deletion within 30 days when reference chat
history is turned off. Claude Code deletes old transcripts and does not
delete auto memory in that sweep. Zep facts carry a valid interval and the
old fact remains the fact for its interval. A claim in this packet is
corrected by a later version, not deleted by a clock
([the spine](../design/00-spine.md), D09). A TTL on a claim would destroy
the question the pilot exists to answer. A TTL on a private note is a
product choice the sources do not settle.

## Dimensions of strictness

The columns are the questions that change a write rule. A taxonomy that
does not use a column is marked "absent". Audience is who can read.
Reliance is whether a read may settle a later action. Reversibility is
whether the previous text survives. Liability is who answers for a wrong
read. Lifetime is when it stops being used. Author is who may write.

| Taxonomy | Audience | Reliance | Reversibility | Liability | Lifetime | Author |
| --- | --- | --- | --- | --- | --- | --- |
| CoALA four | Absent | Procedural writes called more dangerous | Absent | Designer, for procedures | Working is the cycle; the others persist | Mixed |
| Hu et al. functions | Absent | Factual versus experiential is this column in disguise | Dynamics axis, not specified | Trustworthiness named as future work | Working versus the others | Absent |
| Hindsight networks | One bank | World and experience are evidence; opinion is belief with a confidence | Opinions update; the paper keeps the new opinion | Absent | Facts have time; opinions have a formation time | Extractor and reflector |
| Letta MemFS versus shared repo | Agent versus organization | Root files are in every turn; shared files are listed to every attached agent | Git history | The person can edit; the agent also commits | Kept until edited. Size cap on the snapshot. | Agent, and the person |
| LangMem three, plus hot path | Namespace | Procedural text changes every later reply | Profile overwrites; a collection can invalidate | Absent | Absent | Model, now or later |
| Mem0 facts | user, agent, run | Retrieved facts are put in the prompt if the app allows | Additive by default; update is explicit | The app | Absent on the page read | Extractor |
| Zep graph | User or graph | Facts are retrieved as current within a date range | Episodes remain; facts have intervals | Absent | Validity interval | Extractor |
| AWS strategies | Actor and session on the event | Long-term records are the extracted insight | Consolidation into old or new records | Absent | Short-term is the session log | Caller, then the strategy |
| Google fact plus scope | Scope map and IAM | Later sessions use the fact | Revisions kept | Operator, via the poisoning note | Optional TTL | Model or caller |
| OpenAI layers | Account, and project-only in regulated workspaces | Saved memory and chat history both personalize; custom instructions are guidance | Person deletes; logs may remain 30 days | The person, after the fact | Summary changes; chats remain until deleted | Person or model |
| Codex two layers | Machine for memories; directory walk for `AGENTS.md` | `AGENTS.md` is required guidance; memories are recall | Git for the file; generated files are replaced in the background | The person owns `AGENTS.md` | File lives until edited; memories regenerate | Person, or the generator |
| Claude Code | Org, user, project, local; auto memory per repo | Instructions load every session; auto memory loads a capped index | Files on disk, no ruling | The person, for instructions | Transcripts expire; memory files do not, in the sweep described | Person, or Claude |
| Managed Agents | Whoever the store is attached to | A read-write store is the agent's memory; read-only is given | Versions, and a dream is a new store | The caller who attaches a dream | Until archived or deleted | Agent or API |
| Mukta permission range | Org down to one agent | Org text is read by everyone; scratch is not | Versions and rollback, in the talk | Not assigned | Stale memory named as a failure | Agent, with read-only on the top |
| Copilot | Per user, or the agent's account | Memory is background; knowledge and tools are authority | Correct or remove on contradiction | Not the memory | Not stated | The agent |
| This packet's claim | Organization, read on request | The publication is the answer | New version; old version kept | The ruling person, passkey | Open-ended valid time; no TTL | Proposer, then a ruler |

Where the field agrees: author and reliance move together, and audience is
a separate knob. Where it does not: whether reliance is a kind (Hindsight's
opinion versus world; Claude's instructions versus notes) or a flag on one
store (Letta's read-only bit; Google's IAM; Copilot's "not authority"
sentence). Lifetime is the least settled column. Almost nobody assigns
liability except by letting a person edit afterwards. This packet's claim
is the outlier, and it should stay one, because the question it answers is
the one with liability.

## Recommended split and alternatives

**Recommended: three regimes.** Private memory, guidance, and claims of
record.

Private memory is the scratchpad and the agent's own notes as one kind.
The session writes. Every write is a version. The person who owns the
scope can roll it back or delete it. Other agents do not load it. It is
never the answer about a work item, and it is not injected at session
start, which [D15](../decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)
already requires for claims and should require here too. Expiry is by
deletion or by a later version, not by a clock, until a measured review
load says otherwise.

Guidance is text that other sessions load: the role of `CLAUDE.md`,
`AGENTS.md`, a team rule, or a read-only policy block. A person writes it,
or an agent proposes it and a person accepts it before it is loaded. The
accept is not a passkey ruling and not a bitemporal claim. History is the
file's versions. A dream, a sleep-time agent, or a reflection pass may
propose a guidance edit. It may not apply one. That is the Managed Agents
rule (a new store, attached or discarded) and it is stricter than Letta's
current dreaming page.

Claims stay as designed. Fields, a closed reason, one support set, a
ruling, two times. The
[pilot decision](../decisions/2026-12-10-the-pilot-builds-claims-and-designs-the-other-kinds.md)
still builds only this kind. Private memory and guidance are named in the
design so a later goal can add them without pretending they are claims.
[The taxonomy](../design/05-taxonomy-and-words.md) has no class for either
yet. The proposal `note` that only Benjamin sees is not guidance and not
private memory. It stays a field on the proposal.

Scratch does not get a fourth stored kind. The papers' working memory is
the context window. The products that have a scratchpad use the same write
tools as the agent's other notes and vary the permission, not the schema.

**Alternative A. Four stored kinds, as the open question is drafted.**
Scratchpad, the agent's own memory, shared notes and drafts, and claims.
The first three are free writes with versions. Only claims are ruled.
This matches Letta's shared repository and the current open recommendation.
It is simpler to build. It gives every attached agent a write into text
that other agents read, which is the failure Mukta names and the failure
MINJA and MemoryGraft measure. Use it only if shared notes are never
loaded as instructions and never retrieved as facts. At that point they
are private memory with a wider audience, and the fourth kind has collapsed.

**Alternative B. Two kinds.** Free memory, and claims. One write rule for
everything that is not a claim: the agent or the person writes, versions
exist, a person can roll back. This is the smallest schema. It erases the
instruction-file versus note split that Claude Code, Codex, and the Mukta
transcript all draw. The cost shows up the first time an agent's free
memory is mounted where another agent will follow it.

**Alternative C. Claims only, including in the destination.** Free memory
stays in the harness files (`CLAUDE.md`, auto memory, `AGENTS.md`, Codex
memories). This system never stores it. That avoids a second writer. It
also means the design cannot say, in one place, that a harness file is not
an answer about a step. Those files will keep being loaded into every
session whether or not a claim exists. The
[pilot decision](../decisions/2026-12-10-the-pilot-builds-claims-and-designs-the-other-kinds.md)
already rejects building them now. Leaving them unnamed in the destination
is a further choice, and it is the one the poisoning results argue
against once any other agent reads them.

## Open questions for Benjamin

### 1. When may another session rely on a note that is not a claim?

- **A person accepts it first (Recommended).** The note is guidance only
  after that accept. Until then it is private memory. This is the Managed
  Agents dream rule and the read-only org tier in the Mukta transcript.
  The cost is a review for team instructions, which is smaller than a
  claim ruling and is not a passkey.
- **Free write, versions, rollback.** Any attached agent may commit, as in
  Letta's shared repository. Faster, and it is the path MINJA and
  MemoryGraft show persisting into later sessions.
- **Only a person may write guidance.** Agents propose claims and write
  private memory. They do not write shared instructions. Matches
  `AGENTS.md` as the person owns it today. Agents that learn a team rule
  have to wait for a person to type it.
- **Guidance stays in the repository files, outside this system.** The
  design names the rule and does not store a copy. One writer, and no
  record here when a harness file and a claim disagree.

### 2. Where does an agent's private memory live?

- **Named in the design now, left in the harness until a later goal
  (Recommended).** Claude Code and Codex already store it, per repository
  or per machine, with versions the person can open. Building a second
  copy in the pilot duplicates them. The design says what it is not: not
  guidance, and not a claim.
- **Build it in this system after the pilot.** One place beside claims,
  with the same version story, so a person does not hunt through harness
  directories. A second store to keep honest.
- **Do not name it.** The harness keeps doing what it does, and this
  design never reads those files. Then a note in auto memory can steer an
  agent that was told to read claims only when it asks.

### 3. Do private notes expire?

- **They change by a later version or a delete, and they do not expire on
  a clock (Recommended).** Same shape as a claim's history, without the
  ruling. Matches Zep's choice to keep the old fact for its interval, and
  avoids a TTL deleting the reason a note was written. Claims already
  work this way.
- **A TTL on private notes, none on claims or guidance.** Matches Google's
  optional TTL and throws away stale preferences. A note that mattered
  only for a week disappears even if someone still needed the history.
- **Nothing is deleted, including private notes.** Safest history, and the
  store grows. Letta's snapshot cap (5 MiB on the free plan, 50 MiB on
  Pro) is a size limit, not a time limit. This lane did not read a
  measurement of when size starts to hurt.

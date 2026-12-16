---
type: Research
title: "Files lane 21, Kimi: adversary and fit"
description: >-
  Plain Markdown beside a hosted event log, with ranked attacks, all 32 decisions, four git shapes,
  and a synced local folder beside the web portal.
---

# Files lane 21, Kimi: adversary and fit

## Verdict

The idea survives only with a hard separation of authority. The hosted event log and its signed rulings remain
authoritative. A local Markdown folder and the web portal are projections of that one log. Both accept writes only
through the existing command routes. A file edit can become `SubmitProposal`; it can never become publication.

Benjamin has now chosen a bounded file-edit spike. Run it between Goal 1 and Goal 2, limited to typed fields:
capture an edit to a rendered Markdown file against its exact base and produce one `SubmitProposal` or one named
refusal. The read-only renderer is part of that spike, not a separate goal that delays the write test. The decision
and its open remainder are
`explorations/federated-knowledge/decisions/2026-12-10-the-file-edit-path-gets-a-bounded-spike.md:26-48`.

Reject shape (iii), where current files are truth and git history becomes the log. Shape (iv), typed events stored
in git, is a different storage choice, not an extra surface beside Alchemy. Once Benjamin's target is a hosted log
with subscribers, git no longer earns a place as the journal. It remains useful for exports.

The prior work supports the bounded test. Typed status edits resolved 10 of 10 conflicts with 0 of 14 wrong,
while mdast re-serialization changed bytes outside the edit in 780 of 828 replays
(`explorations/federated-knowledge/research/17-files-lane-opus-beep-prior-art.md:41-58,157-179`). This favors
typed rows, exact-base capture and deterministic rendering, not a general free-text Notion editor.

Event sourcing with CQRS is not over-built for the required semantics. Commands separate proposal from ruling,
events preserve both clocks and corrections, and projections serve current reads. A local-only pilot could use a
git-backed event adapter and an in-memory fold with less hosted infrastructure, but that would reverse D04, D06 and
D20. The capture supplies no measurement that justifies those reversals. The D1 list projections are optional
optimization, not the source of truth (`explorations/federated-knowledge/design/01-architecture.md:326-340`).

The strongest new finding is a gap in the current design: `WorkItemRef` checks the shape of
`goals/<slug>#<step>`, but `SubmitProposal` has no check that the goal step exists. A hallucinated block id can
create a new aggregate unless a route resolves it against the real plan. The value schema is at
`explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:97-99`; the submit checks are at
`explorations/federated-knowledge/design/02-domain-design.md:221-244`. File editing makes exploitation easier.

No code, sync service or benchmark was run. Every runtime recommendation below is not verified. Byte counts are
arithmetic budgets, not measurements.

## Attacks

### Ranked table

| Rank | Id | Attack | Harm | Does a design answer exist? |
| --- | --- | --- | --- | --- |
| 1 | L21-1 | Review bypass | An edited file looks published before review, so agents act on an unaccepted claim. | Yes, but only with renderer-owned published files and separate drafts, or an authoritative read before use. |
| 2 | L21-2 | Forged authorship or ruling | Git or a later `sync` names someone who did not make the edit; a merge could impersonate a ruling. | Authorship of a `sed` edit is not recoverable. Name the authenticated submitter, and keep rulings on the passkey route. |
| 3 | L21-3 | Evidence and digest integrity | A reviewer signs fields different from the text reviewed, or a formatter changes the signed payload. | Yes. Decode to the same typed payload and digest that canonical value, never Markdown presentation bytes. |
| 4 | L21-4 | Secrets pasted into files | A secret enters git, the immutable log, a replica, or another agent's context. | Partial. Existing scans help, but prevention must run before every send. Erasure and recall remain unsolved. |
| 5 | L21-5 | As-of reads | A current file answers now, not what was known on 2 December, and rewrites correction history. | Yes. Query or replay all versions with both clocks. A current projection alone is insufficient. |
| 6 | L21-6 | Permissions and withdrawal | A folder crosses claim or tenant boundaries, and copied bytes survive withdrawal or disconnection. | Only by scoping the projection and accepting that offline copies cannot be recalled. D20 must be reopened. |
| 7 | L21-7 | Hallucinated block id | A claim attaches to a nonexistent step and creates a plausible new aggregate. | Not in the current design. Add an existence check at the proposal route and reject unknown block ids. |
| 8 | L21-8 | Two agents in two worktrees | Both prepare against one head, produce contradictory claims, or duplicate submission. | The aggregate's head and command ids already help. Immutable per-proposal files remove text conflicts, not semantic ones. |
| 9 | L21-9 | Git merges of rendered files or JSONL | A merge mixes projections, duplicates sequence numbers, or chooses an order with no domain meaning. | Regenerate projections. Allocate order at one authority. Never use a union merge as an event fold. |
| 10 | L21-10 | Formatter or whole-file rewrite | Every block looks deleted and recreated, causing a proposal flood or lost identity. | Yes, with stable ids, canonical block comparisons, idempotent rendering, and zero commands for a no-op. |
| 11 | L21-11 | Scale | Thousands of files, large checkouts, and replay costs make bash and sync slower. | Shard by goal or id, render current state by default, and keep history on demand. No scale result is verified. |
| 12 | L21-12 | A second write path | File sync bypasses evidence labels, probes, actor checks, or idempotency built for the CLI. | Route file-originated payloads through the same `Propose` route. Do not let the reconciler send commands directly. |
| 13 | L21-13 | Lost live sync and mid-edit updates | A folder is stale, a withdrawal is missed, or the renderer overwrites an agent's edit. | Show a watermark and fail stale. Never overwrite a dirty file. Keep sync writes away from per-proposal drafts. |

### L21-1. Review bypass

An agent runs `sed -i 's/Blocked/Cleared/' published/goals/t-17.md`. Before any sync runs, a second agent reads
the file and skips the step. Its frontmatter still names an accepted revision, so the file looks authoritative.
D08 makes the accepted publication, not a plan or rendered file, the state
(`explorations/federated-knowledge/decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md:24-30`).

The repository's own commands show why the authority must be explicit. `decisions list` reads working-tree text
and can show an answer before it merges
(`packages/tooling/tool/cli/src/commands/Decisions/Decisions.task.ts:72-98`). `goals done` instead reads SPEC,
PLAN and open pull requests from `origin/main` and GitHub
(`packages/tooling/tool/cli/src/commands/Goals/GoalDone.task.ts:27-52`). A local display of "answered" is harmless
for a documentation list. A local display of "Cleared" changes what another agent does.

The answer is physical separation. A sync service alone writes `published/`, while an agent creates or edits only
`proposals/<proposalId>.md`. A rendered `renderedThrough` watermark is metadata, not proof. An edited published
file is not a draft copy with a warning; it is a file the agent was not meant to edit. If arbitrary edits to
published files must be supported, every reader needs an authoritative freshness check before use, which gives up
much of the appeal of `cat` and `grep`.

### L21-2. Forged authorship and rulings

Agent A makes the edit. Agent B later runs `sync` with B's credential. Git cannot establish who typed the change,
and this design already notes that Benjamin and his agents share one machine and git author
(`explorations/federated-knowledge/design/01-architecture.md:191-195`). The passkey proves a ruling, not who
edited a working file
(`explorations/federated-knowledge/decisions/2026-12-09-a-passkey-touch-signs-each-decision.md:24-30`).

There is no honest way to recover the author of an arbitrary shell edit after the fact. The system can record only
the authenticated submitter. The existing route must set `proposer` from that credential, never from frontmatter
(`explorations/federated-knowledge/design/00-spine.md:227-246`). Each agent should sync its own draft before
handing it off. A handoff transfers unreviewed bytes, not authorship.

A reconciler must never send Accept, Reject or Withdraw. Those remain person-only, passkey-signed routes. A git
merge, GitHub approval, commit signature or branch protection rule is not a ruling under D16 and D30.

### L21-3. Evidence and digest integrity

A formatter changes YAML quoting, line wrapping and pointer order. Another edit changes composed Unicode to
decomposed Unicode. A byte digest of Markdown now changes even when the claim did not. The planned profile instead
digests JCS of typed fields, sorts support and probes, and deliberately treats NFC and NFD as different
(`explorations/federated-knowledge/design/00-spine.md:195-218`,
`explorations/federated-knowledge/design/02-domain-design.md:328-332`).

The file is therefore a transport encoding. The reconciler parses identified blocks, refuses duplicate ids and
unknown fields, decodes each value through the contract schemas, canonicalizes that value, and sends it to
`Propose`. The route re-reads evidence and probes, and the signing page renders the same canonical proposal that
Accept later checks. A Markdown byte hash may detect local dirtiness, but it is not the proposal digest.

Free prose stays out of accepted publications. D10 admits only fields and closed reasons, with a note visible only
on Benjamin's queue. The decision is
`explorations/federated-knowledge/decisions/2026-12-09-a-publication-holds-fields-and-a-closed-reason.md:24-30`.
Evidence digests still refer to the cited source bytes at a fixed pointer, not to a Markdown excerpt copied beside
the claim (`explorations/federated-knowledge/design/04-entity-model-and-data-dictionary.md:138-164`).

### L21-4. Secrets pasted into files

An agent pastes a GitHub token or 1Password service token into a proposal note. `sync` sends it, the note reaches
the review projection, and a later agent reads it. The repository's key law covers OpenRouter, Anthropic and PEM
shapes; its own security standard says GitHub and 1Password shapes are outside that scan
(`packages/tooling/tool/cli/src/commands/Laws/Keys.check.ts:27-28,138-148`,
`docs/standards/security.md:27-32`).

A broader output redactor exists, including GitHub and 1Password shapes, but it is a hygiene hook that does not
stop a tool call (`packages/tooling/tool/cli/src/commands/Hook/Redact.rules.ts:32-42,92-116`). `agent-record`
shows the stronger boundary needed here: redact on the machine, count replacements, and prove canaries before
upload (`goals/agent-record/SPEC.md:62-75`).

Use the broader detector before a draft can leave the machine, and run it again in `sync` before any network call.
Refuse the whole send without echoing the value. A commit-time scan is only a backstop because arbitrary editors
can write before a hook runs. Once a secret reaches an immutable event or another checkout, rotation and a
deliberate incident erasure path are needed. Pretending eventual consistency revokes it would be false.

### L21-5. As-of reads

On 3 December the current file says Cleared from 2 December 10:00. Benjamin asks what the system knew at 2
December 18:00. The correct answer is Blocked because the Cleared version was not accepted until 3 December
(`explorations/federated-knowledge/design/00-spine.md:472-506`). A current file has no way to represent both
answers without the earlier version and its `recordedAt`.

`git show <commit>:file` can show what a projection said at a commit. It does not, by itself, evaluate `validAt`
against `knownAt`, interpret `Changed` against `Refuted`, or select the right version. Those require the domain
fold. D08 already rejects a present-only plan as the oracle for this reason
(`explorations/federated-knowledge/decisions/2026-12-09-publications-hold-blocked-and-plans-challenge.md:26-30`).

A current folder should answer only "the projection at this watermark". As-of reads go through `GetWorkItem` or a
local replay tool over all events. Shape (iv) can support them if every typed event carries both clocks and
correction intent. A folder that keeps only the latest accepted block cannot.

### L21-6. Permissions and withdrawal

A second reader joins with access to one organization or one class of source. A local checkout contains every
claim, including another tenant's pointers, private notes and private measures. Filesystem ownership cannot
express the per-claim rule. The pilot deliberately excludes private and released source classes until a second
reader exists (`explorations/federated-knowledge/design/00-spine.md:422-433`).
The existing host instead derives actor and organization from the session, never from the request
(`docs/standards/security.md:41-52`).

The projection must filter before bytes reach disk. Do not render notes, session excerpts, other tenants, or
private measures. A per-organization folder is a transport boundary, not per-claim authorization. The destination
needs an entitlement-aware projector and a way to explain which rule produced each visible file.

Withdrawal is harder. The service can apply `PublicationWithdrawn` by replacing a published file with a tombstone
and refusing later proposals. It cannot recall bytes already copied elsewhere, read while disconnected, or
captured in a model's context. D20 rejected offline copies for exactly this reason
(`explorations/federated-knowledge/decisions/2026-12-09-the-pilot-has-no-offline-queue.md:24-30`). A cached
folder is a product change that needs a new decision, not an implementation detail.

### L21-7. A hallucinated block id

An agent writes a block for `goals/no-such-goal#99`, or changes an existing block's id to that value. The current
`WorkItemRef` schema checks only the string's shape. `SubmitProposal` checks actor, withdrawal, head, ids,
corrections and probes, but not whether a `PLAN.md` contains that numbered step
(`explorations/federated-knowledge/design/02-domain-design.md:221-244`). The only `PlanSteps` port listed feeds
`GetPulse` (`explorations/federated-knowledge/design/02-domain-design.md:365-377`).

The current design answer is absent. Add a work-item directory read at the `Propose` route and refuse an unknown
item before `SubmitProposal`. Resolve the step against the actual plan at a named commit, and bind that commit
into the proposal's evidence. A rendered block id must resolve to exactly one `(organizationId, workItemRef)` and
one expected base revision. Unknown, duplicated or moved ids fail closed.

`RefutesUnknownVersion` protects a correction's target version, not the existence of the work item itself
(`explorations/federated-knowledge/design/00-spine.md:263-284`). Pattern validation alone does not close this gap.

### L21-8. Two agents in two worktrees

Agents A and B read the same rendered head. A proposes Cleared; B proposes Blocked with another reason. A's
accepted publication moves the head. B's local file still looks current, and a naive sync can overwrite A's work
or retry a command under a reused id. The aggregate already refuses a stale `head` with `HeadMoved`, and a
repeated command id with different input fails
(`explorations/federated-knowledge/design/02-domain-design.md:250-278`).

Keep those checks at the hosted aggregate. Each file-originated submission carries the base revision and a fresh,
stable proposal id and command id. A retry reuses both. Do not auto-merge B's claim into A's accepted state. B
reads the new head and decides whether to resubmit.

One immutable file per proposal, named by a random id, removes same-file text conflicts and shared indexes. It
does not remove contradictory claims, id collisions from copied drafts, or stale bases. D23 closes only exact
matching pending proposals and leaves different states, reasons and targets for separate review
(`explorations/federated-knowledge/design/00-spine.md:304-310`).

The repository's plan format uses one-word status cells and one history file per lane to reduce conflicts
(`goals/README.md:20-34`). The same discipline supports per-proposal files. It does not make every merge
semantically safe.

### L21-9. Git merges of rendered files and event streams

Two renderers commit different accepted heads to one Markdown path. A human resolves the text conflict and creates
a third state that neither event log emitted. Two branches also append to one `events.jsonl`; a union merge
preserves both lines but can interleave them, duplicate per-stream sequence numbers, and put a correction before
its base.

Never merge rendered truth. Pull or subscribe to the authoritative events, then regenerate. If git transports
event files, use immutable content-addressed event ids and a single authority that accepts the next head. A
content hash proves identity, not which of two valid Accept commands wins.

Current beads is a warning, not an implementation of shape (iv). Its journal is per replica, a checkpoint means
nothing against another replica, sync is not journaled, and its journal tables are never versioned, staged,
pushed or pulled (`beads@b9fabb298:docs/reference/events-journal.md:532-579`). Its version work also says local
ordinals are not wire addresses
(`explorations/federated-knowledge/research/09-peer-lane-opus-temporal-and-work-ledgers.md:87-100`). Git needs
the same domain ordering rule; it does not supply one.

### L21-10. Formatter and whole-file rewrites

An agent rewrites a file with a formatter that changes every line. A line-based reconciler interprets this as every
old block deleted and every new block added. The queue fills with duplicates, and a changed id can make a correction
look like a new claim.

Compare parsed blocks by visible `WorkItemRef` and canonical value, not by line diffs or invented hidden ids.
A no-op rewrite emits no command. An id move within one file is not a new claim. A changed id is not silently a
rename; it needs an explicit mapping or a refusal. The renderer must be deterministic, and parse-render-parse
must preserve the typed payload.

For the typed pilot, `WorkItemRef` plus `baseHead` is enough identity. Hidden Notion-style ids become necessary
only if prose blocks are admitted, and the prior work warns that formatters move or copy their carriers
(`explorations/federated-knowledge/research/17-files-lane-opus-beep-prior-art.md:48-52,124-140`). The same lane
measured why a parsed-tree serializer is the wrong renderer: it changed bytes outside the edit in 780 of 828
replays (`explorations/federated-knowledge/research/17-files-lane-opus-beep-prior-art.md:157-167`).

The repository's current Markdown reader identifies prose blocks, links and headings, not a Notion-style
identified block tree (`packages/tooling/tool/cli/src/commands/Docs/Markdown.rules.ts:1-20,331-352`). The typed
codec and its idempotence proofs are new work, not something the precedent already provides.

### L21-11. Scale at 1k, 10k and 100k claims

The following budget assumes 512 bytes per current accepted block, 20 blocks per goal file, and three accepted
versions per work item for the optional history export. The byte totals are decimal megabytes. They are estimates,
not verified measurements.

| Current work items | Goal files at 20 blocks | Current Markdown at 512 B per block | Three versions per item |
| --- | --- | --- | --- |
| 1,000 | 50 | 0.512 MB | 1.536 MB |
| 10,000 | 500 | 5.120 MB | 15.360 MB |
| 100,000 | 5,000 | 51.200 MB | 153.600 MB |

One file per claim instead means 1k, 10k and 100k files before proposals and events. One file per event multiplies
that count again. A single JSONL file avoids inode pressure but brings back append conflicts and full-file
rewrites. Shard event files by stream and id prefix, and do not put 100,000 files in one directory.

The document graph proves this repository's checks around 1.5k documents: its close records 1,476 documents and
1,470 typed documents checked, with zero malformed mappings and missing body targets
(`goals/documents-graph/history/2026-12-03-close.md:28-38`). It says nothing about 100k claims, and its SPEC
sets no time limit (`goals/documents-graph/SPEC.md:64-66`). Keep full history out of the default working set and
measure sync, `grep`, replay and portal latency at each scale before promising them.

### L21-12. The cost of a second write path

A naive reconciler builds `SubmitProposal` itself. It can now invent an authorship label, a probe answer, a
proposer or a head, duplicating every rule the HTTP route was meant to own. The design explicitly has routes fill
evidence labels, probe answers, actors and signatures before commands reach the pure aggregate
(`explorations/federated-knowledge/design/00-spine.md:220-246`).

There must be one semantic ingress. `sync` decodes a file into the same `Propose` payload as the CLI and calls the
same route. The route then performs the same evidence reads, labels, probes and credential binding. No second
`AcceptProposal`, direct aggregate client, or file-only shortcut exists.

The remaining cost is real: the identified-block codec, base manifest, dirty detection, stable retry ids, secret
gate, staleness UI, replay behavior and their tests. Repository rules also require a typed `*.command.ts` on the
owning CLI, not a loose watcher script (`docs/standards/commands-only.md:18-40,59-79`). An explicit `sync`
command is smaller and safer than an ambient writer. Schema-first decoding belongs at the file boundary
(`docs/standards/schema-first.md:53-75,416-457`).

### L21-13. Lost live sync and a file changing mid-edit

Without live sync, a folder misses new accepted claims, corrections and withdrawals. Agents prepare against stale
heads, and a withdrawn claim still looks usable. This is not only a freshness inconvenience; it recreates D20's
unrevoked offline copy. Beads has the same warning in simpler form: its throttled JSONL export can lag
indefinitely without a later refresh (`beads@b9fabb298:docs/core-concepts/sync-concepts.md:39-50`).

A local subscriber should resume from its durable event checkpoint, apply each event once, and atomically replace
a clean rendered file. It writes `renderedThrough`, `lastSyncedAt` and `Stale` after a failed connection. Offline
reads must be presented as stale, and writes fail rather than silently queue unless D20 is amended to admit exact
intents.

If the current file hash differs from the last rendered hash, the file is dirty. A normal background update must
not overwrite it. Keep the incoming version separately, mark the conflict, and require reconciliation against the
named base. `PublicationWithdrawn` is the exception: quarantine the dirty edit out of `published/` and write the
terminal `Withdrawn` stub, because leaving the old claim visible is worse
(`explorations/federated-knowledge/research/20-files-lane-gemini-two-way-projection-formal-model.md:65-70`).

Atomic rename prevents partial files, but it cannot prevent an arbitrary editor with an old buffer from
overwriting a fresh update afterward. Only a cooperating editor lock or separate per-proposal files removes that
race. This limitation is not solved by a Markdown AST.

## The repository's own precedent

This repository already gets substantial value from plain files, but it does not derive an event log from arbitrary
Markdown edits.

Each decision is one dated Markdown file with typed frontmatter. New answers and confirmations are new files; no
index is committed. `decisions list` computes the list from the files (`explorations/README.md:14-37`,
`packages/tooling/tool/cli/src/commands/Decisions/Decisions.task.ts:66-112`). `docs links` computes inverse
packet membership from forward `from:` fields instead of maintaining a second list
(`packages/tooling/tool/cli/src/commands/Docs/PacketGoals.rules.ts:37-73`). That is a working read projection.

The answered-decision freeze is a comparison against the merge base with `main`, not merely trust in the current
file. It preserves body and old values, allows named exceptions, and also compares Markdown-only branches
(`packages/tooling/tool/cli/src/commands/Decisions/Freeze.check.ts:1-23`). The merge-base code fails a shallow
checkout rather than passing without evidence
(`packages/tooling/tool/cli/src/commands/Docs/AgainstMain.task.ts:82-112`). Older frozen `DECISIONS.md` logs use
pinned SHA-256 values instead (`packages/tooling/tool/cli/src/commands/Decisions/Decisions.check.ts:256-285`).

Supersession is deliberately not append-only at the file level. A new file names its predecessor, then
`decisions supersede` edits only `state:` and `superseded_by:` in the old file
(`packages/tooling/tool/cli/src/commands/Decisions/Supersession.rules.ts:385-447`). Another check requires both
ends to agree and refuses cycles, self-reference and an open decision that supersedes
(`packages/tooling/tool/cli/src/commands/Decisions/Supersession.rules.ts:193-327`). Two successors can still
meet in the old file. One file per record does not mean conflict-free writes when a command later mutates that
record.

The corpus includes tracked files and new, unignored files, so a document can check and link before it is
committed (`packages/tooling/tool/cli/src/commands/Docs/Corpus.service.ts:51-77`). That is useful for authoring,
but it also shows why checks passing on a local file cannot mean publication. `goals done` supplies the separate
authority read from `origin/main` and GitHub
(`packages/tooling/tool/cli/src/commands/Goals/GoalDone.task.ts:37-52`).

The cost is visible in the plan and review record. `documents-graph` took eight pull requests;
`decisions-frozen` took three (`goals/documents-graph/PLAN.md:13-22`,
`goals/decisions-frozen/PLAN.md:13-17`). The freeze's first step then needed repeated review of nine historical
edits, final newlines, CRLF, autolinks, supersession cycles, merge-base selection and schema round trips
(`goals/decisions-frozen/history/2026-12-03-step-1-the-freeze.md:57-62,124-195,267-335`).

The precedent supports shape (i) directly and a constrained form of shape (ii): typed files, explicit commands,
one-record ownership, derived indexes, and an authority check outside the working tree. It does not prove shape
(iii). A repository decision has no separate proposed-versus-published state, no passkey ruling and no two-clock
fold. Its file can be the record. A knowledge claim cannot.

## Fit to the thirty-two decisions

"Untouched" means the files add no new pressure if the recommended boundaries hold. "Strengthened" means the idea
supports the decision's rationale. "Strained" means a refinement or new decision is needed. "Contradicted" names
a direct conflict with at least one shape. All filenames below are under
`explorations/federated-knowledge/decisions/`.

| Ref | Decision file | Fit | Reason |
| --- | --- | --- | --- |
| D01 | `2026-12-09-the-packet-covers-the-whole-design-pilot-first.md` | Strengthened | A later file goal fits pilot-first sequencing. Putting reconciliation into Goal 1 would violate that sequencing. |
| D02 | `2026-12-09-the-pilots-people-are-benjamin-and-his-agents.md` | Strengthened | One human and one organization reduce the first ACL problem. Multiplayer sessions need no second person; a second real reader still needs the named gate. |
| D03 | `2026-12-09-the-primitives-are-built-in-the-first-goal.md` | Untouched | Keep codecs and sync out of Goal 1. The planned in-memory aggregate remains the first build. |
| D04 | `2026-12-09-the-knowledge-model-is-a-fourth-model-in-apps-model.md` | Strained | Shapes (i) and (ii) keep the fourth model. Replacing it with a git journal would reverse this decision. |
| D05 | `2026-12-09-the-app-is-a-new-app-apps-knowledge.md` | Strengthened | D05 rejected an Obsidian-first build because the edit round trip was the hardest start. Files follow the CLI and precede or accompany the later portal. |
| D06 | `2026-12-09-one-work-item-aggregate-instance-per-item.md` | Strengthened | Base revisions route to the same per-item aggregate. Git must not become a second consistency boundary. |
| D07 | `2026-12-09-a-work-item-is-a-goal-step.md` | Strengthened | Goal and step paths give a natural layout, but L21-7 shows that actual step existence is not yet checked. |
| D08 | `2026-12-09-publications-hold-blocked-and-plans-challenge.md` | Contradicted | Shape (iii) makes plans or rendered files the oracle. Shapes (i) and (ii) preserve the accepted publication as state. |
| D09 | `2026-12-09-a-correction-is-changed-or-refuted-on-open-ended-versions.md` | Strained | A diff cannot infer Changed versus Refuted or both clocks. The proposal must carry that intent explicitly. |
| D10 | `2026-12-09-a-publication-holds-fields-and-a-closed-reason.md` | Strained | Every editable block must decode into closed fields. Prose remains a queue-only note, never accepted file content for agents. |
| D11 | `2026-12-09-a-proposal-carries-one-support-set-with-labelled-sources.md` | Strained | The route must assign labels and evidence digests. A file or git author cannot supply them. |
| D12 | `2026-12-09-every-cleared-carries-a-witness.md` | Strengthened | File edits stay proposals until probes hold at submit and accept. A sync or merge never proves Cleared. |
| D13 | `2026-12-09-a-refuted-correction-needs-a-witness-or-is-benjamins-own.md` | Strengthened | The same proposal-only boundary preserves the witness and passkey requirements for Refuted. |
| D14 | `2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md` | Strengthened | Shape (ii) uses an authenticated `sync` CLI with the same scope. An unauthenticated file watcher or git merge is not another submit path. |
| D15 | `2026-12-09-agents-read-accepted-claims-only-when-they-ask.md` | Strained | `grep` and `cat` are on-demand, but the decision names CLI or read-only MCP. Markdown needs to be named and measured as another read surface. |
| D16 | `2026-12-09-a-passkey-touch-signs-each-decision.md` | Strengthened | The portal alone produces ruling assertions. No file edit, sync, merge or agent credential can sign a ruling. |
| D17 | `2026-12-09-benjamins-own-claims-take-two-steps-and-say-self-accepted.md` | Strengthened | A Benjamin edit still creates a proposal, followed by a separate signed accept and the self-accepted mark. |
| D18 | `2026-12-09-the-review-load-is-measured-before-it-is-capped.md` | Strained | Whole-file rewrites and duplicates can inflate the queue. Canonical no-op detection and source grouping are required; no bulk accept. |
| D19 | `2026-12-09-per-agent-numbers-are-on-a-private-page-not-the-pulse.md` | Untouched | Do not render private per-agent measures into the folder or public Markdown pulse. |
| D20 | `2026-12-09-the-pilot-has-no-offline-queue.md` | Contradicted | A local folder is a cached read, and a retained edit is an offline submit intent. Both need an explicit superseding decision and disconnect rules. |
| D21 | `2026-12-09-the-pilot-starts-with-six-reason-codes.md` | Strengthened | A block codec can and must use the same six closed reason codes rather than infer reasons from prose. |
| D22 | `2026-12-09-a-cleared-proposal-reuses-its-dependency-reason-code.md` | Untouched | The same schema and probe matching apply to file-originated Cleared proposals. |
| D23 | `2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md` | Strengthened | Exact duplicate submissions still close in one commit; different file claims remain pending and Behind. |
| D24 | `2026-12-09-unknown-is-not-a-claimable-state.md` | Strengthened | The decoder rejects Unknown as an edit. NotKnown remains a computed read answer, not an editable block state. |
| D25 | `2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md` | Untouched | File edits cannot issue rejections. The signed route keeps the closed return list. |
| D26 | `2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md` | Untouched | File timestamps remain untrusted input until the same submit-time check runs. |
| D27 | `2026-12-09-only-probes-on-cited-evidence-raise-a-plan-challenge.md` | Strained | Do not turn a general Markdown watcher into a scanner over all plans. Only cited evidence probes raise challenges. |
| D28 | `2026-12-09-the-pulse-counts-open-steps-of-active-goals.md` | Untouched | File and portal pulses derive from the same active-step read, never from a directory count. |
| D29 | `2026-12-09-adopt-the-recommended-screen-vocabulary.md` | Untouched | Render the same words. Draft, stale and rendered-through are sync metadata, not new claim states. |
| D30 | `2026-12-09-any-organization-admin-with-a-passkey-can-rule.md` | Strengthened | Portal and git permissions never grant ruling authority. The same admin and passkey check applies in code. |
| D31 | `2026-12-09-passkeys-stay-in-the-existing-postgresql-auth-store.md` | Untouched | Git signatures and file metadata do not replace or duplicate the passkey store. |
| D32 | `2026-12-09-plan-for-two-passkeys-from-the-start.md` | Untouched | File sync adds no unsigned recovery or alternate ruling path. |

## Three shapes compared

The original three are below, with the requested fourth. "Git" in the last row means ordinary git object storage and
refs, not beads' current Dolt journal.

| Shape | Authority and writes | What works | What breaks or costs | Verdict |
| --- | --- | --- | --- | --- |
| (i) Read-only Markdown projections | Hosted log; CLI and portal commands only | `grep`, `cat`, any editor for reading, simple rebuild, no second write reconciler | Needs renderer, entitlement filter, secret gate, watermark and disconnect semantics; D15 and D20 need amendment | Baseline inside the authorized spike |
| (ii) Editable files become SubmitProposal only | Hosted log; authenticated `sync` sends the same Propose payload at a named base | Ordinary editors, explicit review, optimistic concurrency, eventual projection | Identified-block codec, dirty races, authorship limits, secret gate, stale bases and offline intents | Authorized bounded spike after Goal 1 |
| (iii) Files are truth; log derives from git | Current Markdown and git history | No hosted reconciler and easy local custody | Cannot prove ruling, separate proposed from published, infer correction intent, or order merges safely | Reject; contradicts D08, D14, D16, D17, D20 and D30 |
| (iv) Typed append-only events in git | Git holds JSONL or one event file; domain still event-sourced | Local replay, content hashes, cloneable history, same command semantics can remain | Needs authoritative ordering, idempotent replay, entitlements, sync and secret handling; hosted subscriptions make it redundant | Alternative storage only, never a second authority; not the target once the log is hosted |

Shape (ii) has two very different implementations. Editing a rendered published file requires a three-way
comparison against its base, with all the dirty-file and formatter hazards above. The authorized spike should test
that form first because it is Benjamin's actual question. One immutable proposal file per intent is the fallback
if old-buffer races dominate, although it is closer to "Markdown as a proposal outbox" than to "the whole
knowledge base is editable in place".

Shape (iv) is not what the checked-out beads currently does. Beads says `.beads/issues.jsonl` is an export, not
the source of truth or canonical sync (`beads@b9fabb298:docs/core-concepts/sync-concepts.md:28-46`). Its event
journal is local, unversioned and unreplicated (`beads@b9fabb298:docs/reference/events-journal.md:569-579`).
Use it as evidence for the distinction between database, journal and export, not as proof that a shared git JSONL
log already works.

## Git and the event log: together or at odds

They work together when git stores or transports typed events and the domain still owns command validation,
ordering, rulings and folds. They fight when git merge becomes a command, a branch tip becomes publication, or a
committer name becomes the actor.

Git alone does not answer the T-17 pair `(validAt, knownAt)`. It can retrieve the bytes at a commit, but the
answer requires `validFrom`, `recordedAt`, correction type and the fold. Nor does a text diff say whether an edit
means `Changed`, `Refuted`, a new proposal or a ruling. It does not separate proposed from published, prove a
probe at submit and accept, bind an admin to a passkey, or make the two-event accept atomic with head and
receipt. Those can be stored as typed fields, but then a domain engine is still interpreting them. That is event
sourcing with CQRS over git, not "just git".

A local-only implementation with one writer could use shape (iv) and avoid Durable Objects and D1. That is a
credible smaller pilot, not a simplification to add beside the current one. It needs a new storage decision and
new answers for receipt retention, hosted credentials, remote probes and multi-writer order. No such adapter was
built or verified.

### What is lost without live sync

The folder becomes a historical snapshot. Agents miss accepted claims and withdrawals, prepare at old heads, and
can read bytes that the hosted system has since withdrawn. Proposals remain on one machine, and another machine's
portal cannot see them. A later `git pull` transports refs; it does not decide domain order, authorize a ruling,
or refresh a dirty working file.

A local service can keep a rendered folder fast-forwarded when these conditions all hold:

- one hosted log assigns event identity and per-item order;
- the subscriber resumes from a durable checkpoint and applies each event once;
- only that service writes published files in that folder;
- every proposal is a new immutable file with no shared index to merge;
- clean files are replaced atomically, while ordinary updates never overwrite dirty files;
- withdrawal instead quarantines any dirty published edit and writes the terminal stub;
- every file exposes the event watermark and stale state;
- reconnect replays withdrawal before any retained proposal can be submitted.

These conditions remove routine text conflicts. They do not prove the stronger sentence "merges never conflict".
Copied proposal ids, two renderers, changed schemas, contradictory claims and a human editing a published path
still conflict. The hosted aggregate resolves the semantic ones with head checks; it does not resolve the text
for you.

### Pull requests after the domain has its own review

A pull request must not review a knowledge claim a second time. Merging it cannot publish, because a GitHub
reviewer and merge button do not satisfy the domain's passkey ruling. Two approvals would also disagree about
which head and digest were reviewed.

Pull requests still fit changes to the renderer, schemas, CLI and sync service. They may optionally transport
proposal files for discussion or CI probes, but merge imports only pending proposals. Accepted projections can be
regenerated without a claim-review PR, or placed in a separate data ref where code branch protection does not
masquerade as a ruling. Beads similarly keeps its data pushes outside ordinary code branch review
(`beads@b9fabb298:docs/reference/protected-branches.md:6-11,40-47`).

## A synced local folder beside a web portal

Benjamin's added capture makes the hosted log the clean model. The local folder is a replica fed by a local
subscriber to the hosted event stream. The portal is another projection over the same reads. Neither has a
separate command vocabulary or publication path.

```text
                         SubmitProposal, signed rulings
agents and Benjamin  ───────────────────────────────────┐
                                                       ▼
                                               hosted event log
                                                       │
                                  outbox, replay, at-least-once delivery
                                                       │
                         ┌─────────────────────────────┴─────────────────────┐
                         ▼                                                   ▼
                 local sync service                                   web portal
                         │                                                   │
                         ▼                                                   ▼
             rendered Markdown folder                         queue, versions, pulse, editor
                         │                                                   │
                         └──────── same proposal and ruling routes ──────────┘
```

The portal's reads and writes are not a second knowledge system. A person edits the same typed proposal fields
and uses the same Propose route. An admin's Accept, Reject and Withdraw still require the passkey assertion. An
agent credential cannot rule
(`explorations/federated-knowledge/design/01-architecture.md:148-183,197-240`). The local sync service never
writes events by appending files directly.

### What "multiplayer" means

Multiplayer means an accepted event from any session becomes visible in the other views within seconds, with the
same revision and both clocks. A proposal submitted by one agent appears on Benjamin's queue. A signed acceptance
appears in the portal and then the folder. A withdrawal closes every later write to that item.

It does not mean keystroke co-editing, shared cursors, CRDT merges or two people changing one claim at once. The
concurrency unit is a command at a named head. Portal reads wait for their accepted stream version; the existing
`atLeast` mechanism and idempotent projections are the precedent
(`explorations/federated-knowledge/design/01-architecture.md:275-283`).

"Within seconds" needs a measured service objective. Portal read-your-write should be immediate after the command
receipt. Folder freshness is measured from hosted commit to atomic file replacement, and reported by percentile
rather than hidden behind the word realtime. No subscription transport or latency target is verified here.

### Decisions this model strains

D20 is the direct conflict. A synced folder is a cached read even when it contains no drafts. A retained editable
file is also an offline submit intent. D20 currently rejects both the offline queue and the risk of unrevoked
copies (`explorations/federated-knowledge/decisions/2026-12-09-the-pilot-has-no-offline-queue.md:24-34`). It
needs a superseding decision before this model enters the pilot.

D15 needs to name Markdown as an on-demand read beside CLI and MCP. D14 needs the local write to pass through the
scoped sync CLI. D05 supports the portal arriving after the domain and CLI rather than making an Obsidian vault
the first app. D08 requires both views to display accepted state, never their local file bytes as authority. D09
and D10 require proposal files to carry explicit correction intent and closed fields.

D06 supplies the optimistic base and per-item consistency boundary. D11 forbids trusting file authorship. D16,
D17, D30, D31 and D32 keep every ruling on the portal's signed route. D02 permits the pilot's one human with many
agent sessions; a second human reader or ruler still triggers the existing people and permission gates. D18
requires new write volume and freshness failures to be measured rather than hidden by batch acceptance.

### Withdrawal and disconnection

While connected, the subscriber applies `PublicationWithdrawn` by writing a `Withdrawn` tombstone, advancing the
watermark and refusing later file proposals for that item. It quarantines any dirty local edit out of `published/`
instead of preserving the old claim there. The portal shows the same terminal state. Deleting the file would make
the item look unchecked and would not erase copies anyway; a tombstone is clearer.

While disconnected, the folder keeps its last rendered bytes and marks the whole replica Stale with its last
event position and sync time. Reads are explicitly historical. New writes fail. If Benjamin amends D20 to permit
retained proposal intents, those intents stay local and visible, but nothing calls them submitted.

On reconnect, the service resumes after its checkpoint, applies every missed event once, and processes
withdrawal before retrying an intent. A withdrawn item rejects the retained proposal. Any other intent is
revalidated against the new head and current probes. The service cannot revoke bytes an agent copied, printed,
or retained in context while offline. That residual disclosure must be accepted in the new D20 decision or the
cached folder must not exist.

### A file changing under an agent mid-edit

The service holds the last rendered content hash and event position for every published file. If the current
hash is unchanged, it writes the next rendering by atomic rename. If the file is dirty, an ordinary update leaves
the agent's bytes alone, stores the incoming rendering separately, and reports a conflict with both bases. It
never merges two claim states by text. Withdrawal is the one exception: the dirty edit is quarantined and the
terminal stub replaces it. The formal model states the same rule at
`explorations/federated-knowledge/research/20-files-lane-gemini-two-way-projection-formal-model.md:65-70`.

This protects cooperating tools, not every editor. An editor can hold an old buffer and overwrite the new file
after the hash check. A lock that only the sync service honors cannot stop that editor. Per-proposal files are
therefore the robust write shape: the service never updates another session's draft, and published updates
arrive in different paths. Whole-folder editable projections remain vulnerable to this race even with a correct
AST.

### Does git-as-journal still earn a place?

Not as the journal of this target. The hosted log already supplies order, subscription, persistence and replay.
Adding a second git journal creates another head and another synchronization problem without improving freshness.
Use the hosted stream to update both projections.

Git can still hold versioned exports, backups and offline evidence. A renderer may commit its Markdown snapshots
so agents can inspect projection history, but those commits are not the event log. Shape (iv) remains a separate
local-only pilot architecture to consider by explicit decision, not a component of the hosted multiplayer
design. Beads makes the same boundary in practice: sync changes arrive outside its local journal, so consumers
re-baseline instead of treating git or Dolt transport as the journal
(`beads@b9fabb298:docs/reference/events-journal.md:549-579`).

## Where it enters the plan

**Goal 1, `knowledge-domain`.** Keep the core unchanged. Its 54 tests cover values, digest, fold, aggregate,
reads and proofs in memory (`explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md:47-64`).
A replica and hosted reconciler do not belong here. The independent existence check for a work item is the only
core change suggested by this lane, and it needs its own small contract and story before the aggregate is built.

**Separate spike between Goals 1 and 2.** Recommended: test the newly authorized edit path here, in the style of
Goal 1's in-memory tests. Generate edits of typed rendered rows and require each to become one `SubmitProposal`
draft or one named refusal, with no silent misreads. Include field swaps, key edits, copied and deleted rows,
added prose and broken tables, then repeat routine edits with `sed` and an editor. Research 17 proposes the same
kind of bounded experiment (`explorations/federated-knowledge/research/17-files-lane-opus-beep-prior-art.md:53-58`).
This uses the domain after it exists but does not widen Goal 1 or add a host to Goal 2.

**Goal 2, `knowledge-surfaces`.** Only a successful spike earns integration here. The host, routes, CLI and
projections appear in this goal. The plan is
`explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md:66-84`.
Keep shape (ii) out of the existing eleven host tests unless a new plan adds them. File-originated payloads still
need the real `Propose` route, plus explicit D15 and D20 decisions, entitlement and secret rules, and freshness.

**Goal 3, `knowledge-app`.** The portal belongs here, not the first file reconciler. The paired run can compare
typed CLI/MCP reads with `grep` and `cat` over the same accepted projection, counting response bytes, calls,
rescues and regressions. That gives the file read path a measurement instead of a preference.

**Fourth goal after a passing spike.** A `knowledge-files` goal can add the hosted subscriber, synced folder and
production portal integration. Do not start that broader goal before the bounded edit test. The new decision
explicitly leaves timing, file layout, in-place versus separate proposals and D20 open
(`explorations/federated-knowledge/decisions/2026-12-10-the-file-edit-path-gets-a-bounded-spike.md:33-48`).

## Open questions for Benjamin

1. **When should the authorized spike run?**
   - **Between Goals 1 and 2, in memory (Recommended).** Uses the real domain without broadening it, tests the edit
     path before host integration, and leaves Goal 2 able to stop cleanly if the spike fails.
   - **Inside Goal 2.** Exercises the real `Propose` route at once, but adds the codec, secret gate and offline
     policy to the host goal before the pure edit model is proved.
   - **As a fourth goal after Goal 2.** Cleaner package boundaries, but delays the write answer that the new
     decision asks the bounded spike to obtain.
   - **Replace the hosted pilot with a git-only local pilot.** Less hosted infrastructure, but reverses D04, D06
     and D20 and still needs ordering, signatures and remote probes.

2. **Which editing model should the spike test first?**
   - **Edit rendered typed blocks against their exact base (Recommended).** This is the question the new decision
     authorizes. Prior work found typed status edits clean, while per-proposal files remain the fallback if
     old-buffer races dominate. The supporting lane is
     `explorations/federated-knowledge/research/17-files-lane-opus-beep-prior-art.md:41-58`.
   - **One immutable proposal file per intent, explicit `sync`.** Avoids shared indexes and most merge races, but
     tests a Markdown proposal outbox rather than in-place editing of the knowledge base.
   - **Reverse the spike decision and keep files read-only.** Avoids the second write path, but gives up the write
     experiment Benjamin just approved.

3. **What should happen to cached files on withdrawal and disconnection?**
   - **Tombstone and quarantine dirty edits on replay, Stale offline, block writes (Recommended).** Shows the
     terminal domain state when caught up, makes stale bytes explicit, and revalidates retained intents after
     reconnect. Copied bytes still cannot be recalled.
   - **Delete the published file on withdrawal and forbid all offline reads.** Reduces retained bytes in the managed
     folder, but loses the distinction between Withdrawn and Not checked and still cannot erase other copies.
   - **Keep serving the last accepted file offline.** Simplest local behavior, but contradicts withdrawal and should
     not be accepted for agent use.

4. **What freshness should "multiplayer" promise for the local folder?**
   - **p95 within 5 seconds of hosted commit (Recommended).** Fast enough for consecutive agent sessions, while the
     portal keeps immediate read-your-write through `atLeast`. Measure and publish failures.
   - **p95 within 30 seconds.** Cheaper polling and fewer connections, but more stale reads between related
     sessions.
   - **p95 within 60 seconds.** Simplest background sync, with a correspondingly larger stale window.
   - **No numeric objective.** Ship only an explicit Stale watermark and measure before choosing a target.

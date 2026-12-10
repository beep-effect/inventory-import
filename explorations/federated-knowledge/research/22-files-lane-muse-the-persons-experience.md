---
type: Research
title: "Lane 22, Muse Wonder 1.0: files as the editing surface, the person's experience"
description: "What a person and an agent see when knowledge is also Markdown files, reconciled into proposals."
---

# Lane 22, Muse Wonder 1.0: files as the editing surface, the person's experience

This lane serves the capture of 2026-12-09, files as the editing surface. It builds on lane 02, the product,
and lane 13, enterprise ACLs and curation UI. It answers only the person's and the agent's experience.
The technical reconciler, the syntax tree and the tool-count evidence belong to the sibling lanes.

The settled product holds throughout. A person or an agent proposes an evidence-backed claim about a work
item. A reviewer publishes it with a passkey touch. A correction keeps both what was true and what was known.
The screen words are settled, for example Waiting, Published, Returned, Needs you, Behind, Challenged and
Could not check. The first rule holds too: the app proposes and the person decides, and no value changes
silently. A file edit may propose. It may never publish by itself.

## Verdict

Files should be editable into proposals, and the event log should stay the source of truth.

Read-only files waste the one gain the capture names. Agents already read and edit Markdown well with grep
and bash, and a person already trusts a text editor. A read-only rendering forces both back through a form
for a one-line change of state, and the file becomes a report nobody writes in.

Files as the source waste the pilot. If saving a file published a claim, the passkey ruling, the probe
recheck at accept, and the head and digest checks would all sit after the fact. The file would also have to
carry two clocks, corrections and a withdrawal in a form a stray sed could rewrite without a trace. The
shipped systems in this lane that made files the source have no reviewer at all. The shipped systems that
added a second writable copy beside files spent their effort on conflict repair.

The middle course keeps both gains. The published file is a clean projection of accepted versions only.
Pending work lives in a separate proposals file beside it. A sync command reads edits in the proposals file
through identified blocks, turns each sound edit into a proposal on the log, and says in plain words what it
did and what it refused. The app's Needs you queue stays the place where a ruling happens. The files catch
up when the renderer writes the next published version.

For this course to be honest, five things must be true wherever the person looks. The published file shows
accepted versions only and says Withdrawn where a withdrawal stands. The proposals file and the sync receipt
say Waiting, name Needs you, and never say Published. The app's own list and the queue use the same words as
the files, so a claim is Waiting or Published or Returned in all three places. A refusal names the block, the
line and the value, and the one fix. And saving a file is never the moment a claim becomes true: the moment
is a passkey touch in the app, and every surface the file world touches says so.

## Candidate renderings

The fixture is T-17, as the spine holds it. Version 1 says Blocked from 1 Dec 09:00, learned 1 Dec 12:00,
waits on pull request 1509. Version 2 says Cleared from 2 Dec 10:00, correction It changed, learned 3 Dec
09:00, with probe PullRequestState 1509 Merged holding. The publication is withdrawn on 4 Dec 09:00. A third
claim waits as a proposal below. Each candidate shows the same facts. The words Blocked, Not blocked,
Waiting, Published, Withdrawn, It changed and Could not check are the settled screen words.

### Candidate A: prose first, block id at the end of the sentence

```markdown
---
item: goals/t-17#1
head: 2
answer: Not blocked
---

# goals/t-17#1

goals/t-17#1 is blocked from 1 Dec 09:00: waits on pull request 1509. ^v1
Learned 1 Dec 12:00. Evidence: pull request 1509 at head a1b2c3d (Independent).

goals/t-17#1 is not blocked from 2 Dec 10:00: pull request 1509 merged. ^v2
It changed. Learned 3 Dec 09:00. Probe: PullRequestState 1509 Merged, Holds.

Withdrawn 4 Dec 09:00. Nothing after this line is a published claim.

> Waiting: goals/t-17#1 is blocked from 5 Dec 09:00: check Forms fails. ^p9
> Evidence: check run 881 at commit e4f5a6b (Self-sourced). Probe: Could not check.
```

This is the pleasantest to read. It is the sentence the app already renders, so the file and the screen say
one thing. The block id sits at the end of the paragraph, as Obsidian places its block ids, so a link can
name one version. It is also the weakest to edit by machine. A sed that fixes a date or a pull request number
still parses. A sed that rewrites the sentence in the agent's own words, or turns blocked into not blocked,
breaks the one template the reconciler can read, and the refusal can only say the sentence did not match.
Hand editing invites the same drift. Prose is the rendering of a claim, not its record, under the settled
rule that a publication holds fields and a closed reason. Candidate A makes prose the record.

### Candidate B: one block per claim, fixed field lines, block id on its own line

```markdown
---
item: goals/t-17#1
head: 2
answer: Not blocked
---

# goals/t-17#1

## Published

### Version 1
^v1
- state: Blocked
- reason: WaitsOnPullRequest 1509
- from: 2026-12-01T09:00:00Z
- learned: 2026-12-01T12:00:00Z
- evidence: pr:1509@a1b2c3d (Independent)

### Version 2
^v2
- state: Cleared
- reason: WaitsOnPullRequest 1509
- from: 2026-12-02T10:00:00Z
- learned: 2026-12-03T09:00:00Z
- correction: Changed
- probe: PullRequestState 1509 Merged = Holds

### Withdrawn
- at: 2026-12-04T09:00:00Z
- note: Withdrawn. No published claim after this block.

## Waiting

### Proposal p9
^p9
- state: Blocked
- reason: CheckFailing Forms
- from: 2026-12-05T09:00:00Z
- head: 2
- evidence: check:881@e4f5a6b (Self-sourced)
- probe: CheckConclusion Forms e4f5a6b = NotChecked
```

This is less pleasant to read and far safer to edit. Each claim is one block with one id on its own line, so
deleting or duplicating an id is visible in a diff. Each field is one line, so a targeted sed touches one
fact: `sed -i 's/- state: Blocked/- state: Cleared/'` inside one block is a sound edit, and a sed that
rewrites a reason to words outside the closed list fails on that line, with that line named in the refusal.
A person can still read it top to bottom, because the order is the version order and the headings say
Published and Waiting in the settled words. The cost is real: nobody writes this for pleasure, and a person
who reflows the bullets or drops a hyphen has made an edit the reconciler must refuse. The refusal words in
the next section exist for exactly that case.

Candidate B is the recommended published rendering, with one change from the sketch above. The Waiting
section should not live in this file at all. The next sections give the reason and the separate file.

### Candidate C: the ledger in frontmatter

```markdown
---
item: goals/t-17#1
head: 2
versions:
  - id: v1
    state: Blocked
    reason: { code: WaitsOnPullRequest, number: 1509 }
    validFrom: 2026-12-01T09:00:00Z
    recordedAt: 2026-12-01T12:00:00Z
  - id: v2
    state: Cleared
    reason: { code: WaitsOnPullRequest, number: 1509 }
    validFrom: 2026-12-02T10:00:00Z
    recordedAt: 2026-12-03T09:00:00Z
    correction: Changed
withdrawn: { at: 2026-12-04T09:00:00Z }
proposals:
  - id: p9
    state: Blocked
    reason: { code: CheckFailing, check: Forms }
    validFrom: 2026-12-05T09:00:00Z
    head: 2
---

# goals/t-17#1

Read the frontmatter. This body is a note for people only.
```

This is the most exact for a machine and the worst for a person. The body and the record have come apart, so
a person reading the page learns nothing, and a person editing the body has edited nothing that counts. YAML
also parses dates, booleans and numbers by its own rules, so a hand edit can change a type without changing
a visible word, and a sed across an indented list can break the whole file at once. Basic Memory accepts
this trade for notes a person owns outright, where files are the source. This product has a reviewer and a
log, so it should not pay it.

### Which survives an agent's sed, and which a person still likes

Candidate A wins on reading, Candidate B wins on editing, Candidate C wins on neither for this product.
A survives only the sed that changes a value inside the one sentence template. B survives any sed that keeps
one field per line inside one identified block, which is the shape agents actually produce with grep, sed and
patch. B is still pleasant enough to read because the headings and the field names are the settled words,
and because the published file stays short: one block per version, no agent prose, no notes. The pilot
should render published files as B, and should render the sentence of Candidate A as the first line under
each version heading once the app exists, so the file reads as the screen reads. That line is a rendering.
The field lines stay the record the reconciler reads.

## What the person is told

After saving, the person needs a receipt at the place they saved, not a treasure hunt. Three places were in
the brief: a line printed by a sync command, a status file beside the file, and a comment block written back
into the file. Only the first should be the receipt.

The sync command's printed lines are the receipt, because they are said at the moment of saving, they can
name the block, the line and the value, and they leave the file clean. A status file beside the edited file
is a second receipt that drifts: it survives after the next edit, after a ruling, and after the renderer
rewrites the published file, and a person who finds it a week later cannot tell which save it belongs to. A
comment block written back into the file is worse. It grows the file on every save, it sits where a sed will
eventually rewrite it, and it makes the proposals file carry its own history badly. The published file keeps
one machine line only, its head in frontmatter, which the renderer owns. The proposals file keeps no receipt
at all. A proposal that was taken is removed from it by the next render and shown in the app, and a proposal
that was refused stays in it, unchanged, so the person can fix the named line and save again.

The canonical place a proposal waits is still the app's Needs you queue and the proposer's own list. The file
receipt should say so, and should never use the word Published for work that only waits.

The command is written here as `bun run beep knowledge sync-files`, beside the settled propose command. Its
exact name is an open question below. Each line below is one situation, printed once per block.

| Situation | Exact words the sync command prints |
| --- | --- |
| Edit accepted as a proposal | `goals/t-17#1, block ^p9: taken as a proposal. It is Waiting in Needs you. It is not Published.` |
| Second block also accepted | `goals/t-17#1, block ^p10: taken as a proposal. It is Waiting in Needs you. It is not Published.` |
| Nothing changed since the last sync | `goals/t-17#1: nothing changed. No proposal was made.` |
| Base was stale, the head moved | `goals/t-17#1, block ^p9: not taken. It was prepared against head 2 and the item is at head 3 (Behind). Read the published file, fix the head line, and save again.` |
| Block id missing | `goals/t-17#1, line 41: not taken. This block has no id line. Add one line like ^p11 above its field lines, and save again.` |
| Block id duplicated | `goals/t-17#1, block ^p9: not taken. The id ^p9 appears twice, at lines 41 and 58. Give one block a new id, and save again.` |
| State outside the closed list | `goals/t-17#1, block ^p9, line 43: not taken. "- state: Stuck" names no claimable state. Use Blocked or Cleared.` |
| Reason outside the closed list | `goals/t-17#1, block ^p9, line 44: not taken. "- reason: WaitsOnTeam" names no reason in the closed list. Use one of the six reasons, for example WaitsOnPullRequest.` |
| Start later than the save time | `goals/t-17#1, block ^p9, line 45: not taken. The from time 2026-12-09T10:00:00Z is later than now. A proposal cannot start in the future.` |
| Cleared from an agent with no probe | `goals/t-17#1, block ^p9: not taken. A Cleared claim from an agent needs a probe that Holds. Add a probe line, or ask Benjamin to propose it himself.` |
| Probe could not check | `goals/t-17#1, block ^p9: not taken. The probe answered Could not check. Nothing could look, so this claim cannot be taken yet. Save again when the probe can answer.` |
| Probe fails | `goals/t-17#1, block ^p9: not taken. The probe answered Fails. A claim whose probe fails raises a challenge in the app instead. This edit made no proposal.` |
| Evidence pointer cannot be read | `goals/t-17#1, block ^p9, line 46: not taken. The evidence pr:9999@a1b2c3d cannot be read. Check the pointer and save again.` |
| Item has a version and no correction named | `goals/t-17#1, block ^p9: not taken. This item already has a published version. Name a correction, It changed or It was wrong, and save again.` |
| First claim names a correction | `goals/t-17#1, block ^p9: not taken. This item has no published version to correct. Remove the correction line, and save again.` |
| Correction refutes an unknown version | `goals/t-17#1, block ^p9: not taken. It refutes version 7, and this item has no version 7. Name a published version, and save again.` |
| Item is withdrawn | `goals/t-17#1, block ^p9: not taken. This item is Withdrawn. It takes no more proposals.` |
| Whole file | `Sync done: 2 taken as proposals, 3 not taken, 1 file with nothing changed. Nothing here is Published.` |

Three rules make these words honest. First, the last word of a taken line is never Published; it is Waiting,
with the queue named. Second, every refusal names the block or the line and the value, and ends with the one
action that fixes it, because a refusal without a next step is the failure the first rule forbids. Third, a
refusal changes nothing: no proposal is made from part of a block, and the sync prints the whole count at the
end, so a person who fixed one line can see whether the rest of the file went through.

An agent reads the same lines. They are plain enough for a person and fixed enough for a script to match on
the block id and the words not taken. The exit code should be zero when every block was taken or nothing
changed, and non-zero when any block was not taken. That split is a proposal below, not settled words.

## Pending against published

The lie to avoid has one shape: the file shows the edit as if it were published while it is only proposed.
Four shipped shapes were checked for keeping the two apart in plain text.

Inline suggestion marks, as in CriticMarkup `{++new++}`, `{--old--}` and `{~~old~>new~~}`, keep one file and
show the change in place. They are readable without a tool, and editors exist for them. They fail here for
two reasons. A claim is a whole block of fields, not a word in a sentence, so the marks would wrap every
field line and the block id itself. And a skim reader sees the new words in the published text with marks
they can miss, which is the lie in a smaller font.

A pending section in the same file, Candidate B as sketched, is honest if the heading is read. It is the
second best shape. Its weakness is distance: the published answer sits at the top, the waiting claim sits
below a heading a tired reader may not reach, and one file then holds two answers to the question what is
true of this step. Agents also grep the file for a state line and can match the waiting one first.

A git branch or pull request per edit keeps published files clean and gives review for free, as docs-as-code
teams get from GitBook, Mintlify and Docusaurus workflows. Here it hides the per-proposal facts the ruling
needs: each proposal carries its own head, digest and probes, and one branch holding three proposals makes
Benjamin rule on a diff when the product asks him to rule on one claim with one touch.

A separate proposals file keeps the two apart by place, not by marks. The recommendation is this one.

The published file, for example `goals/t-17-1.knowledge.md`, holds accepted versions only, rendered as
Candidate B. The proposals file beside it, `goals/t-17-1.proposals.md`, holds waiting blocks in the same
field shape, each under a heading that says Waiting, with one extra line naming the head it was prepared
against. A person or an agent edits only the proposals file. The sync command turns sound blocks into
proposals and leaves refused blocks in place for fixing. When Benjamin publishes one, the next render moves
that block's facts into the published file as a new version and removes it from the proposals file. When he
returns one, the block stays out of both files and the own list shows Returned with the return reason.

Wikipedia's pending changes is the shipped proof that readers can be shown the last accepted version while
an edit waits for a reviewer, and that the waiting edit needs its own surface with Accept and Revert on it.
This recommendation copies that split into files: the published file is the stable version every reader and
every grep sees, and the proposals file is the pending surface. Nobody who opens the wrong file by accident
can mistake a waiting claim for a published one, because the file's name, its heading and the sync receipt
all say Waiting.

## Review

The reviewer can prepare a ruling from a file. The reviewer cannot rule from a file. The ruling stays in the
app, with a passkey touch.

What a file can hold is intent. A reviewer working in an editor could add one line to a waiting block, for
example `- ruling-intent: accept`, or sort the proposals file and add a note beside a block. The sync command
can carry that intent into the app as a mark on the queue row, for example ready to publish. It must not turn
the intent into a ruling, and the receipt should say so in the same words as any proposal: taken as intent,
not ruled.

What is lost if the ruling itself moves into a file is the whole signing design. A passkey assertion signs
one ruling digest at one head with one touch, and the accept rereads the probes at that moment. A saved file
line signs nothing, names no key, and can be written by any process that can write the file, including the
agent whose claim is being ruled on. The head it was written against can move before the sync runs, so the
file ruling lands as a stale accept, which the domain refuses as HeadMoved in the app. The digest can change
the same way. A file also has no place for the signing page's words, which say what will be signed, show each
probe as Holds, Fails or Could not check, and warn when no Independent source backs the claim.

What is lost if the reviewer may not even prepare intent in a file is smaller, and real. Benjamin thinks in
editors, and a queue he can only work in the app costs him the pass he would naturally make while reading
the proposals file: marking two rows ready, and one row as needing another look. The intent line recovers
that pass without moving authority. What is lost the other way, app only with no intent line, is that his
editor pass is thrown away and re-done with clicks.

| Route | What it keeps | What it loses |
| --- | --- | --- |
| Rule in the app with a passkey (settled) | One signed ruling per claim, probes reread at accept, head and digest checked at the touch | The reviewer's editor pass, unless an intent line carries it in |
| Rule from a file line | Work in any editor, batch marks in one save | The signature, the probe rerecheck, the head check at the moment of ruling, and the bar on an agent ruling on its own claim |
| Intent in a file, ruling in the app (recommended) | The editor pass, as queue marks, with the signed ruling untouched | One extra word to explain: intent is not a ruling |

## The agent's instructions

An agent with bash and no memory tool needs the whole contract in the file it already reads. The draft below
is 18 lines. It assumes the published and proposals files of the sections above and the settled propose scope.
It says where to grep, how to propose, and what never to touch.

```markdown
## Knowledge files
- Published claims live in `*.knowledge.md` files. They are read-only for you.
- Read them with grep and cat. Do not load a memory tool for them.
- To propose, edit only the matching `*.proposals.md` file beside the published file.
- One claim is one block: a heading, one id line like ^p12, then one field per line.
- Keep the id line. A block with no id, or an id used twice, is not taken.
- Copy the head line from the published file. A stale head is refused as Behind.
- Use only Blocked or Cleared, and one of the six closed reasons. No other words are taken.
- A Cleared claim needs a probe line naming the dependency, or it is not taken.
- Cite evidence as pointers, for example pr:1509@<head> or plan:<goal>#<step>@<commit>.
- Never write your own prose into a claim. Fields and pointers only.
- After editing, run `bun run beep knowledge sync-files` and read every line it prints.
- Taken means Waiting in Needs you. It never means Published.
- If a block is not taken, fix the named line and run the sync again. Do not edit around it.
- Never edit a `*.knowledge.md` file, its frontmatter, or its head line.
- Never delete a version block. A correction is a new block in the proposals file.
- To withdraw or to rule, stop. Only Benjamin rules, in the app, with a passkey.
- If the sync cannot run, say so. Do not queue the edit or write it anywhere else.
```

Two lines do the most work. The read-only line for published files stops the commonest agent error, which is
fixing the record instead of proposing. The taken-means-Waiting line stops the second, which is reporting a
proposal to the user as a fact. Both errors are silent without these lines, and both are the lie this lane
exists to prevent.

## Where it has hurt

Two-way file sync has hurt users in shipped products in three repeatable ways. Each incident below names the
product, what the user lost, and the rule it teaches this product.

### Logseq: the files stopped being the record, and the export would not carry the graph back

Logseq began as plain Markdown files. Its database version makes a SQLite database the record, and Markdown
becomes an export and a one-way mirror. The mirror's own architecture record says editing the mirrored files
does not update the graph, and the export drops block properties and newer tags, so there is no clean way
back to the file version. Reports of the migration add pages arriving empty on import. What users lost was
not a feature. It was the belief, held for years, that the folder on disk was the thing. Sources:
https://www.xda-developers.com/logseq-moved-notes-out-of-markdown-files-why-im-sticking-with-obsidian and
https://www.tryorbye.com/products/logseq/issues/go-back-to-og and
https://baalda.com/blog/logseq-team-knowledge-base

The rule: never let a rendering quietly stop being writable, or a writable file quietly stop counting. If
files are proposals only, say so in the file name, in the heading, and in every receipt, from the first day.
A change of authority that users learn from an export's gaps is a breach, not a migration.

### Obsidian Sync: two writable copies of one note, merged by text, duplicated the text

Obsidian keeps a vault as plain files, which is its strength. When the same note changes on two devices
before either syncs, Sync merges Markdown with a text merge, and users report sections duplicated inside
one file. Since version 1.9.7 the user may instead choose a conflict file, which keeps the remote version in
place and puts the local edit in a second file with a conflict name. The older copy is not lost, but the
person must merge by hand, and non-Markdown files still resolve by last writer wins. Sources:
https://forum.obsidian.md/t/obsidian-sync-incorrectly-duplicates-sections-of-files/94732 and
https://obsidian.md/help/Obsidian+Sync/Conflict+resolution (help page fetched; its body was not verified
beyond the search result).

The rule: two writable copies of one claim will conflict at the text level, where the product cannot tell a
duplicated paragraph from an intended one. This product has one writable proposals file per item and one
renderer-owned published file, and no second editor may write the published file. That is the conflict case
designed out, not resolved.

### GitBook Git Sync: the editor and the repository both write, and sync pauses on the clash

GitBook's Git Sync is the nearest shipped two-way case: edit in the web editor or commit in the repository,
and each side writes the other. When both sides edit while sync is behind, the result is a conflict that
pauses sync until a person resolves it, by keeping one side or by merging in git and pushing again. The
block editor also rewrites Markdown on the way through, so a one-line edit can return with changed list
markers and template tags, and reconnecting a repository has wiped sections in reported cases. Sources:
https://tutorials.dodatech.com/quick-fix/gitbook-github-sync/ and
https://valoryx.org/blog/why-git-sync-breaks/ and
https://readmefeed.com/articles/managing-the-friction-of-bidirectional-git-sync-in-gitbook-c76f6ab4

The rule: a second writable surface must never rewrite the first surface's text on a round trip. The
renderer writes the published file in one fixed shape, the sync command never rewrites a proposals block it
has read, and a refused block stays byte for byte as the person saved it. Mintlify and Docusaurus avoid this
pain by keeping one writer: git holds the files, review is a pull request, and the site only renders. This
product copies that part. Its files have one writer each, and review is the app, not a merge.

A fourth, smaller case is worth one line. Notion now offers a Markdown content API for reading and updating
pages, after years in which export to Markdown dropped database views, formulas and relations and could not
be imported back as the same workspace. The API recommends targeted search-and-replace updates over whole
page replacement. Sources: https://developers.notion.com/guides/data-apis/working-with-markdown-content and
https://developers.notion.com/reference/update-page-markdown (not verified beyond the search result for the
export losses). The rule copies directly: the sync should read one identified block at a time, never the
whole file as one replacement.

## Findings

- L22-1: Obsidian places a block id at the end of a paragraph as ` ^block-id`, and links name it as
  `[[Page#^block-id]]`. A block id on its own line above fixed field lines is a small step from that shipped
  shape. Source: https://obsidian.md/changelog/2020-10-19-desktop-v0.9.5/
- L22-2: Obsidian Sync merges conflicting Markdown edits as text by default, users report duplicated
  sections, and a conflict file is the opt-in alternative since 1.9.7. Two writable copies of one text are
  the incident, in every report. Sources:
  https://forum.obsidian.md/t/obsidian-sync-incorrectly-duplicates-sections-of-files/94732 and
  https://www.dsebastien.net/obsidian-search-beyond-the-basics-version-history-cli-mobile-and-performance/
- L22-3: Logseq's database version makes the database the record. Its Markdown mirror is one-way and lossy
  by design, editing the mirror does not update the graph, and the Markdown export drops block properties
  and newer tags, with no clean path back to the file version. Sources:
  https://baalda.com/blog/logseq-team-knowledge-base and
  https://www.tryorbye.com/products/logseq/issues/go-back-to-og
- L22-4: GitBook Git Sync is bidirectional between its editor and a git repository, detects a clash when
  both sides edit, and pauses sync until a person resolves it. Sources:
  https://tutorials.dodatech.com/quick-fix/gitbook-github-sync/ and https://valoryx.org/blog/why-git-sync-breaks/
- L22-5: CriticMarkup marks suggested edits inline as `{++added++}`, `{--deleted--}` and `{~~old~>new~~}`,
  readable in plain text. It marks words in prose, so it fits a sentence and not a block of fields. Sources:
  https://musset.app/guide/track-changes/ and
  https://marketplace.visualstudio.com/items?itemName=DJRHails.criticmarkup
- L22-6: Wikipedia's pending changes holds an edit back from readers until a reviewer accepts or reverts it,
  on its own review surface. Readers keep the last accepted version. That is the shipped split this lane
  copies into two files. Source: https://en.wikipedia.org/wiki/Wikipedia:Reviewing_pending_changes
- L22-7: Notion's Markdown API reads and updates page content as Markdown, and its update endpoint recommends
  targeted search-and-replace over replacing the whole page. Source:
  https://developers.notion.com/reference/update-page-markdown
- L22-8: Basic Memory makes plain Markdown files the source of truth, with a database reconciled from the
  bytes on disk, and no reviewer between a save and the graph. That is files as the source, working as
  designed, for a product with no publication step. Source: basic-memory:NOTE-FORMAT.md:3 and
  basic-memory:docs/DOMAIN_MODEL.md:211
- L22-9: Beads keeps its record in a Dolt database and treats `.beads/issues.jsonl` as an export beside it.
  The export is for reading and handoff, not the writable surface. That is the published file's shape here.
  Source: beads:README.md:170
- L22-10: The claude-obsidian vault tooling stops a write when a note changed during planning, by a
  fingerprint check, instead of overwriting the person's edit. A fingerprint or head check at the moment of
  writing is a shipped habit. Source: claude-obsidian:README.md:221 (line read in the checkout; the
  transaction reference page was not verified).
- L22-11: Foam, Dendron, Anytype, Tana and Roam were named in the brief. Their file and block behaviour was
  not verified in this lane, beyond their general shape as Markdown or block editors. No finding here rests
  on them. Source: not verified.

## Open questions for Benjamin

1. **Should files be editable at all, and into what?**
   - Recommended: files editable into proposals, the log as the source. It keeps the bash gain for agents and
     the editor gain for Benjamin, and keeps the passkey ruling as the only publisher.
   - Files read-only renderings. Safer on paper, and it gives up the one gain the capture asked for.
   - Files as the source, with the log reconciled from saves. It gives up the signed ruling as the gate.
2. **Where do waiting claims live in the files?**
   - Recommended: a separate proposals file beside each published file. The split is by place, so no skim
     reader and no grep can mistake Waiting for Published.
   - A Waiting section in the same file. One file to open, and two answers in it.
   - Inline CriticMarkup in the published file. Shows the change in place, and puts the lie in a smaller font.
3. **What is the sync command called, and what does its exit code mean?**
   - Recommended: `bun run beep knowledge sync-files`, exit zero only when every block was taken or nothing
     changed. Agents already script around the propose command, and a non-zero exit is the signal they read.
   - `bun run beep knowledge propose --from-files`. One verb for both routes, and a longer command to teach.
   - No exit code contract; the printed lines only. Simpler, and scripts must parse words.
4. **May the reviewer prepare intent in a file?**
   - Recommended: yes, an intent line in a waiting block, carried into Needs you as a mark, with the ruling
     still one passkey touch in the app. It keeps his editor pass and moves no authority.
   - No file intent; the app only. One surface to learn, and his editor pass is done twice.
   - Full ruling from a file. It loses the signature, the probe rerecheck and the head check, and lets any
     writer of the file rule. Listed so the cost is on record.
5. **When does the file surface enter?**
   - Recommended: after the CLI propose route is proven, as a second front end on the same SubmitProposal
     command, in the surfaces goal or the one after. The domain and its refusals stay one set.
   - In the first goal, beside the domain. The renderings would be tested before any caller exists.
   - Not in the pilot; revisit when a second person edits. It waits for the reader who may never come.






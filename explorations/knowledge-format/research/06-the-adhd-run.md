---
type: Research
title: "The ADHD run: 34 ideas from five providers, scored, clustered and the top three attacked"
description: "Five lanes on five providers each wrote ideas under one cognitive frame; three judges scored all 34 on novelty, viability and fit, twelve were flagged as traps, and the three best (a link written once with its inverse printed, a decision frozen once answered, a packet as a saved question) were deepened and attacked against the real repository."
from: explorations/knowledge-format
---

# The ADHD run

Benjamin asked for an `/adhd` run over the options, on a mix of providers. This is its output in the skill's
shape: the brief, the wide set by cluster with each idea's scores, the traps, and the top three deepened.

## Brief

**The problem given to every lane.** The repository's 937 documents need a standard that gives four things: a
declared shape per type, typed checked links, terms with identifiers, and questions over the graph. A type is an
Effect Schema and the check is our own command; three layouts are open; one glossary covers working words and
trade words. Each lane was told to write ideas, not to judge them.

**The lanes.** Each ran alone and saw no other lane's ideas.

| Lane | Provider and effort | Frame | Ideas |
| --- | --- | --- | --- |
| muse | Muse Wonder 1.0, xhigh | A regulator who must sign it off | 6 |
| grok | Grok 4.7, xhigh | A competitor trying to break it | 6 |
| astra | GPT-6.2 Astra, high | Inversion: what would make it fail | 8 |
| fable | Fable 5.2, high | Remove the load-bearing assumption | 8 |
| agy | Gemini 4 Neon, xhigh (Antigravity) | $0 budget, one hour | 6 |

Benjamin named "gpt 6 astra"; the routing file marks GPT-6 Astra superseded, so GPT-6.2 Astra ran. The Muse and
Antigravity lanes ran through their own command lines after the delegate route refused to start them; the Grok
lane's ideas came from a session with no X search, and its X search ran separately
([report 04](04-what-practitioners-say.md)).

**The focus.** Three judges (Claude Opus 5.5, each with one lens: the builder, the daily reader, the sceptic)
scored every idea 0 to 10 on novelty, viability and fit; the number kept is the median of the three. The weighted
score is 0.35 novelty + 0.40 viability + 0.25 fit. An idea is a trap when two of three judges flagged it. A fourth
agent clustered the ideas by angle and named the ideas two lanes had both written. The top three ideas that were
neither a trap nor a duplicate of a better one were deepened, and each sketch was then attacked by a sceptic
reading the real repository. The Gemini lane returned after the first 28 were scored; its six were scored
afterwards by the same three lenses and the same rubric, and none entered the top three.

## The wide set

Each row: the idea, then novelty, viability, fit and the weighted score. **Trap** marks the twelve flagged ideas.

### Write it once and compute the rest

Each fact has one written home; inverses, statuses, lists and every generated file are derived from it.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **astra-8** A relation is stored once, on the document that asserts it, and its inverse is generated. | 4 | 9 | 8 | **7.00** |
| **fable-4** No fact a document could compute may be written in it: `state: superseded`, an exploration's `goals:` and every backlink are refused and printed by a command. | 6 | 7 | 8 | 6.90 |
| **grok-6** OKF and a Vault-LD context are emitted as lossy views; our check still refuses what both specs tell a reader to accept. | 6 | 7 | 6 | 6.40 |
| **agy-2** The kind of a link goes in the Markdown link's own title (`[prior ruling](x.md "supersedes")`), so the 5,440 body links become typed where they stand. | 7 | 6 | 6 | 6.35 |
| **grok-3** A checked link is a frontmatter field of kind and path; a body link is prose the check does not believe. | 3 | 8 | 8 | 6.25 |
| **agy-6** Frontmatter keys are flat and prefixed (`rel.supersedes:`, `term.use:`), so `rg` is a query. | 4 | 7 | 7 | 5.95 |
| **grok-5** The JSON-LD context and the SHACL are generated inside the check, which fails if one was edited by hand. | 2 | 9 | 6 | 5.80 |
| **muse-6** The generated Turtle, SHACL and context are committed, with a byte-compare and a re-parse in the check. | 2 | 9 | 6 | 5.80 |
| **fable-1** A document type is a two-way codec: decode then encode must give the file back byte for byte. **Trap** | 8 | 3 | 5 | 5.25 |

`fable-4` and `astra-8` are one idea said by two lanes; so are `grok-5` and `muse-6`.

### The question is the law

A question over the graph is written as a checked law, with a result it must return and a case it must fail.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-5** A packet is a saved question, not a folder: whatever a `from` or `decides` link reaches; each invariant is a question with a must-fail fixture. | 7 | 6 | 8 | 6.85 |
| **grok-4** Shape, link, term and the superseded-goal question run as one pure function in our own check. | 3 | 9 | 8 | 6.65 |
| **astra-4** Every graph query's test names a result it must return, a near miss it must exclude, and the sequence of link kinds. | 4 | 8 | 7 | 6.35 |
| **muse-5** The check writes a signed register of every refusal. **Trap** | 4 | 5 | 2 | 3.90 |

### The past is frozen

A decision or a claim is a dated event; work that stands on a changed basis is found.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-8** A decision is frozen once answered: the check refuses a change to its Question and Answer, so a change of mind is a new file with a `supersedes` link; who chose and who recommended are fields. | 5 | 8 | 8 | 6.95 |
| **fable-6** Every citation pins the hash of the Answer it rests on. **Trap** | 8 | 3 | 4 | 5.00 |
| **muse-1** A goal citing a superseded decision is refused unless a dated acknowledgement names the replacement. **Trap** | 4 | 5 | 6 | 4.90 |
| **muse-2** A research claim carries a re-verify date, and the check fails when an active goal cites an expired one. **Trap** | 6 | 3 | 3 | 4.05 |

### The identifier is not the path

A document is named by an identifier; paths and code comments point at it, so a move cannot silently retarget.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-3** A document's identifier comes from the identity composer that names a schema, and code carries a typed pointer in place of a path in a comment. | 7 | 5 | 8 | 6.45 |
| **astra-5** A folder move is validated by resolving every Markdown and code citation before and after it and comparing the targets. | 6 | 7 | 6 | 6.40 |
| **grok-1** Each document gets a stable identifier minted in the schema module; the path is a lookup. | 4 | 7 | 8 | 6.20 |
| **muse-3** Code comments cite identifiers, not paths; a citation of a renamed or superseded target is refused. | 5 | 6 | 8 | 6.15 |

`grok-1`, `fable-3` and `muse-3` are one idea said by three lanes. One judge flagged `fable-3`: a tag in a comment
is not type-checked, and making it so needs a generated union of every document's identifier.

### The node is smaller than the file

A ruling, a rule of a standard, a plan's step or an acceptance box has its own identifier and links.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-2** A standard's rule (SF-3, IM-4), a plan's step and a SPEC's acceptance box are nodes: "a rule no check holds" becomes a question. | 7 | 5 | 7 | 6.20 |
| **astra-1** Each ruling of a frozen `DECISIONS.md` gets an identifier, and "decision 9d" resolves against the unchanged log. | 6 | 6 | 6 | 6.00 |
| **astra-3** Each acceptance item of a finished goal is decoded as verified, unverified or transferred, with a link to its evidence. | 6 | 5 | 6 | 5.60 |
| **astra-2** A `supersedes` link is scoped to one question inside a decision. **Trap** | 7 | 4 | 4 | 5.05 |

### The term is a controlled lexicon

A term is an identified concept with labels and scope, and fields and pages are read against it.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **grok-2** Each term is its own file with one identifier; the glossary page is generated. | 5 | 7 | 7 | 6.30 |
| **astra-7** A field declares whether it takes every concept of its taxonomy or a named subset, and its values are checked. | 4 | 8 | 6 | 6.10 |
| **fable-7** The glossary is the lexicon all prose and every screen word is read against. **Trap** | 7 | 4 | 6 | 5.55 |
| **astra-6** Terms that are commonly confused get a typed distinction and a worked example, citable by identifier. | 6 | 5 | 5 | 5.35 |
| **muse-4** A glossary word in prose must link its concept on first use. **Trap** | 5 | 3 | 4 | 3.95 |

### The metadata is not in frontmatter

Added by the Gemini lane: change where a document's facts are written.

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **agy-4** One hidden comment grammar (`<!-- @rel from … -->`, `// @rel …`) in documents and code. **Trap** | 6 | 5 | 5 | 5.35 |
| **agy-1** A fenced TypeScript block at the top of each document, checked by the compiler. **Trap** | 7 | 3 | 4 | 4.65 |
| **agy-5** One `*.meta.ts` beside each packet holds its documents' types and links. **Trap** | 6 | 3 | 3 | 4.05 |
| **agy-3** A two-column Markdown table at the top of the file replaces the frontmatter. **Trap** | 6 | 2 | 3 | 3.65 |

## The traps

Twelve of 34. The reasons the judges gave fall into five.

- **It turns `main` red with no commit to blame.** `muse-2` (a date passes), `muse-1` (someone else supersedes a
  decision, and every goal citing it fails until it is edited). Many sessions push to `main` each day; a check
  that fails by the calendar stops all of them.
- **It makes a file every lane writes.** `muse-5` (a register), `agy-5` (a metadata module per packet), `agy-3`
  (one table of every term). One fact to a file is what ended the merge conflicts
  (`explorations/merge-conflicts/`).
- **It needs a rewrite of every file, and an author cannot get it right by hand.** `fable-1` (byte-exact round
  trip of prose), `agy-1` and `agy-3` (frontmatter replaced by code or a table: OKF, `grep '^type:'` and the
  Decision check all read frontmatter).
- **It reads prose as if it were data.** `fable-7` and `muse-4`: a check cannot tell the term "available" from the
  English word, and forced links bury the page. The sound half of `fable-7` is kept below: the glossary page
  printed from the term source.
- **It builds a mechanism for one case, or hides the fact.** `astra-2` (two decisions of 461 concern a part of
  another; the cheaper rule is one question a decision), `fable-6` (with decisions frozen, the hash adds only
  churn), `agy-4` (a link nobody sees on GitHub is a link nobody corrects).

Two ideas drew one flag each and are not traps by the rule: `muse-6` (a committed graph of all documents changes in
every pull request that touches a document) and `agy-6` (a key repeated on several lines is not valid YAML; the
idea needs a list).

## The top three, deepened and attacked

Each sketch was written by one agent and then attacked by another that read the repository. All three hold, each
with amendments. What a sceptic found wrong is kept here, since several of the findings are facts about `main`
that the earlier reports did not have.

### 1. A link is written once, at the end that asserts it; every inverse is printed (astra-8, with fable-4)

**Sketch.** Each link field of a document type's schema names its kind, the types it may point at and the name of
its inverse, as Backstage does (`ownedBy` and `ownerOf`). `Goal.from` points at an Exploration and its inverse is
"goals"; `Decision.supersedes` points at a Decision and its inverse is "superseded by". An inverse is never a field
anyone writes. A command prints it (`bun run beep docs links <packet>` lists the goals that name a packet, with
their status), and the same pure function runs in `docs check`, so the list a person reads is the list the check
relies on.

**Load-bearing risk.** Every relation needs exactly one asserting end and a field that says one thing. Neither is
true today. `from:` on a goal means "logs its decisions in this exploration" or "carried on from this goal"; on a
plan, a history, a research report and a reference it means "belongs to that packet". And the hand-written list at
the other end holds facts that exist nowhere else: the "Opened from" column of the packet's Goals table.

**First step.** One pull request: a read-only `bun run beep docs links <packet>` that decodes each goal's SPEC with
a new `Goal` schema, prints the goals whose `from:` names the packet, and prints each disagreement with the
hand-written `goals:` as a finding. Nothing is deleted and no check fails yet.

**Child ideas.**

- Split `from:` on a goal into `from:` (the exploration) and `carriedFrom:` (a goal), so each has one inverse.
- A one-time command moves each "Opened from" cell onto its goal as an `openedBy:` link, and refuses a row it
  cannot place.
- With decisions frozen (idea 2), supersession is written only on the new file.
- The fourth must-have becomes a join over forward links only: goal cites decision, decision superseded by
  decision.
- The packet README keeps one fixed sentence giving the command, in place of a list.

**What the sceptic found.** It holds, amended.

- Nothing refuses an unknown frontmatter key today: the decision reader picks out three keys and ignores the rest,
  so `reversal` (114 files) and `tags` (111) pass undeclared. "Refuse a hand-written inverse" has to be a finding of
  its own, not a side effect of strictness.
- `rg -l '^from: explorations/ideal-architecture' goals` lists 91 files, not the 31 goals; the fallback a reader
  is given must name `goals/*/SPEC.md`.
- The three carried goals do not all resolve by following the chain: `package-quality-loop` is `from: goals/quality`,
  which is `from: explorations/alchemy-domain`, yet its decisions are in `ideal-architecture`. Each needs a ruling.
- Deleting the Goals table amends an answered decision (ideal-architecture, "goals without a brief": a packet's
  README says which goal came from a brief). The table has drifted too: three of its rows say `active` where the
  SPEC says `done`, and the body says "Eighteen goals name this packet" over 21 rows while 31 do.
- Computing "superseded" only from incoming links makes a dead decision read as live to `grep` and to anyone who
  opens the one file.

**Amended.** Keep the first step as written. Make "this is computed" an explicit finding. Leave supersession out of
the first steps. Settle the carried goals and the "Opened from" facts by decision before any list is deleted. Count
`from:` as a link on goals only.

### 2. A decision is frozen once answered; a change of mind is a new file (fable-8)

**Sketch.** A new check beside the decision check compares each decision file with `main`, as the plan law already
does for a plan: once `main` holds it as answered, its body and its existing frontmatter values may not change; a
key `main` lacks may be added. The `Decision` schema gains `chose`, `asked`, `options`, `recommended` and `answer`,
and `supersedes` and `confirms` as checked paths. Whether Benjamin agreed with the recommendation is computed
(`answer === recommended`), so "decisions taken against the recommendation" is a filter, not a search through 300
spellings of "I chose; the agent recommended the same".

**What makes it cheap.** Of the 465 decision files, nine were ever changed on `main` after landing, and all nine
were a note about a later event: five "Confirmed" lines and four supersession or answered-elsewhere notes. The
freeze turns those nine edits into links.

**Load-bearing risk.** The freeze removes the one place where a reader of an old file learns it is dead. People
read on GitHub and agents read with `grep`; neither runs a command. The sketch's answer: one key only the tool
writes, `superseded_by:`, added to the old file by the superseding branch and checked against the computed
inverse.

**First step.** One pull request: lift the compare-with-`main` logic out of the plan law into a shared helper, add
the freeze check with two findings (`AnswerChanged`, `KeyChanged`), each naming the new-file route, and a test that
replays history and shows it would have refused exactly those nine edits.

**Child ideas.**

- A confirmation is its own decision file with a `confirms:` list, so "choices the orchestrator made under
  delegation that Benjamin has not confirmed" is a standing question (55 files mention delegation).
- `supersedes` may name one question of an old decision, and new decisions are held to one question each (five
  hold several today).
- The grill-with-docs skill reads the decisions taken against a recommendation before it recommends again.
- Once an Answer cannot change, a citation of it cannot go stale by rewording, only by supersession.

**What the sceptic found.** It holds, amended.

- The measurement stands: nine of 465 decision files changed after landing. Four of the nine arrived in the same
  pull request as the file that replaced them, so the freeze would have refused four pull requests that each did
  the right thing.
- It forbids repairing a link. Four of the six broken links on `main` are inside answered decisions; under a link
  check they fail, and the freeze refuses the one edit that fixes them. A folder move would meet the same wall.
- The frontmatter reader cannot hold the new fields: it reads `name: value` on one line into strings, so a list
  under `confirms:` reads as no field. A real YAML parse is needed; `yaml` is already a dependency of the CLI.
- One `superseded_by:` key says the whole decision is dead, and three of the four supersessions on `main` replaced
  a part.
- Agreement is not one equality. This packet's own
  [four-things decision](../decisions/2026-12-03-the-four-things-the-standard-must-give.md) is a multi-select
  taken partly against the recommendation, and about 188 files carry neither fixed phrase, so "against" needs a
  third value, unknown.
- The instructions agents follow still say to edit the old file: the skill's `ADR-FORMAT.md`,
  `explorations/README.md` and `CLAUDE.md` all name `superseded` as a state to write.
- The frozen logs are compared with a hash and not with `main`, by a recorded choice
  (`Decisions.check.ts`); comparing with `main` reverses it and needs its own decision.

**Amended.** The first pull request carries the whole loop, not only the refusal: a YAML parse; `supersedes:` as a
checked list that may name a part; a tool-written `superseded_by:` exempt from the freeze and checked against the
computed inverse; the two old values left as they are; a link's target free to be repaired or to follow a move;
the three instruction files changed with it. The chooser fields come second, with agreement as agree, against or
unknown.

### 3. A packet is a saved question over links, not a folder (fable-5)

**Sketch.** The check stops reading three folders as three bundles and reads every tracked document of the four
folders, the root `decisions/` included, as one corpus, decoded by type into one plain TypeScript graph. Membership
is a forward link on the member: a goal keeps `from`, and a decision gains `decides`. A goal's packet is then a
function: its SPEC, PLAN and history, and every decision that decides it, wherever that decision is filed. Each
invariant of the graph ("no active goal rests on a superseded decision", "every `decides` target exists and is of
the right kind") is a saved question with a fixture built to fail it, the pattern
`packages/ontology/test/Questions.test.ts` already uses.

**Why it matters for the layout.** If membership is asked for and not filed, the three layouts produce the same
packets. Benjamin's reason for the move (the folders should be connected) is met by reading them as one corpus.

**Load-bearing risk.** `decides` has to exist, at the right grain, on the decisions that live outside the packet
they decide: chiefly the 80 of the root `decisions/`, of which 34 name no goal at all (they decide a package's
behaviour or a shortlist row).

**First step.** One pull request: a pure `Knowledge.graph.ts` that reads the four folders into nodes and the link
fields that exist today, a `KnowledgeQuestion` schema, and the first question with its must-fail fixture. No
document's shape changes.

**Child ideas.**

- `decides` at the grain of a plan's step, so "which done steps rest on a superseded decision" is a question.
- The layout judged by the questions: run every saved question before and after a simulated move, and accept the
  layout only if every answer is the same.
- OKF as a generated view of a packet, written by a command, with conformance checked on the view.
- `decides` may reach a package, so a package's README can list the product decisions that bind it.

**What the sceptic found.** It holds, amended.

- A question that pins its expected rows on the real tree makes one shared file every lane edits (eight root
  decisions were added on 2026-12-03 alone). The ontology's questions pin rows on fixtures, never on the tree.
- A plan's step has no address: steps are table rows, GitHub gives a row no anchor, and the plan law knows a row
  by its first cell.
- It is not neutral to the layout while a link's value is a path: a move rewrites every `decides` and `from`.
- The frozen `DECISIONS.md` logs cannot take a new field, and most goals rest on them: 37 of 47 goal SPECs cite a
  frozen log. A packet computed from link fields alone leaves those rulings out without a word.
- Only 20 of the 80 root decisions link into `goals/` at all, and a body link is not a typed link; reading it as
  `decides` both over-counts and under-counts.
- `bun run beep decisions list <packet>` already means "the files of that folder", and 24 files cite it.
- The sketch misread the repository in three places (the `Decision` schema has no `supersedes`; the one
  `supersedes:` is a sentence; one of the six broken links, not four, targets `goals/ci-speed/SPEC.md`).

**Amended.** On the real tree a question asserts only an empty answer; a growing answer is printed, never pinned,
and expected rows live on fixtures in the package's tests. A `decides` value is an identifier that is not a path
(a goal's slug and a step's number, `forms#7`). A decision inside a packet's `decisions/` belongs to it by its
folder; `decides` is written only when a decision reaches outside. A frozen log joins a packet whole. The packet
is printed by a new command. The bundles of the OKF check stay as they are until the standard is chosen.

## What the run changes

- **The three best ideas are one design.** Links written once at the asserting end, events that do not change
  after they happen, and questions over the result. None needs RDF, a new format or a move of folders, and each
  has a first step that changes no document.
- **The cheapest version of each is a finding, not a refusal.** Every first step prints what disagrees and fails
  nothing. That order matters here: many sessions write these folders at once.
- **`from:` is the field to settle first.** It carries three meanings, and every idea that computes an inverse
  trips on it.
- **Identity is the open seam.** Two of three sketches broke on "the value of a link is a path": a move rewrites
  it, a plan's step has no address, and a ruling inside a frozen log has none. The identifier cluster (grok-1,
  fable-3, muse-3, astra-5, astra-1) scored just under the top three, and the sceptics reached for it twice.
- **A dead decision must look dead in its own file.** Both sceptics who met "compute superseded from incoming
  links" refused it for the same reason: `grep` and a reader on GitHub see one file.

## Decisions the run hands to Benjamin

Collected from the lanes and the sceptics; each is his, and none is settled here.

1. Where a decision's being superseded is written: on both files, checked to agree; or computed only.
2. How a person sees a packet's goals once the list is not written by hand: a fixed sentence and a command, a
   hand-written list the check holds to the SPECs, or a generated table.
3. How a carried goal records its origin: a second field (`carriedFrom:`), or one `from:`.
4. What `from:` means on a plan, a history, a research report and a reference: dropped (the folder says it), kept
   as a plain field, or a typed link.
5. Whether a root product decision must say what it decides, what it may decide (a goal, a step, a package), and
   whether the value is an identifier or a path.
6. Whether the Goals table of `explorations/ideal-architecture/README.md` may go, which amends "goals without a
   brief".
7. What of an answered decision is frozen (all of it, all but its link targets, or only the Answer), whether the
   80 root product decisions fall under it, and how his confirmation of a choice made under delegation is
   recorded (a new file with `confirms:`, a line appended, or a tool-written key).
8. How agreement with a recommendation is recorded: typed keys on new files with old files left unknown, a
   backfill from the prose, or the phrase as it is.
9. From the lanes: the namespace of the identifiers, and which way the truth runs between the schemas and any
   generated graph (the second was answered on 2026-12-03: the schemas are the source).

## Not done

- No idea was built. Every number a sceptic gave about the repository was read from its output; I re-ran five
  (91 files and 31 SPECs with that `from:`, the three carried goals, the plan whose `from:` differs from its
  SPEC's, the one `supersedes:` being a sentence, and the one `superseded` decision) and they hold. The others,
  the nine decisions changed after landing among them, I did not re-run.
- The three judges and the sceptics are one model (Claude Opus 5.5). The ideas came from five providers; the
  judging did not.
- The Gemini lane's six were scored after the others, by fresh judges who could see the first 28 for calibration.

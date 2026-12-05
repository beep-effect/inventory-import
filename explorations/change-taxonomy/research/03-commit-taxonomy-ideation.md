---
type: Research
title: "Commit structure and taxonomy: a divergent run"
description: "The /adhd run on commit structure: thirty ideas from five isolated frames, scored and clustered, the traps named, and three directions worked out, including where commitlint fits under the commands-only law."
---

# Commit structure and taxonomy: a divergent run

Run on 2026-12-04 with the `adhd` skill, isolated from the pull-request run ([02](02-pull-request-taxonomy-ideation.md)).
Frames: **3am on-call**, **ant colony** (wild), **speedrunner**, **infinite budget, ten years** and **remove the
load-bearing assumption**. Scores are N novelty, V viability, F fit, 0 to 10. Facts are in
[01](01-what-the-history-says.md); the one that shaped the scoring most is that the merge queue keeps every branch
commit on `main`.

## Wide set, by angle

**Trailers are the schema; the header stays readable.**

- `Rollback: revert-safe | needs-migration-down | data-written` `[N7 V8 F8]`
- `Behaviour-Change: none | <what the person now sees>`, checked against the diff `[N7 V7 F9]`
- `Decided-by: <decision path>` links code to the ruling behind it `[N6 V9 F9]`
- `Verified: test <file> | screen | none`, so on-call bisects the unproven first `[N7 V7 F8]`
- `Bisect-Skip: <reason>` for commits that leave the tree red on purpose `[N7 V7 F6]`
- `Blast:` the screen or surface the person touches (import-review, confirm-write, items-list) `[N7 V6 F7]`
- Trailers git already parses (`%(trailers)`); the type prefix becomes a decorative alias `[N7 V8 F9]`

**The header is derived, not written.**

- `bun run beep commit` derives type and scope from the staged paths with the change-profile classifier `[N7 V6 F9]`
- The hook writes the scope from the touched paths; the agent supplies only the verb `[N6 V8 F9]`
- The agent writes only the "why" paragraph `[N7 V5 F8]`
- Type inherited from the intent artifact the commit advances (decision, goal step) `[N8 V5 F7]`

**A generated, closed scope vocabulary.**

- Scope set = the Turborepo package graph plus pseudo-scopes for packets, root, CI, deps `[N5 V9 F10]`
- Content-addressed, versioned context anchors (`ctx:catalog/layer:host/port:ImportStore`) `[N8 V4 F8]`
- A drift command clusters a week's scopes and proposes synonym merges as a decision file `[N7 V8 F8]`
- The hook rejects with a counter-example ("the last 5 commits on these paths said `catalog-domain`") `[N8 V8 F8]`
- Scope pheromone decay: a scope enters the list after N independent uses, leaves after M idle weeks `[N9 V4 F5]` (trap)
- Inherited trailers: each commit echoes the last trailer on each file it touched `[N8 V4 F5]` (trap)

**Where the record lives.**

- The first-parent merge commit is the record; the gate renders a trailer block from the pull request ★ `[N8 V7 F9]`
- Git notes (`refs/notes/change-ontology`) for classification attached later and re-versioned `[N8 V7 F9]`
- The squash commit is the only one that counts; branch commits free-form `[N6 V4 F7]` (needs a merge-method change)
- The merge queue rewrites the message from the final diff `[N7 V3 F8]` (GitHub's queue does not take one)

**More than one kind a commit.**

- A multiset of facets, one per touched lane (`Change-Facet: catalog-domain/schema-add`) `[N8 V6 F9]`
- A change-ontology IRI per hunk `[N9 V3 F7]` (trap: premature)
- Forbid commits whose paths span more than one profile `[N7 V5 F7]`

**Change kinds nobody names today.**

- First-class types for erosion: `ratchet-down`, `waiver`, `revert-of`, `supersede-of` with a pointer to what they
  weaken `[N8 V8 F9]`
- A semantic-version delta for each public surface touched (schema encoded side, service contract, CLI signature)
  `[N8 V5 F8]`
- The evidence is the taxonomy: `Verified-By: check:changed@lane=catalog-web` and the kind derived from which minimal
  check set sufficed `[N9 V5 F8]`
- Separate intent and verdict commits (empty-tree intent, then implementation, then verdict) `[N7 V3 F6]` (trap)

## Converge

1. **Trailers are the schema** (header for people, trailers for machines), each trailer cross-checked or allowed only
   to add checks.
2. **Scope is a foreign key into the workspace graph**, with a separate trailer for the kind of change.
3. **The first-parent merge commit is the record, and notes carry history** ★. The non-obvious pick: the repository
   already merges with merge commits, so the first-parent chain is a one-record-a-pull-request log nobody uses yet,
   and notes let 3,680 old commits be classified without a rewrite.
4. **Erosion as a change kind** (`ratchet-down`, `waiver`): small, and it is where quality slips without a trace.

### Traps

- **Scope pheromone decay**: a vocabulary that changes with use breaks every saved query against the history.
- **Inherited trailers**: copies a wrong classification forward along every file it touched.
- **Per-hunk IRIs**: an ontology that does not exist yet, frozen into every commit.
- **Intent and verdict commits**: triples the commit count for information a pull-request body already holds.
- **Squash-only**: attractive for one clean record, but it needs a merge-method change, loses the step-by-step
  history the "commit at each working step" rule produces, and the merge commit idea gets the same record without it.
- **commitlint as the rule engine**: its rule language checks the header and body text, and cannot express "required
  trailers depend on the derived profile" or "the scope must be a workspace package" without plugins that reimplement
  what the repo CLI already knows. Its parser is still useful as a library.

## Focus

### 1. Trailers are the schema

The trailer vocabulary is one Effect Schema module. `Rollback` is a `LiteralKit`; `Advances` decodes to a `GoalStep`
branded on `goals/<slug>#N`; `Decided-by` to a decision path; `Verified` to a tagged union `Test{file} | Screen |
None`. A `ChangeProfile` derived from the diff (packages, migrations, UI files, markdown only) and a pure
`requiredTrailers(type, profile)` decide what must be present: a `feat` touching app UI needs `Behaviour-Change` and
`Verified`, a migration needs `Rollback`, a docs-only `docs` commit needs nothing. One command, `bun run beep commits
check [--message-file | --range base..head]`, is called by a new lefthook `commit-msg` hook and by CI over every
commit of the pull request. commitlint is at most the header parser. `git log --format='%(trailers:key=Advances)'`
becomes a dependable index.

- **Load-bearing risk**: self-attested trailers become confident noise. An agent writes `Verified: screen` because the
  schema demands a value. So each trailer is either cross-checked (`Verified: test <file>` names a file the range
  touched or ran; `Advances` resolves to a step in that goal's `PLAN.md`; `Decided-by` to an answered decision;
  `Behaviour-Change: none` conflicts with a UI profile) or may only add checks, never remove them.
- **First step**: the trailer schemas, `ChangeProfile` and `requiredTrailers` with table tests, then `bun run beep
  commits check --range <root>..main --report` over the existing history to see which type and profile pairs are
  common enough to deserve a rule, before wiring the hook.
- **Children**: derive what can be derived (`Advances` from the branch `drizzle/step-16-reader`, `Rollback` from the
  paths) and pre-fill it in `prepare-commit-msg`, marking each trailer derived or attested; a monotonic rule (derived
  profiles only add checks; attested trailers lower them only when corroborated); `bun run beep commits query` as
  JSON lines for the knowledge base and for `beep goals done`; `beep pr open` rolls the range's trailers up into a
  "Change record" section of the body.

### 2. Scope is a foreign key into the workspace graph

`bun run beep commits scopes` builds the allowed set from three sources: each workspace package's short name, packet
slugs written `goal:drizzle` and `exploration:ideal-architecture` so a packet cannot be mistaken for a package, and a
few surfaces (`repo`, `ci`, `deps`, `config`). Each is a `ScopeEntry {name, kind, paths, aliases}`, written to a
checked-in generated file so the knowledge base joins on a stable list. The commit-msg check maps staged paths to the
deepest covering entry and, on a mismatch, answers with evidence from history. A drift command clusters the legacy
scopes (`catalog`, `cli`, `tool`, `review`, `laws`) by path overlap and writes the proposed alias table as an open
decision; once answered, the aliases let old history join on new names.

- **Load-bearing risk**: agent commits cut across concerns (schema, contract, host adapter, web atom and the plan line
  in one step). If the derived set routinely has four or five members, agents write whatever passes, or the widest
  scope, and the field stops carrying signal. And today's concept scopes (`review`, `laws`, `decisions`) map to no
  package: forcing them onto the graph erases the axis the change ontology needs most.
- **First step**: a read-only `bun run beep commits scopes census` that replays the last 1,500 commits and prints the
  share whose declared scope is in the derived set, the distribution of derived-set sizes, and the legacy scopes with
  no path footprint.
- **Children**: **split the axes** (scope says where; a `Change-Class: schema | law | ui | doc | decision | config |
  test` trailer says what kind, so `laws` and `review` become classes rather than being lost); infer the scope at
  commit time; emit (commit)-touches-(scope)-belongs-to-(package or packet) edges; widen checks when the diff leaves
  the declared scope's dependency closure; fold a goal's scope into an alias when `beep goals done` prints complete.

### 3. The first-parent merge commit is the record; notes carry history

`main`'s first-parent chain becomes the canonical change log, one record a landed pull request. `bun run beep pr merge`
already owns submission; it renders a `ChangeRecord` (type, packages touched, derived profile, lanes run and skipped,
goal step, decisions cited, lineage, verification) into the merge commit's trailer block, through the queue's
merge-message setting where GitHub allows it, or as a note written the moment the merge lands where it does not.
`refs/notes/change-ontology` carries versioned JSON per commit; a backfill walks `git log --first-parent main`, joins
each merge to its pull request through the GitHub API and writes notes, plus light notes on branch commits pointing up
to the merge that carried them. A `schemaVersion` lets a later ontology re-classify everything without a rewrite.

- **Load-bearing risk**: GitHub's merge queue writes the merge commit, not the gate, and may not take a per-pull-request
  message; a record built at enqueue goes stale if the queue re-merges against a moved `main`. Notes are not shown or
  protected by GitHub and are not fetched by default; concurrent writers race on the ref. The system of record may end
  up being notes alone, and then who may push `refs/notes/*` becomes the real question.
- **First step**: the `ChangeRecord` schema, then a read-only `bun run beep changes backfill --dry-run --limit 50`
  printing decoded records as JSON lines from the first-parent chain and the API.
- **Children**: a check-selection oracle trained on the backfilled corpus (profile against the lanes that actually
  failed); a PROV-O projection of each record for the erp-ontology style of SPARQL questions; `Repairs` edges from a
  `fix` that touches the same files soon after a `feat`, giving a fragility score per profile; `beep goals done`
  reading goal-step records; branch-commit lint as a cheaper tier, with the catch-up merges marked as noise.

## Where commitlint fits

Benjamin's starting guess was commitlint. The run's answer: **commitlint's parser and its conventional preset, yes;
commitlint as the rule engine, no.**

- The commands-only law (`docs/standards/commands-only.md`) does not forbid a `commitlint.config.ts`: a module a tool
  reads is allowed, as `vite.config.ts` is. But the repository's checks are `bun run beep` commands, and a second rule
  engine with its own config language would sit beside them, read nothing the CLI knows, and print its own messages.
- The rules that matter here are not header rules: required trailers by derived profile, scopes from the workspace
  graph, cross-checks against `PLAN.md` and decision files. They need the repository's own code (the workspace graph,
  the docs index), which already lives in the repo CLI.
- So: `bun run beep commits check` decodes the message with `@commitlint/parse` (or `conventional-commits-parser`)
  into an Effect Schema, and applies the rules in Effect. The same command runs in `commit-msg`, in `pre-push` and in
  CI over the range. This is an open decision, not settled here.

## Provocation

Turn the direction around: instead of a type choosing checks, let the checks choose the type. If each commit recorded
the smallest check set that proved it (`Verified-By: check:changed@lane=catalog-web`), the change ontology could be
learned from which minimal set sufficed for which diffs, and the taxonomy would be an output of CI rather than an
input to it.

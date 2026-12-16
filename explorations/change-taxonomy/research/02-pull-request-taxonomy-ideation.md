---
type: Research
title: "Pull request naming, tagging and labels: a divergent run"
description: "The /adhd run on the pull-request taxonomy: thirty ideas from five isolated frames, scored and clustered, the traps named, and three directions worked out with their risk and first step."
---

# Pull request naming, tagging and labels: a divergent run

Run on 2026-12-04 with the `adhd` skill. Five sub-agents, each isolated from the others, generated six ideas under
one frame: **regulator**, **competitor trying to break it**, **logistics**, **inversion** and **biology** (the wild
frame). The orchestrator scored each idea (N novelty, V viability, F fit, 0 to 10), clustered them by angle and sent
the top three to three more isolated agents to work out. Facts the run rests on are in
[01](01-what-the-history-says.md).

## Wide set, by angle

**The claim is checked against the diff.** The author's type and scope are a hypothesis a path classifier confirms.

- Derive the change class from the diff; the title type is a claim; a mismatch is a label (`profile:disputed`)
  `[N6 V8 F10]`
- A declared footprint (`Touches-lanes: catalog-domain, docs`) diffed against the computed profile `[N6 V7 F9]`
- The same, as a "claimed footprint" trailer that fails CI when the diff leaves it `[N5 V7 F9]`
- Customs declaration with spot inspection: random merges get the full suite, misdeclarations logged `[N8 V6 F8]`
- Split or mark mixed docs-plus-code pull requests so a decision file cannot carry code past a docs-only skip
  `[N6 V6 F8]`

**A closed vocabulary from the workspace graph.**

- Scopes only from a registry generated from package names and packet slugs `[N4 V9 F9]`
- An append-only scope registry, each scope one path glob and one ontology node; renames kept as edges `[N6 V8 F9]`
- SKU-style hierarchical scope codes (`CAT-WEB-UI`) `[N6 V5 F6]`
- Codon triplets: a fixed three-letter code before the sentence (`CAT-WEB-ADD`) `[N8 V3 F5]` (trap)

**Typed lineage: what a pull request replaces, retries or undoes.**

- `Supersedes`, `Completes`, `Reverts` trailers; the queue refuses a revert without a back-link `[N6 V8 F9]`
- Trials, reverts, supersessions and abandonment as labels and typed edges `[N6 V8 F9]`
- Lineage written to git notes at merge time `[N7 V6 F8]`
- Return authorisation for reverts: original pull request plus a reason code from a closed list `[N7 V8 F9]`
- Phylogenetic lineage ids (`drizzle.16.b`) for trials and retries of one step `[N8 V6 F8]`
- Apoptosis: trial pull requests carry an expiry; a bot closes them and records the cause `[N8 V7 F7]`

**Labels written by CI, not by people.** The title is intent; labels are computed marks.

- Epigenetic marks: labels added after the fact by CI (`lane:`, `skipped:`), never by the author `[N8 V8 F9]`
- `blast:` reach (leaf, package, contract, root) from the Turborepo graph `[N7 V8 F9]`
- `skipped:<lane>` written whenever the selector leaves a lane out, so every skip can be found later `[N7 V8 F9]`
- Proven negatives (`no-runtime`, `no-schema`, `no-migration`) earned by a path law `[N8 V7 F9]`
- Hub and spoke: one `hub:` context, many `spoke:` contexts `[N7 V7 F8]`
- Antigens and receptors: lanes subscribe to touched-surface labels instead of path filters `[N8 V6 F9]`
- A refusal ledger (`refused-by:<check>`): rejections are evidence too `[N8 V6 F7]`

**Authority and provenance.**

- Every pull request names the decision it executes, or carries `no-decision-needed` with a reason `[N6 V7 F8]`
- Structured, CI-checked provenance (session, model, commands run) in place of the free-text footer `[N6 V7 F7]`
- A bill of lading: a fenced YAML manifest in the body listing each consignment `[N6 V6 F7]`
- Donor tag for patterns ported from another repository (`donor:beep-effect`) `[N8 V7 F6]`

**Risk, not type.**

- A reversibility class (`rev:trivial`, `rev:migration`, `rev:data-shape`) that decides whether the queue may batch
  `[N8 V6 F8]`
- One controlled "verb of change" (adds-capability, narrows-rule, moves-without-behaviour, records-decision)
  `[N7 V6 F8]`
- The head branch as the routing key (`lane/<package>/<goal>-<step>`) `[N5 V5 F7]` (trap)
- Merge-queue batch id written back to each pull request (`container:`) `[N7 V4 F5]` (trap)

## Converge

1. **Labels are computed marks; the title is intent** ★. The non-obvious pick. Today nobody hand-labels, so there is
   nothing to unlearn, and making labels a projection of a SHA-bound check output turns them into the change
   ontology's instance data at no cost to the author.
2. **The claim is checked against the derived profile.** The beep-effect lesson made into a rule: the selector reads
   the derived profile, and the author's words become a calibration signal.
3. **Typed lineage.** The history's missing edges: trials, retries, reverts and duplicates from parallel sessions are
   the bulk of the 1,160 pull requests that tell you what did not work.
4. **A generated scope vocabulary** (shared with the commit run, [03](03-commit-taxonomy-ideation.md)).

### Traps

- **Codon triplets and SKU codes**: unreadable, and they duplicate the scope in a second, worse encoding.
- **The head branch as routing key**: branches are written before the work exists and are not checked; the diff is
  the truth.
- **Merge-queue batch labels**: the queue already records its groups; a label adds churn, not knowledge.
- **Any label a gate reads**: labels are mutable and not tied to a SHA, so a gate that reads a label can be fooled by
  a stale or hand-edited one. Gates read the check-run output; labels are for people and queries.
- **Splitting every mixed pull request**: agents commit one working step at a time and a step often spans a schema,
  its contract and its plan line. Classify mixed changes as their union instead.

## Focus

### 1. Labels are computed marks

A pure `deriveMarks(diff, workspaceGraph, pathLaws) -> MarkSet` maps each changed path to its owning package
(`area:`), walks the Turborepo dependents to grade reach (`blast:leaf|package|contract|root`) and runs each path law to
earn proven negatives (`no-migration`, `no-schema`, `no-runtime`). A `bun run beep pr marks` command runs it as CI's
first job, publishes the MarkSet bound to the head SHA as the check-run output (the source of truth) and projects it
onto namespaced labels. Lanes put that output in their `if:` instead of their own path filters, and each lane writes
back `lane:<name>` or `skipped:<name>` with the reason. Workflow labels (`hold`, `queue-*`) stay the only ones people
write. On `merge_group` the marks are recomputed against the merged tree.

- **Load-bearing risk**: a wrong proven negative. A path law that misses an indirect effect (a field rename
  drizzle-kit turns into a migration, a widened re-export) skips a lane and the merge carries a label saying it was
  safe.
- **First step**: the `ChangeMark` and `MarkSet` schemas (each negative with its evidence: the law and the paths it
  checked), `deriveMarks` as a pure function, then `bun run beep pr marks --base --head --json` in shadow mode over the
  merged pull requests.
- **Children**: shadow-skip calibration (`would-skip:<lane>` beside the real result until a law has zero misses);
  intent-versus-marks disagreement as a review flag; the mark ledger as the knowledge base's table; blast-aware
  merge-queue batching; reviewer routing by marks.

### 2. The claim is checked against the derived profile

Every pull request has two profiles: the declared one, parsed from the title and an optional `Footprint:` block that
`bun run beep pr open` writes, and the derived one from `deriveProfile(diff, workspaceGraph, packetIndex)`, which
closes over reverse dependencies so a doc or config file some code reads counts as touching that code. Both decode
into one `ChangeProfile` schema. `bun run beep pr profile` writes a verdict (`agree`, `narrower-claim`,
`wider-claim`, `unclassifiable`). Only the derived profile chooses checks. A narrower claim (the author says docs, the
diff says code) fails or holds the merge; a wider claim is recorded. Because branch commits stay on `main`, the same
command backfills all merged pull requests into a table of (pull request, declared, derived, verdict, checks run,
outcome).

- **Load-bearing risk**: consumers outside the import graph: files read at runtime by path or glob (markdown parsed by
  `beep docs` and `beep decisions`, samples in `public/`, `.agents/` traits, workflow YAML). This is exactly
  beep-effect's ROUT-03 hole. An unowned path must default to `unclassifiable`, which means every check.
- **First step**: the schemas, then a read-only `bun run beep pr profile --merge <sha>` over the last 200 merge
  commits, counting disagreements and unowned paths before anything gates.
- **Children**: a `consumes:` declaration each command or law exports, held by a law against what it actually reads;
  a check-necessity ledger (how often a check fails for each class, so dropping a check is a decision with evidence);
  disputed-claim rate per agent route for the agent-metrics packet; profile-aware queue batching.

### 3. Typed lineage

`bun run beep pr open` takes `--supersedes`, `--retries`, `--splits-from` and `--reverts <n> --reason <code>`, reads
`completes goals/<slug>#N` from the branch, and writes a `PrLineage` block (closed edge kinds and reason codes) into
the body. A new `bun run beep pr close <n> --outcome abandoned|superseded|trial-concluded --cause <code>` records why an
unmerged pull request ended, and the Bash hook refuses a bare `gh pr close` the way it refuses `gh pr merge`. A sync
command harvests the blocks into a projection, each edge marked `asserted` or `inferred`. A backfill infers edges for
history from title patterns, reused branches, matching patch ids and pull requests closed minutes after a sibling
opened on the same step.

- **Load-bearing risk**: supersession is usually known after the fact, by someone other than the author, so causes are
  noisy, and noisy negative knowledge is worse than none: a path recorded as "tried and failed" when it was only a
  duplicate steers later agents away from it.
- **First step**: the `PrEdge` tagged union, `PrOutcome` and `PrLineage` with a body round-trip and property tests,
  then `bun run beep pr lineage backfill --dry-run` printing a census and twenty inferred edges to check by hand.
- **Children**: a collision check at open time ("#1157 from another session already covers drizzle#16"); decisions
  gain `tested-by:` and `shipped-by:`; revert reasons widen the checks on fragile paths; trial-to-ship ratios per
  route; one OKF node per goal step listing what shipped and what was tried.

## Provocation

What if the pull request title stopped being written at all? `bun run beep pr open` already owns the body. If it
rendered the title from the derived profile, the lineage and the goal step (`drizzle#16 · catalog-host · schema ·
supersedes #1157`) and the author wrote only the sentence, every title would be both a query key and prose, and the
disputed-claim problem would disappear for titles because there would be no claim.

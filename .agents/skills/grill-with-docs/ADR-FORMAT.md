# Architecture Decision Format

In this repo, architecture-wide decisions live in
`standards/architecture/DECISIONS.md`. Do not create a generic ADR directory
under `docs/` for architecture work.

Use `DECISIONS.md` only for decisions that amend, supersede, retire, or clarify
architecture-wide doctrine. Package-local decisions belong in the affected
package README or agent guidance. High-bar `shared/*` exports require promotion
records, not decision-log entries.

In this repository the `DECISIONS.md` logs are frozen: each decision is its own file, `decisions/<date>-<slug>.md` in
the root, a packet or a goal, with `type`, `title`, `date` and `state` in its frontmatter (`CLAUDE.md`, "Decisions by
dialog"). The entry shape below is that file's body.

## Who chose: the five fields of a new decision

A decision `main` does not hold yet also says who chose it and how, in five
frontmatter fields, so `bun run beep decisions list --against <packet>` can
print the decisions taken against the recommendation:

- `chose:` is `benjamin`, or `orchestrator` when he delegated the choice.
- `asked:` is how the question was put: `dialog` (the harness's ask tool),
  `chat`, or `delegated` (with `chose: orchestrator`, and only then).
- `options:` is the list of the labels offered, word for word, each different.
- `recommended:` is one of them, word for word.
- `answer:` is one of them, or Benjamin's own words when he answered outside
  the options (which counts as against the recommendation). The
  orchestrator's answer is always one of them.

A decision reaching outside its own packet may add one scalar `decides:` naming an existing goal
(`goals/forms`), a numbered step (`goals/forms#7`), or an exploration (`explorations/knowledge-format`).
A product decision may omit it. A body link records a citation.

Omit the dialog’s ` (Recommended)` suffix from every stored label. For a question with several answers, offer the
sets as labels (for example, “All four” and “The first three”) and write one label each in `recommended` and
`answer`. A decision that `main` holds as answered or superseded cannot gain any of these fields. One that `main`
holds as open may gain them when answered; any supplied fields must be valid.

Agreement is computed, never written: `agree` when `answer` is `recommended`,
`against` otherwise, and `unknown` for a decision without the fields (every
one written before them; none is backfilled). The sentence "I chose; the agent
recommended the same" may stay in the body. `bun run beep docs check` refuses a new
decision that lacks a field, a recommendation that is none of the options, and
a field on an open decision that only an answer can fill.

An answered decision:

```md
---
type: Decision
title: "Who chose is fields on a new decision"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Fields, required on new decisions"
  - "A sentence in the body"
recommended: "Fields, required on new decisions"
answer: "Fields, required on new decisions"
---
```

An open decision carries `options` and `recommended` only; `chose`, `asked`
and `answer` are added in the same file when it is answered (a decision `main`
holds as open may still be answered in place):

```md
---
type: Decision
title: "Which of two readings a date column takes"
date: 2026-12-04
state: open
options:
  - "Day first, as 41 of 44 rows read"
  - "Month first"
recommended: "Day first, as 41 of 44 rows read"
---
```

## Entry shape

Append a dated section:

```md
## YYYY-MM-DD: Short Decision Title

- **Status:** Active

Decision:

{One or two short paragraphs stating the new doctrine. Name the affected
boundaries, package families, export surfaces, or migration buckets.}

Rationale:

{One or two short paragraphs explaining the tradeoff, rejected direction, and
why the chosen rule preserves modularity, optionality, or boundary clarity.}
```

When revising older doctrine, never edit the old entry: once `main` holds a
decision as answered, `bun run beep docs check` refuses a change to it (a link's
target may still be repaired, and `governs:` follows the code that cites it).
Write the change of mind as a new decision file whose frontmatter names what it
replaces, whole or one part of it, by its path without `.md`; it supersedes
nothing while its own `state` is `open`:

```md
supersedes:
  - "explorations/<packet>/decisions/YYYY-MM-DD-old-decision"
  - "decisions/YYYY-MM-DD-other-decision#the part it replaces, in your words"
```

Then run `bun run beep decisions supersede <new file>`: it marks each old
decision with `superseded_by:`, and sets its `state: superseded` only when the
whole of it is replaced.

For retirements, follow `11-evolution-and-deprecation.md`: write the new
retirement decision with `supersedes:` naming the original, and let the command
mark the original.

## Recording a confirmation

Give the confirmation its own date and record Benjamin's answer in his words. List each whole delegated
decision once under `confirms:`, by quoted path without `.md` or a part. Leave the earlier files intact.
Run `bun run beep decisions list --unconfirmed` to see outstanding choices and the files confirming the rest.

```md
---
type: Decision
title: "Keep the delegated choices for counting and reporting"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options: ["Keep both choices", "Revisit the reporting choice"]
recommended: "Keep both choices"
answer: "Keep both choices"
confirms:
  - "decisions/2026-12-01-count-bytes"
  - "decisions/2026-12-01-report-overflow"
---

Question: keep the delegated choices for counting input bytes and reporting overflow?

Answer: I chose to keep both choices. The agent recommended the same.

Rationale: counting bytes and reporting the first overflow give the operator the limit and where it was reached.

Reverse: record a new decision replacing the choice that changes.
```

## When to add a DECISIONS entry

All of these should be true:

1. The decision changes repo-wide architecture doctrine or closes a known
   doctrine gap.
2. The decision is hard enough to reverse that future maintainers need the
   rationale trail.
3. The decision resolves a real tradeoff, rejected alternative, or current
   ambiguity in the architecture packet.

Good fits:

- changing slice topology, canonical package kinds, or dependency direction
- changing public subpath contracts such as `/public`, `/server`, `/layer`, or
  `/browser`
- accepting or retiring a non-slice family/kind rule
- changing shared-kernel promotion rules
- changing driver/server/use-case ownership boundaries
- changing error taxonomy, testing isolation, observability, or deprecation
  doctrine
- retiring a slice or superseding a prior architecture rule

Poor fits:

- one package's implementation detail
- a temporary migration note with no doctrine impact
- a reusable helper that only needs package README ownership notes
- a high-bar `shared/*` export promotion; use the package README promotion
  record instead
- enforcement implementation details that do not change the architecture rule

## Promotion records are different

For meaningful exports in high-bar `shared/*` packages, use the promotion record
schema from `standards/architecture/02-shared-kernel.md` in the affected
package README:

```md
### Promotion record: <export name>

- **Date promoted:** YYYY-MM-DD
- **Shared product semantics:** <one sentence on the cross-slice meaning>
- **Current consumers:** <list at least two packages or explicit cross-slice rationale>
- **Rejected homes:**
  - Owning slice - <why it cannot stay local>
  - Foundation - <why it is not domain-agnostic substrate>
- **Surface:** <symbols and canonical subpaths>
- **Runtime limits:** <contract-only, no live Layers, or the approved limit>
- **Coupling acceptors:** <review sign-off or PR link>
- **Removal trigger:** <condition for retirement>
```

Records are kept with the package because they document coupling accepted by
that package. `DECISIONS.md` records architecture policy; it does not replace
promotion evidence.

## Updating doctrine docs

If a decision changes rule text, examples, or routing guidance, update the
relevant numbered architecture doc in the same pass:

- `01` for slice topology and direct-import rules
- `02` for shared kernel and promotion records
- `03` for driver/server/table boundaries
- `04` for rich schema-first domain modeling
- `05` for Layer ownership
- `06` for config boundaries
- `07` for non-slice family/kind routing
- `08` for testing isolation and contract tests
- `09` for error translation boundaries
- `10` for cross-slice events and processes
- `11` for evolution, deprecation, and flags
- `12` for observability
- `13` for scratchpad, minimum viable slice, and onboarding

Update `standards/ARCHITECTURE.md` when the binding constitution itself changes.
Use the companion packet for rationale and examples.

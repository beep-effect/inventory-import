---
type: Research
title: "A graph over the real documents, timed under bun: plain TypeScript against an RDF store"
description: "A throwaway probe read the repository's 943 documents, built the graph twice (plain TypeScript, and RDF in Oxigraph with SHACL), asked three questions of each and timed every step; the answers agreed, the whole run takes a quarter of a second, and the questions found twelve disagreements and twelve unparseable frontmatter blocks on main."
from: explorations/knowledge-format
---

# A graph over the real documents

The question: can the documents be loaded as one graph and questioned in-process, fast enough to sit in a check
that runs on every commit, and does an RDF store earn its place over a plain TypeScript graph?

A throwaway probe was written and run outside the repository on 2026-12-03, under the pinned bun (1.4.5). It read
this worktree's tracked Markdown under `docs/`, `goals/`, `explorations/` and `decisions/`: 943 documents, the 937
of `main` at `918786d6` and this packet's six. It changed nothing here and is not committed. I checked its second
finding below against `main` with a separate reader of my own, and it holds.

## What it did

1. Read each file, parsed the frontmatter with the `yaml` package, and took every body link to another tracked
   document.
2. Built a graph in plain TypeScript and asked three questions.
3. Lifted the same facts to RDF (one identifier a document, from its path; `type`, `status`, `state` and `date`;
   `from`, `goals` and `supersedes` as links; every body link as a generic "cites") and loaded them into N3.js and
   into Oxigraph.
4. Asked the same three questions in SPARQL.
5. Wrote two SHACL shapes by hand (a Decision must have a title, a date and a state of three, and may supersede
   only a Decision; a Goal must have a title, a status and a `from` that is an Exploration or a Goal) and validated
   the whole graph.

## The timings

Median of five runs after a warm-up, in milliseconds.

| Step | ms |
| --- | --- |
| List the tracked files | 4 |
| Read 943 files, parse frontmatter, take and resolve the links (13 million characters) | 85 |
| Plain TypeScript: build the index and answer all three questions | 2.3 |
| Lift to 5,839 RDF statements | 6 |
| Load into Oxigraph | 14 |
| SPARQL, per question | 0.7 to 2.3 |
| SHACL, two shapes over the whole graph (`rdf-validate-shacl`) | 46 |
| **A fresh process, start to finish: read only** | **213** |
| A fresh process: read, lift, load into Oxigraph, one question | 264 |
| A fresh process: read, lift, one SHACL shape | 291 |

Reading the files is the cost. Either graph answers in a few milliseconds. At this size nothing here is too slow
for a check on every commit, and the choice between the two is not a question of speed.

## The questions, and what they found

**(a) Which active goals have a SPEC or a PLAN that links to a superseded decision?** None. Only one decision of
465 is `superseded`, and no goal links to it. The question is the one Benjamin named, and today it has almost
nothing to bite on: supersession is rarely written down.

**(b) Does each exploration's `goals:` list agree with the goals whose `from:` names it?** No, in twelve places (eleven of them real),
all in `explorations/ideal-architecture/README.md`. Eleven goals say `from: explorations/ideal-architecture` and
are missing from its list (`commands-only`, `drizzle`, `dual-everywhere`, `endpoint-services`, `fn-gen-everywhere`,
`forms`, `promise-ledger`, `public-surface`, `reference-grade`, `root-scripts`, `schema-and-unions`), and
`ci-cache` is listed while its `from:` names `goals/ci-speed`. The scheme asks for the two to agree
(`explorations/README.md`: "A packet's `goals:` lists every goal whose `from:` names it"). Nothing checks it, and a
relation written at both ends by hand has drifted.

The `ci-cache` case is not drift, and shows a second thing. `goals/README.md` lets a goal carried on from another
goal name that goal in `from:`, so on a goal the one field holds two relations: "logs its decisions in this
exploration" and "carried on from this goal". Three goals use the second (`ci-cache`, `package-quality-loop`,
`quality-shortlist-build`), and the packet's list is right to name `ci-cache`. On other files `from:` means a third
thing, "this file belongs to that packet": 91 files under `goals/` say `from: explorations/ideal-architecture`, and
31 of them are a goal's SPEC. A plan copies its SPEC's `from:`, and one copy has drifted (`goals/ci-cache/PLAN.md`
says `goals/ci-cache`, its SPEC `goals/ci-speed`). A graph that reads `from:` as one kind of link gets all of this
wrong; the probe counted goals only.

Supersession, the only other relation with two ends, is written twice in the whole repository, and neither is a
pair. `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md` has `supersedes:`, whose value is a
sentence naming one clause of another decision, not a path; its target rightly still says `answered`.
`explorations/ideal-architecture/decisions/2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md` says
`superseded`, and no decision's `supersedes:` names it. A link field typed "a Decision" cannot read the one
`supersedes:` there is.

Along the way:

- **Twelve frontmatter blocks are not valid YAML.** Each has a `description` with a colon and a space in it and no
  quotes (`docs/patches.md`, `docs/reference.md`, `docs/releasing.md`, `docs/scratchpad.md`,
  `explorations/module-taxonomy/README.md` and seven more). The vendored validator reads frontmatter with `grep`
  and never parses it, so the check passes. OKF's one hard rule is that a frontmatter block parses as a YAML
  mapping; by that rule these twelve do not conform.
- **Six links point at files that are not there**, the same six as [report 01](01-the-documents-as-they-are.md).
  Five, once looked at one by one: the sixth is inside a code span. Eleven of the twelve frontmatter blocks and
  the five links were fixed the same day in pull request 799; the twelfth block is in a frozen log.

## Plain TypeScript against RDF

- **The answers were the same.** For all three questions the SPARQL rows equalled the plain graph's, and Oxigraph
  found nothing the plain graph had missed.
- **The first SPARQL draft was wrong.** A first writing of question (a) returned 30 rows where the answer is none;
  a variable was left unbound in a `UNION`. It was caught only because the plain graph disagreed. A query language
  with no types is a place for a mistake the compiler will not see.
- **SHACL found nothing on the real documents**, since nothing in them is typed enough to be wrong. On two edges
  injected as a control (a Decision superseding a research report; a Goal from a Decision) both shapes fired. So
  the wrong-kind check works, and has nothing to check until link fields exist.
- **What each costs to install.** `yaml`: 1 package. `n3`: 11, and already a dependency of `@inventory/ontology`.
  `oxigraph`: 1 package of 8 MB, already that package's test dependency. `rdf-validate-shacl`: 33 packages, 12 MB.
  Comunica: 435 packages, 68 MB, and it fails on import under bun (it asks bun's built-in `undici` for a cache
  store bun does not have).

## What the numbers support

- A graph of all the documents, built on every run of the check, is cheap: about a quarter of a second, nearly all
  of it reading files.
- The three questions asked here need no RDF. A plain graph built from decoded schemas answers them in the
  language the rest of the tooling is written in, with the compiler checking the question.
- RDF earns a place where something outside this repository must read the graph (another tool, a published
  vocabulary, a question nobody wrote a function for), and there Oxigraph is already installed and fast. That is
  an export, generated, beside the check and not under it.
- The most useful finding cost nothing to make: a relation written twice drifts. Whatever the standard, a link is
  written once, at one end, and the other end is computed.

## Not measured

- A graph with typed link fields, which do not exist yet: every body link was one generic "cites".
- Nodes smaller than a file (a rule of a standard, a plan's step): the count of nodes would grow several times.
- The check inside `bun run check` beside the other tasks, and on CI's machines.
- Decoding with Effect Schema instead of a bare YAML parse; it adds work per file, not measured.

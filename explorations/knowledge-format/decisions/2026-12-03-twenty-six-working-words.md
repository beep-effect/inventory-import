---
type: Decision
title: "Twenty-six working words become the first term files, each with the sentence accepted here"
date: 2026-12-03
state: answered
reversal: "Change a word's sentence by editing its term file with a decision that says so, or remove the file."
---

Question: which working words become term files in step 1 of [`terms`](../../../goals/terms/SPEC.md), and with what sentence each? The definition of a working word is Benjamin's. Twenty-one were drafted from the sentence that already defines the word in `CLAUDE.md`, a README or a standard; five (packet, step, lane, hand-back, orchestrator) have no defining sentence in any file, and the agent drafted them.

Answer: all twenty-six, as drafted, each `docs/terms/<slug>.md` under the section "How we work". "I chose; the agent recommended the same."

| Word | Definition | Mistake | Drawn from |
| --- | --- | --- | --- |
| Exploration | A question being shaped before anyone builds. | | `explorations/README.md` |
| Goal | Work with a definition of done. | | `goals/README.md` |
| Packet | The files of one exploration or one goal, kept together in its folder. | | drafted |
| Brief | An exploration's plan for what to build: Problem, Appetite, Sketch, Rabbit holes, No-gos and a Map. | | `explorations/README.md` |
| Capture | Benjamin's words on a question, kept verbatim and only added to. | | `explorations/README.md` |
| Decision | One question and its answer in a file of its own, with the reason and how to reverse it. | | `explorations/README.md` |
| Frozen log | A `DECISIONS.md` from before 2026-11-29, which the check refuses to let anyone edit. | A line added to it. | `explorations/README.md`, `CLAUDE.md` |
| Graduation | An exploration becoming goals, once its brief is whole and Benjamin says it matches. | | `explorations/README.md` |
| Plan | A goal's steps, each with its status. | | `goals/README.md` |
| Step | One row of a plan, built as one pull request. | | drafted |
| History | What a lane has to say of a step beyond its one-word status, in a file of its own. | | `goals/README.md` |
| Carried goal | A goal carried on from another goal. | | `goals/README.md` |
| Lane | One line of work given to one session or sub-agent, on its own branch and worktree. | | drafted |
| Hand-back | The message a lane ends with: what it did, what it checked, the pull request's address and whether anything needs Benjamin. | | drafted |
| Needs Benjamin | The heading in a hand-back for a question only Benjamin can answer, with its options. | Choosing for him and carrying on. | `AGENTS.md` |
| Orchestrator | The session that splits work into lanes, owns the branch and asks Benjamin. | | drafted |
| Sweep | A change that touches files across the repository because a rule changed, not because a feature did. | A change a person wrote across many files for one feature. | `docs/standards/sweeps.md` |
| Standard | One of Benjamin's rules for this work, with its check. | | `docs/index.md` |
| Law | One of the repository's own rules, run as a task of `bun run check`. | | `docs/architecture.md` |
| Ledger | A law's list of the files that still break it, whose numbers may only fall. | | `docs/architecture.md`, `docs/laws.md` |
| Gate | `bun run beep pr merge`, which refuses a merge while `main` or the pull request's own run is red. | | `CLAUDE.md` |
| Kind | What a file is, named by its ending (`Import.aggregate.ts` is an aggregate). | | `docs/architecture.md` |
| Command | One `*.command.ts` mounted on the CLI that owns it; the only way anything is run. | | `docs/standards/commands-only.md` |
| Family | One of the kinds of package `create-package` offers. | | `docs/standards/new-packages.md` |
| Reference point | The branch `reference`, the last commit whose run of `main` passed. | | `docs/index.md` |
| Outcome | What happens to a row: Ready, Needs a decision, Cannot import, Left out or Already there. | | `CLAUDE.md` |

Left out, with the reason: worktree (git's own word); appetite and research report (named, never defined); check and kit (each used in more than one sense; kit stays a trade word).

Rationale: [one glossary covers the working words and the trade words](2026-12-03-one-glossary-for-working-words-and-trade-words.md), and the words the others lean on (packet, step, lane) need a sentence for the rest to read. Rejected: only the twenty-one with a source sentence; rewording before landing.

Known when taken: "brief" also names the three lines given to a sub-agent (`docs/agents.md`); the term is the exploration's brief. A `broader` link between these words is the step's to propose and Benjamin's to accept.

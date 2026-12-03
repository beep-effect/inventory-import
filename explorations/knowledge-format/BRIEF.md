---
type: Brief
title: Brief
description: "Three goals, in order, that make the repository's documents one checked graph: a schema for every document type with typed links and identifiers, decisions frozen once answered, and a glossary of one file a term. Nothing moves, no RDF is generated, and the check is our own."
---

# Brief

Status, 2026-12-03, after signing: the Problem's "eleven frontmatter blocks" are the eleven that pull request 799
fixed; a twelfth, in a frozen log, still does not parse (the first rabbit hole).

## Problem

The repository keeps 937 documents in four folders, and its check holds almost nothing about them
([report 01](research/01-the-documents-as-they-are.md)). One type of 27 has a declared shape. No link says what kind
it is, and no check reads one: five links on `main` were broken and eleven frontmatter blocks were not YAML while
the check passed. A relation written at both ends by hand has drifted (eleven goals missing from one packet's
list), and `from:` means three things. The glossary is one page of bullets, and the working words (goal, packet,
lane, law) are defined nowhere. The only questions that can be asked of the documents are two `rg` lines.

Benjamin wanted the folders moved under `docs/` so they would be connected, and a stricter standard than Open
Knowledge Format. The research found that no installable format gives the four things he asked for (a shape per
type, typed checked links, terms with identifiers, questions over the graph), that the connection comes from the
check reading one graph and not from the folder, and that a plain TypeScript graph of every document builds and
answers in a quarter of a second ([report 03](research/03-the-rest-of-the-field.md),
[report 05](research/05-a-graph-over-the-real-documents.md)).

## Appetite

Three goals. `documents-graph` is eight pull requests, `decisions-frozen` three, `terms` four. Each pull request is
about half a day; one that runs past a day is reported and the rest of its goal waits. Each goal can stop without
the next, and the first two steps of `documents-graph` are worth having alone.

## Sketch

The rules behind every step, each a decision of 2026-12-03 in [decisions/](decisions/):

- Our own Effect Schemas in `bun run docs:check` are the law; the files stay valid OKF 0.3.
- A link is a frontmatter field written once, at the end that asserts it. The far end is printed, never written.
- A document's identifier is its kind and slug (`goals/forms`, `goals/forms#7` for a part), resolved by the check.
- A step first prints what disagrees and fails nothing; it refuses only once `main` is clean.

### `documents-graph`

1. **The corpus reader (the first slice).** One read of every tracked document under `docs/`, `goals/`,
   `explorations/` and the root `decisions/`: the frontmatter parsed as YAML, every body link taken (not those in a
   code span or a fence) and resolved, the result a plain TypeScript graph. `bun run beep docs graph` prints the
   counts and two lists: frontmatter that does not parse, and a link whose target is missing. Nothing fails.
2. **Those two lists are refused.** `docs check` fails on either.
3. **OKF 0.3 by our own check.** Every file's frontmatter is a YAML mapping with a `type`; the root `decisions/`
   joins; the vendored Bash validator is no longer run.
4. **A schema for every document type.** The list of types is closed; a type nobody declared and a key its type
   does not declare are findings, then refused.
5. **Typed link fields.** A link field's schema names its kind, the types it may point at, its inverse's name and
   the published property it maps to. Its value is an identifier. A missing target or one of the wrong kind is a
   finding, then refused.
6. **`from:` says one thing.** One command drops it from plans, histories, research reports and captures, and
   renames it `about:` on references and notes; a carried goal gains `carriedFrom:`.
7. **The far end is printed.** `bun run beep docs links <packet>` lists a packet's goals. Each "Opened from" fact
   moves onto its goal's SPEC by a command; then `goals:` and the Goals tables go, and a hand-written one is
   refused.
8. **Questions.** A question is an identifier, its wording and a function over the graph. On the real tree it
   asserts only an empty answer ("no active goal rests on a superseded decision"); a growing answer is printed.
   Each has a fixture built to fail it, in the package's tests. `bun run beep docs packet <goal>` prints a goal's
   packet: its own files and every decision that decides it, wherever that decision is filed.

### `decisions-frozen`

1. **The whole loop in one pull request.** The check refuses a change to the body or an existing value of a
   decision `main` holds as answered; a link's target may be repaired. `supersedes:` is a checked list that may
   name a part. A command marks the old file with `superseded_by:`, and the check holds the pair equal. The files
   that tell an agent to edit the old decision change with it.
2. **Who chose.** New decisions say who chose, what was offered, what was recommended and what was answered;
   agreement is computed as agree, against or unknown.
3. **A confirmation is its own decision,** with a `confirms:` list, so the choices made under delegation that
   Benjamin has not confirmed can be listed.

### `terms`

1. **The `Term` type.** `docs/terms/<slug>.md`, held by a `Term` schema (label, other spellings, definition,
   broader term, the mistake an import makes), with the working words as the first files.
2. **The trade words move.** A command writes the 48 bullets of `docs/glossary.md` as term files; the page is then
   generated and held current.
3. **A term points at the ERP vocabulary.** A word the vocabulary defines names its entry, checked to exist, and
   does not repeat its definition.
4. **Documents point at terms,** with a typed link; "a term nothing points at" is a question.

## Rabbit holes

- **One frozen log does not parse.** `explorations/ideal-architecture/DECISIONS.md` has an unquoted description and
  is held by a hash. Step 2 of `documents-graph` either re-freezes it with Benjamin's word or names it as the one
  exception.
- **A plan's step has no anchor.** Steps are table rows, and the plan law knows a row by its first cell. The
  identifier `goals/forms#7` resolves through that cell, never through a Markdown anchor.
- **Rulings inside the frozen logs have no address.** Thirty-seven of 47 goals cite a frozen log, and code cites
  "decision 9d". A frozen log joins a packet whole; an address for each ruling is later.
- **A pass over hundreds of files is a sweep.** Steps 6 and 7 of `documents-graph` each rewrite frontmatter in many
  files: one at a time, by its command alone, rerun and never hand-merged (`docs/standards/sweeps.md`). A plan on
  `main` changes only on a branch of Markdown alone.
- **The scheme is written down in five places.** `CLAUDE.md`, `explorations/README.md`, `goals/README.md`, the
  grill-with-docs skill and its `ADR-FORMAT.md` change in the step that changes what they say, not after.
- **The freeze meets link repair and partial supersession.** Three of four supersessions on `main` replaced a part
  of a decision; a mark that says the whole decision is dead is wrong for them.
- **OKF 0.3 reads `active` as not current.** A generic OKF reader would drop every active goal.
- **Twenty-seven types.** Which stay, and what each must carry, is Benjamin's, asked in step 4.

## No-gos

No folder moves. No RDF, SHACL or JSON-LD is generated. No Python or Bash is added. No `id:` is written into a
file. No inverse is written by hand. No `x-` prefix on our keys. No check that fails because a date passed. No
file every session writes (a register, a metadata module, a table of all terms). Prose is not read against the
terms, and no link is forced on a term's first use. No link kind is read from a body link.

## Map

| Part | Goal and step | Exists or new |
| --- | --- | --- |
| Corpus reader, YAML parse, body links, `docs graph` | `documents-graph` 1, the first slice | NET-NEW under `packages/tooling/tool/cli/src/commands/Docs/`; `yaml` is already a dependency; the line reader it replaces is `Text.schema.ts`'s `Frontmatter` |
| Unparseable frontmatter and missing targets refused | `documents-graph` 2 | joins the six checks of `Docs/Docs.command.ts` |
| OKF 0.3 conformance of our own | `documents-graph` 3 | changes `Docs/Okf.check.ts`; stops running `.agents/skills/okf-open-knowledge-format/scripts/validate.sh` |
| A schema per type | `documents-graph` 4 | extends the one that exists, `Decisions/Decisions.schema.ts` |
| Link fields, identifiers | `documents-graph` 5 | NET-NEW |
| `from:`, `carriedFrom:`, `about:` | `documents-graph` 6 | a command modelled on `decisions move` (`Decisions/Decisions.task.ts`); changes the two READMEs |
| `docs links`, the lists removed | `documents-graph` 7 | NET-NEW command; amends "goals without a brief" |
| Questions, fixtures, `docs packet` | `documents-graph` 8 | NET-NEW; the pattern is `packages/ontology/test/Questions.test.ts` |
| The freeze, `supersedes:`, `superseded_by:` | `decisions-frozen` 1 | the compare with `main` is `Docs/PlanChanges.check.ts`'s, lifted; changes `Decisions/Decisions.check.ts` and both copies of `ADR-FORMAT.md` |
| Who chose, confirmations | `decisions-frozen` 2 and 3 | extends `Decisions.schema.ts` |
| `Term`, `docs/terms/`, the generated glossary | `terms` 1 and 2 | NET-NEW; replaces the hand-written `docs/glossary.md`; generated as `docs/commands.md` is (`Docs/CommandsPage.check.ts`) |
| A term names an ERP entry | `terms` 3 | reads `packages/kernel/src/Terms.vocab.ts` |
| Links to terms, the term questions | `terms` 4 | NET-NEW |

Later, when a reader for it exists: the graph exported as Turtle with the ontology package's writer, the link
kinds already carrying published names. Later, when identifiers resolve: the 582 citations in code checked against
them. Later, when a goal needs it: an address for a ruling inside a frozen log, and for a rule of a standard.

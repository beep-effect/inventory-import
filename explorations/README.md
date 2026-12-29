---
type: Index
title: Explorations
description: How an exploration packet is laid out, its stages, and the rule for graduating it into a goal.
---

# Explorations

An exploration is a question being shaped before anyone builds. Each lives in `explorations/<slug>/`:

- `README.md`: frontmatter `type: Exploration`, `title`, `description`, `status` (`active`, `parked`, `graduated` or
  `dropped`), `stage` (`capture`, `research`, `shape` or `graduated`) and `next`. The body names the next
  open question and keeps a Trail of dated one-liners.
- `CAPTURE.md` (optional): append-only, Benjamin's words verbatim.
- `research/NN-<topic>.md`: numbered reports.
- `decisions/<date>-<slug>.md`: one file a decision, never numbered. Frontmatter `type: Decision`, `title` (the
  decision in one line), `date` and `state` (`open`, `answered` or `superseded`), and on a decision `main` does not
  hold yet who chose (`chose`: `benjamin`, or `orchestrator` under delegation), how it was asked (`asked`: `dialog`,
  `chat` or `delegated`), the labels offered (`options`, a list), the one recommended (`recommended`) and the answer
  (`answer`: a label, or his own words); an open decision carries `options` and `recommended` only. Examples of both
  are in `.agents/skills/grill-with-docs/ADR-FORMAT.md`, and `bun run beep docs check` refuses a new decision without
  them. Omit the dialog’s ` (Recommended)` suffix from every stored label. For a question with several answers, offer
  the sets as labels (for example, “All four” and “The first three”) and write one label each in `recommended` and
  `answer`. A decision that `main` holds as answered or superseded cannot gain any of these fields. One that `main`
  holds as open may gain them when answered; any supplied fields must be valid. The body is Question, Answer,
  Rationale (the options rejected and the recommendation given), and how to
  reverse it. `bun run beep decisions list
  explorations/<slug>` prints them (with `--against`, those taken against the recommendation); no index is committed. Once `main` holds a decision as answered it is not edited
  (`bun run beep docs check` refuses it; a link's target may be repaired and `governs:` follows the code): a change of mind
  is a new answered file whose `supersedes:` lists the decisions it replaces, each by its path without `.md`, a part
  after `#` (an open decision supersedes nothing), and `bun run beep
  decisions supersede <new file>` marks each old one with `superseded_by:`, and `state: superseded` when the whole is
  replaced. A packet begun before 2026-11-29 also has a `DECISIONS.md`,
  frozen: `bun run check` refuses an edit to it (merge-conflicts, "the eight existing logs are frozen").
  Record Benjamin's confirmation as a new dated, answered decision in his words. Under `confirms:`, list the
  whole decisions he confirms, each quoted path without `.md` once. Leave the earlier files intact.
  Run `bun run beep decisions list --unconfirmed` to see which delegated choices still await confirmation.
- `BRIEF.md`: Problem, Appetite, Sketch, Rabbit holes, No-gos and a Map (goal slugs, the first slice, "later, when
  <gate>", each part citing existing code or marked NET-NEW).

## Packets

- [Local-first inventory import](local-first-import/README.md) graduated on 2026-12-21 to [a local CSV and offline restart proof](../goals/offline-import-draft/SPEC.md). The [synthetic CSV rehearsal](../goals/offline-import-draft/history/2026-12-23-recovery.md) passed locally on December 23. The [brief](local-first-import/BRIEF.md) orders the comparison feed, sharing and workbook support.

- [Finding behavioral counterexamples](behavioral-counterexamples/README.md) graduated on 2026-12-16. Its [workflow trial](../goals/workflow-counterexamples/SPEC.md) tests whether an agent can find a hidden mistake and identify a missing rule.

- [Package manifests](package-manifests/README.md) (graduated) covers [public module creation](../goals/package-manifests/SPEC.md), [metadata enforcement](../goals/manifest-enforcement/SPEC.md) and [agent lookup](../goals/package-lookup/SPEC.md).

Each packet keeps its research and decisions. Graduated packets also record decisions their goals ask for.

A decision reaching outside its own packet may name a goal, a numbered step or an exploration in one
`decides:` field. For example, `decides: goals/forms#7` puts that decision in the forms goal's packet.

- [Effect diagnostics](effect-diagnostics/README.md) graduated on 2026-12-15. The [first goal](../goals/discarded-nested-effect/SPEC.md) catches lost Effect work. Six further checks are mapped in the brief.
- [Using effect/Record](effect-record/README.md) graduated on 2026-12-15 to [effect-record](../goals/effect-record/SPEC.md) for migration, typed checks and agent guidance.
- [Auth screens](auth-screens/README.md) graduated on 2026-12-16 to [auth-screens](../goals/auth-screens/SPEC.md): one settings page, a sign-in card that carries every step, mail on D1 previews and the organization screens, ported from better-auth-ui.
- [Verifying the UI with ui-sdk](ui-sdk-verification/README.md) graduated on 2026-12-15. The [first goal](../goals/ui-sdk-verification/SPEC.md) covers required name, keyboard and agent refusal checks plus advisory geometry.
- [Knowledge source drivers](knowledge-source-drivers/README.md) (graduated) maps nine sources for existing prose. Its [first goal](../goals/google-workspace-driver/SPEC.md) covers Google Drive and Docs offline.
- [Repository and package READMEs](readme-standards/README.md) graduated to [README standards](../goals/readme-standards/SPEC.md) on 2026-12-15. The goal covers generation, checks and migration for the root and every workspace.
- [An account pool for every machine](account-pool/README.md) (graduated): each Claude plan, Console credit pool and ChatGPT plan as its own signed-in T3 Code instance on every machine, with a spent thread moved to the next account. Its [goal](../goals/account-pool/SPEC.md) is being built.
- [Turbo's remote cache for every agent, worktree and machine](turbo-remote-cache/README.md) (graduated): one enrollment per machine through the CLI and a write token per machine, so every worktree reads and writes the shared turbo cache. Its [goal](../goals/turbo-remote-cache/SPEC.md) follows the approved brief and is done; [turbo-cache-more-machines](../goals/turbo-cache-more-machines/SPEC.md) enrolled the two machines it deferred, and is done too.
- [Worktree local development](worktree-local-dev/README.md) examines named local app URLs and private Docker services for concurrent agent worktrees.
- [Architectural boundaries](architectural-boundaries/README.md) (graduated): tests which import boundaries Oxlint can enforce against the repository's existing law. Graduated on 2026-12-15 to [catalog-boundary-diagnostics](../goals/catalog-boundary-diagnostics/SPEC.md).
- [Better Auth for inventory](better-auth/README.md) graduated to [auth-provider-foundations](../goals/auth-provider-foundations/SPEC.md) on 2026-12-03. It covers provider setup, Access migrations and authentication for people, organizations and software clients.
- [ideal-architecture](ideal-architecture/README.md): what inventory-import becomes as a model-first Turborepo of deep
  packages, shipped with Alchemy. Graduated on 2026-11-29 to eighteen goals, eleven done; every step of its order of
  work has its goal. No deployment is made until further notice. Its DECISIONS.md stays the
  binding architecture log.
- [ERP taxonomy browser](erp-taxonomy-browser/README.md) (graduated): a FOLIO-style tree and class graph for exploring the ERP vocabulary with Effect UI. The [browser goal](../goals/erp-taxonomy-browser/SPEC.md) follows its signed brief.
- [erp-ontology](erp-ontology/README.md): a vocabulary for an operations ERP that this repository's records point
  at. Graduated to the goal `erp-vocabulary`, whose thin thread is built; slice 1 is built and merged as the goal
  `party-slice` (pull request 23), and the slices after it are not specified.
- [alchemy-domain](alchemy-domain/README.md): everything `@alchemy.run/domain` and what plugs into it offers, concept
  by concept, with how this app would use each. Research, seven rounds of trials, and a brief whose decisions 1 to 40
  he has answered (9 fell away, 24 stands on an earlier answer, 21a followed on 2026-12-14). He signed the brief on 2026-11-26.
  Graduated to the goal `alchemy-domain-uptake`, done on 2026-12-29; `quality`, done the same day, names it too.
- [module-taxonomy](module-taxonomy/README.md): whether the per-unit module shape tried on RPCs in beep-effect gives
  the library's blocks, and the rest of this repository, one consistent structure. A reading, two scratch
  experiments, the whole catalog model tried in the shape, and its decisions, none open. Graduated to the goal
  `module-kinds` (2026-11-27), done on 2026-11-29, and to `module-kinds-everywhere` (2026-11-28), which takes the
  structure to every package. On 2026-11-29 twenty-two more decisions took the same grammar to the UI and client
  packages, graduated to the goal `ui-grammar`, which is being built.
- [merge-conflicts](merge-conflicts/README.md): which files conflict when pull requests meet on `main` and the
  layout that stops it. A census of 461 merges and twelve decisions, each one file in its `decisions/` folder.
  Graduated to the goal `merge-conflicts` (2026-11-29).
- [fallow](fallow/README.md): how fallow's dead-code, dependency, cycle, duplication, health and changed-code
  analyses, its agent kit and its GitHub Action are adopted without duplicating the repository's own gates. Graduated
  to the goal `fallow` (2026-11-29); its pull request 1 is merged (#138), and pull request 2 (#151) closes it; decision 14 is answered.
- [identity](identity/README.md): the identity package redesigned for one composer per package
  (`export const $I = Identity.make("<npm name>")`), with a law that holds every schema, service key and model block
  to it. Eight research reports, a scratch experiment with the design as tested code, and 26 decisions. Graduated to
  the goal `identity` (2026-12-03).
- [repository-acceptance](repository-acceptance/README.md): the five deductions in the inventory importer review.
  Graduated to the goal `repository-acceptance`, which is being built.
- [effect-test-services](effect-test-services/README.md): where tests and code should use Effect's `TestClock`,
  `TestConsole` and `TestSchema`. The three modules read, an inventory of 87 places, and fourteen decisions. Graduated
  to the goal `test-services` (2026-11-29), not yet begun.

- [observability](observability/README.md): where Effect's Cause, Exit, S.Defect, ErrorReporter, Formatter, Logger,
  observability and devtools modules belong in this repository's failures, logs, spans, metrics and teardown, and
  how the practice reaches the standards, the laws and the skill. Five reports and thirty-two decisions. Graduated
  to the goals `failures-said` and `rich-telemetry` (2026-11-29).

- [knowledge-format](knowledge-format/README.md): which standard the documents follow, whether goals and
  explorations join docs as connected data, and how the repository gets a structured glossary. Six reports, an
  ADHD run on five providers and seventeen decisions: our own schemas are the law with the files kept valid OKF,
  nothing moves, a link is written once, a decision is frozen once answered, a term is a file. Graduated on
  2026-12-03 to the goals `documents-graph`, `decisions-frozen` and `terms`.

- [traits](traits/README.md): whether Traits (agent preferences as Markdown files, checked by a decision model
  through MCP) is set up here, as the judge of the rules no law can decide. Four reports, a trial of crispen's
  ladder on 24 files from history, and 24 decisions. Graduated to the goal `traits` (2026-12-03), not yet begun.

- [JSDoc interconnections](jsdoc-interconnections/README.md) explores how to require links between schemas and
  their encoded types and review every first-party module for useful connections. Graduated on 2026-12-15 to
  `doc-link-inventory`, `doc-link-law` and `doc-link-sweep`.

- [documentation](documentation/README.md): what a doc comment and a code comment may hold, how the standard is
  checked and kept true, and how it is published as an API reference. Eleven reports, a trial page on `effect/ui`
  and twenty-one decisions. Graduated to the goals `doc-standard`, `doc-loop`, `doc-migration` and `doc-site`
  (2026-12-03), not yet begun.

- [i18n](i18n/README.md): how every word a person reads here comes to be said in their language. Ten reports (a
  census, Effect's hooks, General Translation, the libraries, the services, multilingual ontologies, locale beyond
  words, an ADHD run, a synthesis and a check of its claims) and twenty-three decisions: Spanish first, translations
  in git, words as Effect Schema data, codes on the wire and in D1. Graduated to the goal `locale-foundations`
  (2026-12-03), not yet begun.

- [agent-metrics](agent-metrics/README.md): a coding-agent metrics and eval system designed from first principles
  for a team on many harnesses and providers. Three reports (what exists, the field checked on 54 claims from five
  research lanes, an ADHD run on six providers) and twenty-two decisions: each harness's own files kept on R2 as
  the record, tables rebuilt from them, outcomes swept from the repository, an MCP server of briefings and
  read-only SQL, a loop that only opens pull requests. Graduated to the goals `agent-record`, `agent-outcomes`,
  `agent-briefings` and `agent-loop` (2026-12-03). The first three are done; `agent-loop` was dropped on 2026-12-29.

- [data-table](data-table/README.md): a data table derived from the model, to replace the one in the UI package:
  columns, cell values, faceted filters, sorting, aggregation and grouping matched from `@alchemy.run/domain` blocks
  through a port of OSDK's core, drawn by new React primitives, with the Signalt table as the reference for look and
  feel. Eleven research reports, a scratchpad experiment of seven slices and forty-eight decisions in the packet.
  Graduated to the goal `data-table` (2026-12-05), not yet begun; `data-table-items` follows it.

- [agent-autonomy](agent-autonomy/README.md): the routine waits agents brought to Benjamin and the guidance
  that sent them there. Three reports and twelve decisions. Graduated to `onepassword-write-route`,
  `standing-authority`, `agent-sign-in`, `blind-secret-capture` and `consoles-as-code` on 2026-12-04.
  The first two started and three were seeded.

- [app-mapping-tools](app-mapping-tools/README.md): which tools let coding agents map a web app whose code they
  cannot read, and how an agent is held to strict rules while it does. One report (three research lanes, 124
  claims, 100 sceptic verdicts), a brief read twice by critics and four decisions. Graduated to the goal
  `app-mapping-tools` (2026-12-04), not yet begun.

- [change-taxonomy](change-taxonomy/README.md) (graduated to [commit-record](../goals/commit-record/SPEC.md)): names and a closed vocabulary for CI jobs, pull requests and commits,
  so the history can be queried, fed to a knowledge base and read by a later change ontology. Opened on 2026-12-04;
  a census of `main`, two divergent runs and four decisions, answered.

- [codemods](codemods/README.md): which codemods and deterministic lint fixes to write so a refused change is
  repaired by a command, the ledgers empty by sweep, and the checks cost less to run. Opened on 2026-12-05; a census
  of 89 laws by how each can be repaired, a report on engines and costs and fifteen decisions. Graduated to the goal
  `safe-fixes` (2026-12-05), not yet begun.

- [ci-sharding](ci-sharding/README.md): whether and how the CI check is cut into shards as beep-effect's is, so a
  run answers sooner without waiting longer for a runner. Two reports and sixteen decisions. Graduated to the goal
  `ci-plan` (2026-12-05), started.

- [check-selection](check-selection/README.md): how a change comes to run only the checks it can fail, locally and
  in CI. beep-effect's system read, this repository's runs measured, and sixteen decisions: on top of `ci-plan`, a
  nightly full run backs every skip, the laws run before the heavy jobs start, and a law runs when the change
  touches what it reads. Graduated to the goal `check-selection` (2026-12-05), not yet begun.

- [verification-ladder](verification-ladder/README.md) (graduated): which of the techniques that turn agent
  judgment into deterministic checks this repository holds and which it lacks, rung by rung (shape, static
  analysis, tests, formal methods, runtime, the feedback loop, agent judgment). Five reports, four trials and a
  brief. Graduated to the goal `take-back-agreement` (2026-12-10), not yet begun.

- [builder-runtime](builder-runtime/README.md) (graduated): what an app builder runs on (actors on `effect/cluster`
  or Durable Objects, durable workflows, sandboxes, git, state machines, one screen kit drawn by two renderers),
  read before any domain is designed. One report, checked by sceptics, a brief and thirteen decisions. Graduated to
  the goal `workflow-table` (2026-12-09), not yet begun; its brief orders three more.

- [ui-sdk-migration](ui-sdk-migration/README.md): every shadcn component moved to ui-sdk in one pull request. Three
  reports (the web's documentation, strategies and articles; ui-sdk's API and a map of each component; a census of
  this repository and its lane cut) and twelve decisions. Graduated to the goal `ui-sdk-migration` (2026-12-09), not
  yet begun.

- [Federated knowledge](federated-knowledge/README.md) graduated on 2026-12-15 to
  [knowledge-domain](../goals/knowledge-domain/SPEC.md). The first goal proves in memory how a correction
  changes what we know about a blocked step while preserving what we knew earlier; it is being built. The second,
  [knowledge-surfaces](../goals/knowledge-surfaces/SPEC.md), was seeded on 2026-12-17.

- [versioning](versioning/README.md) (graduated): what a version is across CLIs, MCP servers, schemas, and APIs, what counts as a
  breaking change, and the check that refuses one. Opened on 2026-12-14 in `capture` stage and graduated on 2026-12-15
  to [inventory-read-compatibility](../goals/inventory-read-compatibility/SPEC.md) (launch held until PR #1805 merges).

An exploration that has graduated stays here, with its research and its decisions: the goals link to them, and
nothing is deleted (Benjamin, 2026-11-29). `rg '^status:' explorations/*/README.md` lists where each stands.

## Graduation

An exploration graduates when all four hold:

1. `BRIEF.md` has all five parts, the appetite included.
2. No open question blocks the first goal, and each deferred one is logged as deferred with its reason.
3. The Map names the goal, its first vertical slice, and cites existing code or NET-NEW for every part.
4. Benjamin says the brief matches, and that sentence is logged as a decision.

Then `goals/<slug>/SPEC.md` is seeded from the brief, the exploration is set to `graduated`,
and the goal links to the research and decisions rather than copying them.

A goal Benjamin asks for by name, or that a logged decision opens, is valid without a brief when its SPEC cites that
request or decision; it names the exploration whose decisions it logs in `from:`. A goal’s `from:` holds the packet identifier, such as `explorations/ideal-architecture`. A goal that continues another also gives its predecessor in `carriedFrom:`. References and notes name their subject in `about:`; plans, histories, research reports and captures take their packet from the folder. The goal SPEC links to the brief, request or decision that opened it. List the packet’s goals and their current status with `bun run beep docs links explorations/<slug>`. Each goal writes its own forward link. The packet README gives the command and a search of the goal specifications.

`bun run beep docs check` holds every file here to Open Knowledge Format 0.3 with the repository's own check: frontmatter
that is a YAML mapping and names its `type`, links that lead somewhere, and an `index.md` or `log.md` held to the
format's rule for one (goals/documents-graph, step 3). It holds each file's frontmatter to the schema of its type too:
the `type` is one of sixteen (`Decision`, `History`, `Reference`, `Research`, `Plan`, `Goal`, `Standard`, `Brief`,
`Exploration`, `Capture`, `Decisions`, `Index`, `Guide`, `Note`, `Glossary`, `Term`), and a key the type does not declare, a
key it requires missing or a value of the wrong shape is refused with the file, the line and what is allowed. The
schemas are the one source of the `status` and `stage` words above, and the check refuses this page when they differ
(goals/documents-graph, step 4). The folder's own `index.md` declares `okf_version: "0.3"` and links here.

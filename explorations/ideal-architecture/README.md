---
type: Exploration
title: Ideal architecture
description: What inventory-import becomes as a model-first Turborepo of deep packages, shipped with Alchemy.
status: graduated
stage: graduated
next: its goals carry the work (the table "Goals" below); DECISIONS.md stays the binding architecture log
goals: [workspace-and-strictness, beep-csv, kernel-drivers, ui-packages, contexts, beep-xlsx, infra, atoms, tooling-cli, defaults-at-boundaries, defaults-closeout, focus-and-friction, person-session, alchemy-uptake, ci-speed, ci-cache, shape-rules, idiom-rules, import-organization, change-classification, create-package, commands-only, drizzle, dual-everywhere, endpoint-services, fn-gen-everywhere, forms, promise-ledger, public-surface, reference-grade, root-scripts, schema-and-unions]
---

# Ideal architecture

Five research reports are in `research/`. This page brings them together. Nothing in it was compiled or deployed;
each report lists what it could not verify.

| Report | Headline |
| --- | --- |
| [01 Alchemy domain layer](research/01-alchemy-domain.md) | An event-sourced engine on Durable Objects, still a fast-moving beta. Borrow its ideas; keep the Effect HttpApi and the D1 core. Its recommendation was reversed on 2026-11-19: see [alchemy-domain](../alchemy-domain/README.md). |
| [02 Alchemy infrastructure](research/02-alchemy-infra.md) | Alchemy can declare, test and ship the app end to end. Keep D1 with raw SQL. No cluster, Drizzle or R2 yet. |
| [03 Effect v4 modules](research/03-effect-modules.md) | `Model.Class` for stored rows and `@effect/ai-openrouter` are clear wins. Atoms are possible but costly. GraphQL adds nothing. |
| [04 beep-effect direction](research/04-beep-direction.md) | Two contexts in the model-first shape, nineteen packages and one app. `@beep/csv` first, `@beep/xlsx` last. |
| [05 Alchemy, unused](research/05-alchemy-unused.md) | Eight things Alchemy offers that the repository does by hand or not at all, outside the domain library; the Worker as an Effect is the large one, deferred. Read from source, none run. |

The brief for `beep-csv` (step 4) is [BRIEF.md](BRIEF.md). Each later goal's brief is its own file,
`BRIEF-<goal>.md`; the first brief keeps its name. Benjamin said each of the eight briefs matches, and each became a
goal. The packet graduated on 2026-11-29 (DECISIONS.md, "graduation"): every step of the order of work has its goal,
and this file's DECISIONS.md stays the binding architecture log, where the rounds of its goals and the
repository-wide rules keep being logged.

## Goals

Eighteen goals name this packet in their `from:`. Eight came from a brief Benjamin said matches; the other ten were
opened by a request of his or by a logged decision, which their SPEC cites (DECISIONS.md, "goals without a brief").
Status as of 2026-11-29; each goal's SPEC is the current word.

| Goal | Opened from | Status |
| --- | --- | --- |
| [workspace-and-strictness](../../goals/workspace-and-strictness/SPEC.md) | steps 0 to 2; accepted as opened ("packets") | done |
| [beep-csv](../../goals/beep-csv/SPEC.md) | step 4, [BRIEF.md](BRIEF.md) | done |
| [kernel-drivers](../../goals/kernel-drivers/SPEC.md) | step 5, [BRIEF-kernel-drivers.md](BRIEF-kernel-drivers.md) | done |
| [ui-packages](../../goals/ui-packages/SPEC.md) | step 6, [BRIEF-ui-packages.md](BRIEF-ui-packages.md) | done |
| [contexts](../../goals/contexts/SPEC.md) | step 7, [BRIEF-contexts.md](BRIEF-contexts.md) | done |
| [beep-xlsx](../../goals/beep-xlsx/SPEC.md) | step 8, [BRIEF-xlsx.md](BRIEF-xlsx.md) | done |
| [infra](../../goals/infra/SPEC.md) | step 9, [BRIEF-infra.md](BRIEF-infra.md) | done |
| [atoms](../../goals/atoms/SPEC.md) | [BRIEF-atoms.md](BRIEF-atoms.md), after infra | done |
| [tooling-cli](../../goals/tooling-cli/SPEC.md) | [BRIEF-tooling-cli.md](BRIEF-tooling-cli.md) | done |
| [defaults-at-boundaries](../../goals/defaults-at-boundaries/SPEC.md) | decision "the defaults law" (2026-11-23) | done |
| [defaults-closeout](../../goals/defaults-closeout/SPEC.md) | the work defaults-at-boundaries left | done |
| [focus-and-friction](../../goals/focus-and-friction/SPEC.md) | his request of 2026-11-26 | done |
| [person-session](../../goals/person-session/SPEC.md) | step 3 of focus-and-friction, on his answer | active; step 1 is his |
| [alchemy-uptake](../../goals/alchemy-uptake/SPEC.md) | his request, from [research 05](research/05-alchemy-unused.md) | done |
| [ci-speed](../../goals/ci-speed/SPEC.md) | his request of 2026-11-26 for an audit | active |
| [ci-cache](../../goals/ci-cache/SPEC.md) | ci-speed's step 9, moved by his decision of 2026-11-29 | active |
| [change-classification](../../goals/change-classification/SPEC.md) | his request of 2026-11-29, the decision "change classification, round two" | done |
| [shape-rules](../../goals/shape-rules/SPEC.md) | his six rules of 2026-11-29 | active |
| [idiom-rules](../../goals/idiom-rules/SPEC.md) | his three rules of 2026-11-29 | active |
| [import-organization](../../goals/import-organization/SPEC.md) | his rules of 2026-11-29, IM-1 to IM-8 | active |
| [create-package](../../goals/create-package/SPEC.md) | his request of 2026-11-29, the decisions "`beep create-package`, rounds one to three" | done |

## Where the research disagrees with the request

The request listed many technologies. The research recommended against using several of them. On 2026-11-19 Benjamin
reversed that for the Alchemy domain ("Not borrow use."; DECISIONS.md, "core, reversed"), and marked as wanted, on his
own list of 2026-11-18, the extras the rows below name. How each is used is the
[alchemy-domain](../alchemy-domain/README.md) brief's: he answered its decisions 1 to 40 on 2026-11-22, except 9, which
fell away, and 24, which rests on his infra answer I8; 21a, a point under 21, stays open for move 6, and the later ones
are asked at their move. The recommendation column is kept as it was written, for the record.

| Asked for | What the research found | Recommendation |
| --- | --- | --- |
| Alchemy domain as the core | It does not build on Effect's `schema/Model`. The documented API (npm `2.0.0-beta.87`) already differs from GitHub `main`. Confirm and take-back would stop being one atomic write. | Model-first package shape now, over D1 state tables behind ports. Move the import lifecycle onto an aggregate later, once a release with `Decision` is published. **Reversed 2026-11-19: to be used, all of it. How is the alchemy-domain brief, whose decisions 1 to 40 were answered on 2026-11-22, except 9 (fell away) and 24 (rests on infra I8), with 21a open for move 6.** |
| Effect Cluster, workflows, singletons | The SQL storage needs transactions, which the D1 driver cannot do. The only Workers path keeps state in Durable Objects and is experimental. No step of an import needs them today. | Not now. Revisit if a model pass outgrows one request. **Marked as wanted by him. How is decisions 25 to 28 and 56 of the alchemy-domain brief: 25 to 28 answered on 2026-11-22, 56 on 2026-11-29 ("A workflow with D1").** |
| Drizzle v1 in Durable Objects | A second schema language beside Effect Schema, and no help for the hard SQL (full-text search, triggers, composite keys). | Keep D1 with raw SQL and `Model.Class` row schemas. **Marked as wanted by him. How is decision 26 of the alchemy-domain brief, answered on 2026-11-22: an aggregate per organization, not Drizzle. The brief proposes Drizzle for one import's suggestions at its move 8; not asked.** |
| `@effect/atom-react` and reactivity | Works, but undo per change, invalidate-after-last-write and keep-previous-data paging must be rebuilt by hand. | Keep TanStack Query for the first version; atoms as a later, separate change. **Reversed 2026-11-19 by "client state, reversed": the atoms goal.** |
| `effect/graphql` | A client only. There is no server to call. | Leave out. **Marked as wanted by him. How is decision 54 of the alchemy-domain brief, open.** |
| `@effect/ai-typesafe` for confidence scores | It does not score another model's answer; a score costs a second call to a second vendor. | No second vendor until a labelled calibration run shows a gain. **Marked as wanted by him. How is decisions 45 to 47 of the alchemy-domain brief, open.** |
| Alchemy Git for CI/CD | `alchemy.run/git` is a self-hosted git server. The GitHub provider declares environments, secrets and rules, but not workflow files. | Declare repository settings in a workstation-only stack; keep the workflow file hand-written. **Marked as wanted by him. What it holds is decision 55 of the alchemy-domain brief, open. The stack and the workflow file stand.** |
| distilled 1Password package | It wraps the Connect REST API and cannot resolve `op://` references. | Run deploys under `op run`. **He marked "Discord sign-in, distilled clients" as wanted. The alchemy-domain brief proposes a job for each; none is decided.** |
| R2 presigned uploads | Rows arrive as JSON; a bucket adds cross-origin setup for nothing. | Leave out. Stands: not among what he asked for on 2026-11-19. |
| The four codec packages as a template | They have no filename postfixes, export `./internal/*`, and depend on three packages that are private in beep-effect. | Postfix in every filename, exact exports, and vendor the needed subset of `@beep/identity`, `@beep/schema`, `@beep/utils`. |
| Lift the current reader into `@beep/csv` and `@beep/xlsx` | The reader wraps papaparse and SheetJS. Effect ships `effect/encoding` `Csv`, `Zip` and `Xml`. | Write both engines; use the old reader as the parity test. |
| tsgo strictness from beep-effect | The compiler flags already match. The gap is Effect diagnostic severities: 2,167 errors, 744 in own code. | Strict for new packages; fix on move for the rest; vendored ui excluded. |

## The proposed repository

```
inventory-import/
├─ apps/inventory/                 Worker + SPA, one Vite build, migrations, integration tests
├─ packages/
│  ├─ kernel/                      ids, sign-in middleware, activity line
│  ├─ access/   contract model host web     who may do what: people, roles, activity, model allowance
│  ├─ catalog/  contract model host web     items and imports (they share one atomic write)
│  ├─ ui/  review/                 design system; the review region
│  ├─ drivers/  d1  better-auth  ai
│  ├─ infra/                       @beep/infra: Alchemy stacks, stage config, GitHub settings
│  └─ foundation/modeling/  identity schema utils csv xlsx
├─ explorations/  goals/           simplified packets
└─ turbo.json  tsconfig.base.json
```

## Order of work

Each step ends with the full check and an import of the messy sample in a browser, three numbers agreeing.

0. Remove the timed-build tooling and rename the starter's placeholder names. Done: `workspace-and-strictness`.
1. Workspace and Turborepo; the app moves unchanged to `apps/inventory`. Done: `workspace-and-strictness`.
2. tsgo profile from beep-effect, staged. Done: `workspace-and-strictness`.
3. Vendored `@beep/identity`, `@beep/schema`, `@beep/utils`. Done without a goal of its own (`9b0a72f4`, 2026-11-18).
4. `@beep/csv`, proved against today's reader, which is then removed. Done: `beep-csv`.
5. Kernel and drivers. Done: `kernel-drivers`.
6. UI packages. Done: `ui-packages`.
7. Contexts: `access`, then `catalog`. Done: `contexts`.
8. `@beep/xlsx`. Done: `beep-xlsx`.
9. `@beep/infra` and the first deploy to inventory.beep-effect.com. Built as far as this machine allows: `infra`;
   the deploy waits on Benjamin's Cloudflare login and `alchemy state bootstrap`.

## Trail

- 2026-11-29: graduated on Benjamin's "lets graduate all exploration packets" (DECISIONS.md, "graduation"):
  eighteen goals, eleven done; DECISIONS.md stays the architecture log; ten goals opened without a brief are valid by
  "goals without a brief", and the two thin briefs stand as signed.
- 2026-11-29: [goals/atoms](../../goals/atoms/SPEC.md) done: the kit's batch 4 (the stepper, the file upload, the
  tour, the action bar) moved to atoms, the kit lint and `refs:check` read `packages/ui/src/components` and
  `src/hooks` whole, and the SPEC's acceptance was seen on a fresh database.
- 2026-11-29: [goals/shape-rules](../../goals/shape-rules/SPEC.md) written from Benjamin's six rules on services,
  `Effect.fn` generators, `dual`, Opaque structs and schema types (decisions "shape rules", rounds one and two);
  every question answered before its laws.
- 2026-11-26: [goals/ci-speed](../../goals/ci-speed/SPEC.md) written from an audit of `turbo.json`, the workflows, the
  tests and the checks ([AUDIT](../../goals/ci-speed/AUDIT.md)): a run is about 11 minutes, replays nothing in its
  check job and carries everything on two slots. Nothing built; its decisions answered the same day in three
  rounds, the cache on beep-effect's Worker with the workstation writing ([PLAN](../../goals/ci-speed/PLAN.md)).
- 2026-11-26: [goals/alchemy-uptake](../../goals/alchemy-uptake/SPEC.md) written from
  [research 05](research/05-alchemy-unused.md): eight things Alchemy offers that the repository does by hand or not
  at all. Nothing built; four decisions open, each blocking one step ([PLAN](../../goals/alchemy-uptake/PLAN.md)).
- 2026-11-19: [goals/infra](../../goals/infra/SPEC.md) built as far as this machine allows: the seeds out of the
  migration, closed sign-up, `@beep/infra` with the stage plan and the two stacks, `deploy.yml`. Nothing deployed;
  the next step is Benjamin's login and `alchemy state bootstrap` ([PLAN](../../goals/infra/PLAN.md)).
- 2026-11-19: Benjamin answered BRIEF-atoms.md (A1 to A5) and said it matches; its goal opens after infra.
- 2026-11-19: Benjamin answered BRIEF-infra.md (I1 to I9) and said it matches; order of work: the Effect-imports
  migration, then infra, then atoms.
- 2026-11-19: BRIEF-atoms.md written after Benjamin's rule "useEffect banned with no exceptions"; the decision
  "client state" is reversed; nothing built.
- 2026-11-19: BRIEF-infra.md written for the goal `infra` (step 9); nothing built or deployed; awaiting "the brief
  matches" and nine decisions.
- 2026-11-19: goal `beep-xlsx` done: the app reads workbooks through `@beep/xlsx`; the SheetJS reader removed, and
  SheetJS kept only as the package's test oracle.
- 2026-11-19: goal `beep-xlsx` opened from BRIEF-xlsx.md after "The brief matches", X1 to X6 answered.
- 2026-11-19: Benjamin answered X1, X2, X4, X5 and X6 of BRIEF-xlsx.md; X3 is open and the brief is not yet said
  to match.
- 2026-11-19: BRIEF-xlsx.md written for the goal `beep-xlsx` (step 8); awaiting "the brief matches" and its six
  decisions.
- 2026-11-18: goal `contexts` built: `access` and `catalog` each as `contract`, `model`, `host` and `web`, with
  `@inventory/client` between the screens and the API; the app composes them. Its PLAN's closing note says what
  still differs from the brief, and what `@beep/xlsx` and `@beep/infra` should know.
- 2026-11-18: goal `ui-packages` built: `@inventory/ui` and `@inventory/review`.
- 2026-11-18: goals `ui-packages` and `contexts` opened after "the brief matches" for both.
- 2026-11-18: BRIEF-ui-packages.md and BRIEF-contexts.md written for the goals `ui-packages` (step 6) and
  `contexts` (step 7); awaiting "the brief matches".
- 2026-11-18: goal `kernel-drivers` done: the app runs on `@inventory/kernel`, `@beep/d1`, `@beep/better-auth` and
  `@beep/openrouter`; the Vercel AI SDK and Drizzle are removed.
- 2026-11-18: goal `kernel-drivers` opened from BRIEF-kernel-drivers.md after "the brief matches".
- 2026-11-18: BRIEF-kernel-drivers.md written for the goal `kernel-drivers` (step 5); awaiting "the brief matches".
- 2026-11-18: goal `beep-csv` done: the app reads CSV through `@beep/csv`; papaparse removed.
- 2026-11-18: goal `beep-csv` opened from BRIEF.md after "the brief matches".
- 2026-11-18: BRIEF.md written for the goal `beep-csv` (step 4); awaiting "the brief matches".
- 2026-11-18: goal `workspace-and-strictness` opened for steps 0 to 2 of the order of work.
- 2026-11-18: four research reports written; decisions put to Benjamin.
- 2026-11-19: BRIEF-tooling-cli.md written for a goal `tooling-cli`: a CLI package at `packages/tooling/tool/cli`
  as beep-effect has, and the ten scripts under `scripts/` ported to commands on it. Outside the nine steps; nothing
  built; awaiting "the brief matches" and answers T1 to T8.
- 2026-11-19: Benjamin signed the tooling CLI brief (T1 to T8); goal `tooling-cli` opened.
- 2026-11-19: goal `tooling-cli` done: the ten scripts are commands of `@beep/repo-cli` and `scripts/` is gone.
- 2026-11-19: Benjamin reversed "core": the app uses `@alchemy.run/domain`, all of it. The reading, the trials and
  the brief are the packet [alchemy-domain](../alchemy-domain/README.md); how each part and each extra he marked as
  wanted is used was then open there. Nothing of it was built that day; since 2026-11-22 the library's pin is on
  main and the review's model of move 1 is built on it and merged into main (`0c4c5e5`);
  the rest of the build starts after he signs it (the atoms goal, the other condition, is merged).

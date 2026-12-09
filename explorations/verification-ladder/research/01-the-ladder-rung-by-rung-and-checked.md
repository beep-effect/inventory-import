---
type: Research
title: "The ladder, rung by rung and checked"
description: "What this repository holds on each rung of the verification ladder, the best tool for each gap as three research lanes chose it and sceptics checked it, the ranked gaps, the three trials, a draft design for rule evals, and the census of stray Markdown."
---

# The ladder, rung by rung and checked

Three lanes researched the same brief on 2026-12-09: Claude Fable 5.2 at medium with its deep-research skill
("Fable"), Gemini 4 Neon at xhigh through Antigravity ("Gemini"), and Grok 4.7 at xhigh through its own CLI with X
search ("Grok"). Their reports held 307 distinct factual claims. 95 of them went to Claude Fable 5.2 sceptics, one
a batch in five batches: the claims a choice rests on, the five the lanes disagreed on among them. Each was read
against its primary source that day. 95 verdicts came back: 89 confirmed, 5 corrected, 1 refuted, none
unverifiable. The other 212 claims were not checked.

The rule of this report: a choice rests only on a claim a sceptic confirmed or corrected, with the corrected fact
used. Anything else is marked "said by <lane>, unchecked". The refuted claim is dropped: Grok said the Jazzer.js
README announces the end of its open-source maintenance, and the README says no such thing. Where the lanes differ
and no checked fact settles it, the choice is left open and named. Nothing was installed or run.

"Held today" in the tables was read from this repository on 2026-12-09 (the worktree at commit `5000529b5`), with
`git ls-files` and `rg` over the tracked files of `apps/`, `packages/`, `.github/` and the root `package.json`.
"None found" names what was searched.

## The frame, as read

"Rung" is this [packet](../README.md)'s word. Lauren Tan's post of 2026-12-07
(<https://x.com/poteto/status/2130046873268334977>) numbers seven groups of techniques: codebase shape, static
analysis, testing, formal methods, runtime, the feedback loop, agent judgment. It calls itself "a big (not
exhaustive) list" extracted from the talk, and says neither "rung" nor "tier".

The talk ("All Code Is Slop (Except Mine)", AI Engineer, 17:31, published 2026-11-14,
<https://www.youtube.com/watch?v=O_zcc6Xl12g>) shows one inverted pyramid of five tiers: codebase, static
analysis, verification (formal and runtime), prose (rules, skills, AGENTS.md) and human review. The post splits
the static-analysis tier, which held tests and CI, into three groups and the verification tier into two, and has
no human-review group.

Read first-hand by a sceptic: the YouTube page with its chapter list, and one frame of the slide at 2:43, served
by the conference site. Read through a third party: the spoken words, from automatic captions (nobody watched or
listened), and the post, from the fxtwitter mirror. pstack, Tan's skills plugin, was read from a local clone whose
cited files matched upstream `main`.

## The census

"Checked" means a sceptic confirmed or corrected the facts under the tool. "Read here" and "counted here" mean
this report read the repository. Fit and effort are the lanes' estimates, all unchecked.

### Rung 1: codebase shape

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| Types and illegal states | Schema-first models; tsgo with one Effect diagnostics profile ([laws](../../../docs/laws.md)) | No gap named | | | Read here |
| Codemods, dead code | `goals/safe-fixes`; Fallow 3.53.0 (`goals/fallow`, `goals/fallow-burndown`) | No gap named | | | Read here |
| Comments as liabilities | Laws `comment-paths`, `provenance`, `silenced` | pstack's `no-comments` deletes comments through a sub-agent; no lane chose it | pstack 0.15.51, MIT (all three, unchecked) | None needed | Behaviour checked |

### Rung 2: static analysis

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| Type check | tsgo on the shared profile | No gap named | | | Read here |
| Custom lint | [Commands](../../../docs/commands.md) lists 98 rows of laws, one of which runs 46 ledger laws in one process, and names 100 distinct `bun run beep laws <name>` commands. The brief's "about 89" is wrong. Oxlint 1.95.0 | No gap named | | | Counted here |
| Boundaries, complexity | Laws `boundaries`, `cycles`, `internals`; Fallow fails a new function above 7 cyclomatic or 10 cognitive | No gap named | | | Read here |
| Type-aware lint | Laws `promises` and `deprecated-apis` run typed rules through `oxlint-tsgolint` 7.0.2009; the packet's README lists a general pass as missing | Not researched | | | Unchecked |

### Rung 3: testing

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| Unit and integration | 1,037 test files, 111 of them slow tests | No gap named | | | Counted here |
| Property-based | 68 files under `packages` and `apps` match `it\.prop\|fc\.assert\|toArbitrary`. The root `package.json` names no `fast-check` | No gap named | effect 4.2.0 here | | Counted here |
| Model-based, races | Seven `*.story.test.ts` files and four fold tests. None found: `fc.commands`, `scheduledModelRun`, `fc.scheduler` | fast-check's `scheduledModelRun`. Its `waitIdle` cannot await work the scheduler does not control, such as a bare `fetch`; a call wrapped with `scheduleFunction` is controlled (corrected) | 4.11.0 (confirmed); MIT (unchecked) | Partial, days | Checked |
| Differential | No test of preview against confirm found | A property that both give the same outcomes (said by Grok, unchecked) | | Hours | Unchecked |
| Contract | `HttpApiTest` in 32 files, `OpenApi` in 38. None found: `oasdiff` | `OpenApi.fromApi` with oasdiff `breaking`, which reports certain breaks (`ERR`) and possible ones (`WARN`) | v1.42.0, Apache-2.0 (said by Fable, unchecked) | Good, hours | Commands checked |
| API fuzzing | None found: `schemathesis` | Schemathesis, a Python tool: inputs from the OpenAPI document, chained operations, credentials by `--header` | 4.35.2, MIT (all three, unchecked) | Partial, days | Behaviour checked |
| Code fuzzing | None found: `jazzer` | Open: fast-check (Fable, Grok) or Jazzer.js, libFuzzer for Node.js (Gemini). Grok's reason against Jazzer.js was refuted | `@jazzer.js/core` 4.0.0, Apache-2.0 (unchecked) | | Open |
| Mutation | `mutants.json` ledgers in seven packages and six dependency patches; `beep mutants` is the gate; Fallow samples two domain packages on a pull request | No gap named | | | Read here |
| Snapshot, golden | None found: `toMatchSnapshot` | No lane chose a tool | | | Not researched |
| Component tests | None found: `@vitest/browser`, `storybook`, `*.stories.*` | Vitest Browser Mode: stable since Vitest 4; CI needs the `playwright` or `webdriverio` provider | vitest ^5.1.2 here; the provider package 5.1.2, MIT (said by Gemini, unchecked) | Good, days | Checked |
| Workers runtime | Miniflare under the D1 test layer; slow tests on running Workers. None found: `cloudflare:test` | `@cloudflare/vitest-plugin`, the new name of `vitest-pool-workers`: simulates D1 and Durable Objects; `abortAllDurableObjects` is a function of `cloudflare:test`; fake time fires no Durable Object alarm | 1.11.1, MIT (said by Fable and Gemini, unchecked) | Partial, days | Checked |
| Coverage | None found: `coverage-istanbul`, `coverage-v8` | Istanbul: V8 coverage is not supported in the Workers integration | 5.1.2 (unchecked) | Partial | Checked |
| Benchmarks | None found: `vitest bench`, `tinybench`, `codspeed` | CodSpeed: $0 for up to 5 contributors; open-source projects apply for credits; its Vitest page names neither bun nor Workers | plugin 6.1.1, Apache-2.0 (unchecked) | Partial | Prices checked |
| Bundle size | None found: `size-limit` | `wrangler deploy --outdir <dir> --dry-run` prints the size; the limit is 64 MiB uncompressed. size-limit for the client (Fable, Gemini) | size-limit 14.3.0, MIT (unchecked) | Good, hours | Limits checked |

### Rung 4: formal methods

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| A solver on the model's own rules | [Verify](../../../docs/verify.md) proves 154 rules from the code of `decide` and `evolve`, for every state the schemas allow and every input | None needed | | | Confirmed |
| A search over sequences | 9 rules over every import, row and group: three commands deep, 200 longer walks, 5,000 more each night. Never proved | None needed | | | Confirmed |
| Sagas and policies | `WriteOnConfirm`, the confirm writer, is skipped by name; the take-back policy is searched. Neither has a rule the prover reads; tests carry them | Trial 1 | | | Confirmed |
| A protocol model | None found: files ending `.qnt`, `.tla`, `.lean`, `.dfy`, `.als` | Quint with `quint verify --backend tlc`; runner-up TLA+ with TLC (all three) | Quint v0.35.0 of 2026-11-27 (confirmed), Apache-2.0 (unchecked). TLA+ tools v1.8.0, MIT (unchecked) | Good, days | Version, backend checked |
| A model kept in step | Verify's lock fails on a rule removed or changed | `quint run --mbt --out-itf` writes traces with the action taken and the values picked. Quint's replay library is Rust. `@firfi/quint-connect` replays in TypeScript: 2.1.1 targets Effect 3; a dist-tag `effect4` holds 2.0.2-effect4.3 | Apache-2.0 (said by Fable, unchecked) | Partial | Checked |
| Proof assistants | None | None: Lean and Dafny do not fit (all three, unchecked) | | | Unchecked |

### Rung 5: runtime

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| Observability | `goals/rich-telemetry`, `goals/failures-said`, `goals/observability-audit` | Workers export traces and logs, not metrics, as OTLP over HTTP with JSON | | | Confirmed |
| A verify skill | Journeys under `bun run beep app journey`; `playwright-core` 1.65.2; no `run-*` or `verify-*` skill | Trial 3 | | | Confirmed |
| Deterministic simulation | `TestClock` in 110 files | `TestClock.adjust` and `setTime`, provided by `it.effect`. No TestRandom. `effect/testing/TestCrypto` was removed in effect 4.1.0; `Layer.mock` replaces it (corrected). Nothing simulates workerd (all three, unchecked) | effect 4.2.0 here | Good, hours | Checked |
| A hypervisor | None | None: Antithesis Teams is $2,999 a month, needs Linux containers, and instruments Node.js | | No fit | Confirmed |
| Record and replay | None found | Open: D1 Time Travel, no extra cost (Fable); Replay QA (Gemini); Playwright traces (Grok) | | | Open |

### Testing in production

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| Feature flags | None found: `flagship`, `openfeature` | Cloudflare Flagship: a Worker binding or OpenFeature SDKs; beta since 2026-05-26; no price published | `@cloudflare/flagship` 0.7.0, Apache-2.0 (unchecked) | Partial | Confirmed |
| Canary | Previews, staging, and production from a release branch after approval (`deploy.yml`). None found: `traffic` in `packages/infra` or `apps` | Alchemy's `version` prop. Cloudflare describes no rollout gated on health; a Durable Object keeps one version for a deployment; the `Cloudflare-Workers-Version-Overrides` header picks a version | alchemy is vendored here | Partial, days | Confirmed |
| Shadowing, tap compare | None found | Open: Gemini recommends a `waitUntil` shadow of reads; Fable calls it undocumented | | | Open, unchecked |
| Chaos | `WorkerFaults.slow.test.ts` | Local only: `abortAllDurableObjects` | | | Confirmed |
| Load, soak, A/B, real-user monitoring, profiling, on-call | Not searched | No lane chose a tool | | | Not researched |

### Rung 6: the feedback loop

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| CI gates, fast loops | `ci.yml`, the merge queue and gate, nightly proofs; `goals/ci-plan`, `goals/check-selection`, `goals/ci-speed`, `goals/turbo-remote-cache` | No gap named | | | Read here |
| Evals | None | See "Designing the rule evals" | | | |

### Rung 7: agent judgment

| Technique | Held today | Best tool for the gap | Version, licence | Fit, effort | Checked |
| --- | --- | --- | --- | --- | --- |
| Rules, skills, traits | `CLAUDE.md`, 43 folders under `.agents/skills`, 16 traits (`goals/traits`) | No gap named | | | Counted here |
| A measure of each | None | See "Designing the rule evals" | | | |

## Ranked gaps

The lanes' gaps, ordered by mean rank, an unranked gap counting as 11.

| # | Gap | First step | Facts under it |
| --- | --- | --- | --- |
| 1 | Model-check the protocol (Gemini 1, Grok 1, Fable 3) | A Quint module with "only one confirm is written" as an invariant, first shown failing on a planted break | Checked |
| 2 | Race the protocol on the real handlers (Fable 1) | `scheduledModelRun` over a store port wrapped with `scheduleFunction`, or a replay of the model's traces (Grok) | Checked |
| 3 | A verify skill for the import | Trial 3 | Checked |
| 4 | A stop partway through a take-back, in the Workers runtime | `abortAllDurableObjects` mid-walk, then read what is stored | Checked |
| 5 | Property exploration of the review screen | Trial 2 | Checked |
| 6 | Fuzz and contract-test the HTTP API | `OpenApi.fromApi`, oasdiff `breaking`, Schemathesis on a local Worker | Behaviour checked, versions not |
| 7 | Properties of the pure review function | Outcomes add up (Fable); preview equals confirm (Grok) | Unchecked |
| 8 | Measure rules and skills by ablation | The draft below | Checked |
| 9 | A guard against the model drifting from the code (Grok) | Covered files and a sync commit, as pstack's formal skill records | Checked |
| 10 | Canary and flags | A version at no traffic, reached through the override header | Checked |
| 11 | Component tests in a real browser (Gemini) | Vitest Browser Mode on the review table | Checked |
| 12 | Three single-lane gaps: prose turned into laws (Fable), bundle-size and benchmark gates (Gemini), `TestClock` tests of timeouts (Grok) | One each | Mixed |

Gaps 1, 2, 4 and 9 sit in what Verify leaves out: orderings of confirm, take-back and reopen on the real code, a
stop partway through a take-back, and no protocol model. That is the ground of trial 1 as
[re-aimed on 2026-12-09](../decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out.md). Two cautions.
Gemini and Grok ranked "no model" first from a brief that listed no formal check; only Fable read `docs/verify.md`.
And gap 1 as written, a model of the whole of confirm, take-back and reopen, would restate guards Verify already
proves; the trial takes the narrower model. Whether a real-code race test (gap 2) comes before the model, as Fable
ranks it, or after, no checked fact settles.

## The three trials

A trial is done only when it has been seen to fail on a broken variant of the code it guards.

**Trial 1: a model of what Verify leaves out.** The checked facts support Quint v0.35.0 with the TLC backend: TLC
enumerates every state, which needs a small state space, and Apalache checks runs up to a set length. pstack's
skills use TLA+ with TLC, require each property to be shown failing on a broken variant, and record the files
covered and a sync commit. To pass, the model states the confirm writer and the take-back walk across requests
(two presses at once, a stop midway, a retry) with the decided rules as invariants, fails on a planted break, and
catches a scratch break in the real writer. The last needs `--mbt` traces replayed through a driver. Limits: the
lanes' reasons for Quint (cheapest, an npm install) are unchecked, and no checked fact compares it with TLA+. The
TypeScript replay library's `latest` targets Effect 3. Grok says both backends need a JVM (unchecked). A green
model proves nothing of code it is not replayed on.

**Trial 2: Bombadil on the import's screens.** A sceptic read the manual at tag v0.8.1; that it is the latest
release, and MIT, is said by all three, unchecked. Properties are temporal formulas (`always`, `next`,
`eventually`, with `now`) over state read by `extract`. To pass, a specification says the five outcomes add up to
the rows in the file at every state (Grok), a sign-in action gets past the first screen (Gemini), and the run
fails on a variant with a broken count. Limits: `bombadil-action@v3` defaults to Bombadil 0.7.3, and the manual
still prints `@v2`. The default `noHttpErrorCodes` reads only the navigation response, so an API 5xx needs a
property of our own. Custom actions are browser only. Shrinking is experimental; the author calls the tool "early
but usable". Tan says in the talk it caught a few UI bugs and names none. No report outside its maker's own use
names a bug it found (all three, unchecked).

**Trial 3: a generated verify skill.** pstack's `create-verification-skill` writes Launch, Doctor, Drive, Evidence,
Cleanup and Helpers sections and a map of the top three to five features, and demands one end-to-end run before
hand-over. It writes under `.cursor/skills/`, and 59 of pstack's 60 skills run only when typed. Claude Code's
`/run-skill-generator` commits a skill at `.claude/skills/run-<name>/`. This repository has the journeys and no
such skill; its commands-only rule makes the driver a journey command, as Grok says. To pass: one feature of the
import driven as a person does, evidence that outlives cleanup, and a failure seen on a variant that shows a wrong
count. Limit: the lanes differ on the generator, and no checked fact settles it.

## Designing the rule evals

A draft, to be built as steps of [agent-loop](../../../goals/agent-loop/SPEC.md), which has no replay runner yet.

What the checked sources say:

- arXiv:2602.11988: developer-written context files raised success by 2.4% on average, p = 21%, not significant.
  Generated files raised cost by 20% on SWE-bench and 23% on CTXbench and lowered resolution by 0.5% and 2%,
  neither significant.
- Khatri (REALM 2026): 288 runs, no measurable move in correctness. The design could not detect an effect under
  30 points; its 10 to 15 point bound is descriptive.
- arXiv:2611.33943: with at most three trials per condition, a per-task loss shows only beyond about 24 to 30
  points. The figure belongs to SkillsBench's data and is no general rule.
- SkillsBench v4 (arXiv:2602.12670): curated skills raised the pass rate from 33.9% to 50.5% over 87 tasks.
- pstack's `no-prose`: three conditions, three fresh replicates each, blinded diffs, automated probes and a judge
  from another vendor. Its `eval.md` freezes variants, tasks, checks and the threshold before a run.
- Runners: `claude plugin eval --ablation with-without` adds a no-plugin arm (Claude Code v2.1.269 or later).
  Harbor lists all five harnesses used here. promptfoo and inspect-ai: said by Gemini, unchecked.

No checked source gives a cost per run. The packet's decision counts about nine agent runs a task.

The draft:

- **Tasks.** Three to five real, finished tasks of this repository, each with a hidden check: a schema change, a
  screen change, a law finding to repair.
- **Rubric.** Probes first: `bun run check` passes, the hidden tests pass. Then a judge from another vendor reads
  the blinded diff against a fixed list. Tokens and turns are recorded as cost.
- **Conditions.** A: the full instructions. B: the same without the one unit under test. C: a minimal root file.
- **Replicates.** Three per condition as a pilot, read pooled across tasks, never per task; five or more before a
  prune.
- **Prune rule, fixed before any run.** A unit is pruned when B is no worse than A on the pooled pass rate within
  a stated margin and costs no more. A unit a law can replace becomes a law, whatever the result.

## The stray Markdown census

`git ls-files '*.md'` holds 2,673 files; no `.mdx` or `.markdown` file is tracked. Left out: `vendor/` (2 files),
`node_modules` and generated folders (no tracked Markdown was found under `dist`, `build` or `.turbo`).

| Folder | Files | Under the rule of [2026-12-08](../decisions/2026-12-08-stray-markdown-is-refused-by-a-folder-rule.md) |
| --- | --- | --- |
| `explorations/`, `goals/`, `decisions/`, `docs/` | 1,360, 749, 215, 150 | Typed document folders |
| `.agents/` | 165 | The agent kit: 149 under `skills/`, 16 traits |
| `packages/` | 13 | 5 are a package's README; 8 would be refused |
| `scratchpad/` | 7 | Refused unless named |
| `.claude/`, `.codex/` | 7, 1 | Refused unless the agent kit includes them |
| Root | 4 | Refused unless named |

Files the rule would refuse, or that must be named as allowed:

- Root: `AGENTS.md`, `CLAUDE.md`, `DECISIONS.md`, `README.md`.
- `.claude/agents/`: `backend.md`, `domain.md`, `frontend.md`, `qa.md`, `reviewer.md`, `verifier.md`.
- `.claude/skills/agent-sign-in/SKILL.md` and `.codex/skills/agent-sign-in/SKILL.md`, real files beside the
  links into `.agents/skills`.
- `mutants/README.md` in seven packages: `access/contract`, `access/domain`, `catalog/contract`, `catalog/domain`,
  `usage/contract`, `usage/domain` and `review`.
- `packages/ontology/RELEASES.md`.
- `scratchpad/`: `LOG.md`, `README.md`, and under `experiments/` a `NOTE.md` in `data-table`,
  `documentation-site`, `ontology` and `ts-morph-probe`, and `ontology/README.md`.

`apps/` holds no Markdown.

## The questions, as Benjamin decided them

The report raised six questions. Benjamin answered each by dialog on 2026-12-09, each as recommended.

| Question | Answer |
| --- | --- |
| The tool of trial 1 | [Quint, checked with TLC](../decisions/2026-12-09-trial-1-is-written-in-quint-and-checked-with-tlc.md) |
| A replay on the real writer in trial 1 | [Yes, a thin replay written in the trial](../decisions/2026-12-09-trial-1-replays-its-traces-on-the-real-writer.md) |
| What the Markdown law allows beyond the typed folders, `.agents/` and a package's README | [All 27 files of the census, by named pattern](../decisions/2026-12-09-the-markdown-law-allows-the-twenty-seven-files-by-pattern.md) |
| What produces the verify skill of trial 3 | [pstack's contract, written into `.agents/skills`](../decisions/2026-12-09-the-verify-skill-follows-pstacks-contract-in-the-agent-kit.md) |
| Runs a condition before a rule is pruned | [Three as a pilot, five or more to prune](../decisions/2026-12-09-rule-evals-pilot-on-three-runs-and-prune-on-five.md) |
| The runner of the rule evals | [Harbor](../decisions/2026-12-09-rule-evals-run-on-harbor.md) |

One choice stays open and is no decision yet: whether a race test on the real handlers (gap 2) comes before the
model or after. Trial 1's replay covers part of it; the rest is asked when a trial graduates.

## What was not checked

- 212 of the 307 claims: nearly every licence, most versions outside the five disagreements, every price but
  those of Antithesis and CodSpeed, and every fit and effort estimate.
- Two absences the lanes report: no independent report of a bug Bombadil found, and nothing that simulates workerd.
- Whether `quint verify` needs a JVM, and whether the `effect4` tag of `@firfi/quint-connect` works with effect 4.2.
- The fit of each tool to this code: nothing was installed or run, and no trial has started.
- The talk was not watched, and the post was read through a mirror.
- In this repository: a general type-aware lint pass beyond the two laws named, the last row of the production
  table, and the frontmatter of the files in the typed folders. The searches were by name, so a technique held
  under another name reads as "none found".

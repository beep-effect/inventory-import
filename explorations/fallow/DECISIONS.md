---
type: Decisions
title: Decisions
description: Fallow adoption decisions. The open questions first, then the answered ones with the options rejected and how to reverse them.
---

# Decisions

> Frozen on 2026-11-29: this log takes no further entry. A new decision is its own file in the folder `decisions/` beside
> this file, named `<date>-<slug>.md`; `bun run beep decisions move` moves an entry a branch added here. The reason is in
> `explorations/merge-conflicts/decisions/2026-11-29-old-logs-frozen.md`.

## Open

None.

## Answered

### 1. Which of the areas the survey would skip are turned on (2026-11-29)

Question: the survey recommended skipping similar code, security candidates, fallow's mutation testing and the
health badge. Which are turned on anyway?

Answer: all four. "I chose against the recommendation." Runtime coverage stays off (closed-licence sidecar, paid
beyond one capture), and fallow's boundary rules stay off because `laws boundaries` owns them.

Rationale: the recommendation was to skip all four (security 3 of 3 false positives, similar code needs a model
download, mutation overlaps `beep-cli mutants`, the badge needs a commit to `main`). How each is run is asked as
decisions 5 to 8.

Reverse: turn the area off in `.fallowrc.jsonc` and the workflow.

### 2. Whether fallow's CI job reports or fails a pull request (2026-11-29)

Answer: report first, then gate. fallow runs in its own workflow, posts its comment and check run and never blocks,
until the cycles and the small dead-code and dependency set are fixed; then `fallow audit` fails a pull request only
on new dead code, dependency and cycle findings. The required "Check, test and build" job is untouched until then.
"I chose; the agent recommended the same."

Rationale: rejected were gating every new finding at once (open pull requests touching the cycle files turn red),
reporting forever (findings pile up as the 593 did) and adding `audit` to `bun run check` (about 11 s on every run).

Reverse: set `fail-on-issues` back to false, or widen the gated rules.

### 3. The 30 import cycles (2026-11-29)

Answer: broken as a step of the goal. Only the lazy `import()` between `Otlp.layer.ts` and `Telemetry.layer.ts` is
allowed, with a written reason. "I chose; the agent recommended the same."

Rationale: rejected were allowing all 30 and gating only new ones (the 17 real value cycles in catalog-web and
review would stay), and reporting cycles without a gate. Breaking them moves code between files; no data or
behaviour changes.

Reverse: add the cycle to the allowed list with its reason.

### 4. How the agent kit is installed (2026-11-29)

Answer: by hand, in the repository's layout. The `fallow` and `fallow-setup` skills go into `.agents/skills/` with
`.claude/skills` symlinks, as every other skill has; the MCP server is pinned in `.mcp.json` with `fix_apply` and
`submit_feedback` denied; a short pointer goes in `docs/agents.md` instead of fallow's `AGENTS.md` block; no commit
hook. "I chose; the agent recommended the same."

Rationale: rejected were the same plus fallow's `fallow-gate.sh` commit and push hook (about 11 s, needs jq), and
`fallow agent install` as-is (real copies in two places that drift from the symlink convention, and a block outside
`CLAUDE.md`'s structure).

Reverse: delete the skill folders and links and the `.mcp.json` entry.

### 5. How fallow's mutation testing and `beep-cli mutants` share the work (2026-11-29)

Answer: `beep-cli mutants` stays the curated gate. fallow's mutation testing runs as an advisory sweep in
`proofs-nightly.yml` on the model packages and reports surviving mutants; agents may run `fallow mutation --base`
on changed lines locally. Nothing runs on pull requests until the nightly runtime is measured. "I chose; the agent
recommended the same."

Where it runs: the brief he signed (decision 13) says "in `proofs-nightly.yml` or beside it", and it was built beside
it, as the `mutation` job of `.github/workflows/fallow.yml`. `proofs-nightly.yml` opens an issue when a job fails, and
this sweep is advisory.

Rationale: rejected were also running it on every pull request's changed lines (runtime unmeasured, the test suite
runs once per mutant) and retiring `beep-cli mutants` (loses the curated mutants aimed at the proofs and stories).

Reverse: remove the `mutation` job from `.github/workflows/fallow.yml`.

### 6. Where similar-code discovery runs (2026-11-29)

Answer: locally and as a nightly report. Benjamin runs `fallow similar-code setup --local` once on DankStation so
agents can use it; a nightly job runs `similar-code setup --local --yes` with the model held in the Actions cache and
keeps the JSON as an artifact. This decision is his authorization of that download. It never gates. "I chose; the
agent recommended the same."

Rationale: rejected were local only and nightly only. fallow itself keeps similar code out of `audit`, SARIF and the
Action.

Reverse: remove the nightly `similar-code` job; run `fallow similar-code cache clear --yes` (the vectors); delete the
model folder `~/.cache/fallow/similar-code/models` on DankStation; and delete the `fallow-similar-code-model-*` entries
of the Actions cache.

### 7. Where the health badge lives (2026-11-29)

Answer: on an orphan `badges` branch. On each push to `main` a job runs `fallow health --format badge` and replaces
the SVG there; the README links its raw URL. "I chose; the agent recommended the same."

Rationale: the `main` ruleset requires a pull request for every change, so a workflow cannot commit to `main`.
Rejected were a shields.io endpoint on the same branch (one more external service) and an SVG refreshed by pull
request (stale between updates).

Reverse: drop the job, the branch and the README line.

### 8. Where security candidates are reported (2026-11-29)

Answer: in fallow's pull-request comment only, as advisory, never gating, and not uploaded to the Security tab until
the false-positive rate is measured on more pull requests. "I chose; the agent recommended the same."

Rationale: rejected were also uploading SARIF to code scanning (every candidate an alert to dismiss; 3 of 3 checked
were false positives) and a nightly report only.

Reverse: turn the SARIF upload on in the workflow.

### 9. Whether type-aware analysis runs in CI (2026-11-29)

Answer: first fix the coverage, then run it in CI. A goal step finds why only 8 of the 26 tsconfig projects were
fully checked (13 blocking diagnostics, probably the patched effect-tsgo setup) and fixes or configures it; once all
26 pass, the Action runs with `type-aware` and `type-aware-require`, so a partial check fails loudly. The
`private-type-leaks` rule stays off until its 612 warnings are triaged. "I chose; the agent recommended the same."

Rationale: rejected were local opt-in only (CI keeps the class-member false positives) and turning it on now (18
projects fall back silently).

Amended by decision 14: the coverage is fixed, but the two Action inputs are not added.

Reverse: drop the two Action inputs.

### 10. Whether complexity and duplication join the gate (2026-11-29)

Answer: no; both stay in the pull-request comment and the badge as reports. "I chose; the agent recommended the
same."

Rationale: neither has an owning gate today, the 161 existing health findings are untriaged, and thresholds are a
judgement call. Rejected were gating new clone groups only, and gating both on new code with per-package
`thresholdOverrides`.

Reverse: add the rules to the gated set.

### 11. How much inherited dead code is swept (2026-11-29)

Answer: this goal deletes the confirmed-unused files and dependencies, each checked by hand before it goes; unused
exports and types are removed on touch. "I chose; the agent recommended the same."

Rationale: rejected were sweeping exports and types too (a diff across most packages that collides with the parallel
`module-kinds-everywhere` and `shape-rules` work) and only the 7 findings already confirmed.

Reverse: a deleted file comes back from git history.

### 12. How the work is split into pull requests (2026-11-29)

Answer: two. The first adopts fallow as advisory: the package, the config, the agent kit and MCP server, the
pull-request workflow, the nightly jobs and the badge. The second sweeps files and dependencies, breaks the cycles,
fixes type-aware coverage and switches the gate on. "I chose; the agent recommended the same."

Rationale: the first starts collecting signal at once and gates nothing. Rejected were one pull request (nothing
reports until all of it is done) and one per step (six to eight pull requests of overhead).

Reverse: not applicable once merged.

### 13. Whether the brief matches (2026-11-29)

Answer: "Matches, graduate & build." The brief graduates to the goal `fallow`, and pull request 1 is built at once.
"I chose; the agent recommended the same."

Rationale: rejected were graduating without building, and changing the brief first.

Reverse: set the goal to `dropped`.

### 14. What type-aware analysis does in CI, since decision 9 cannot be met as written (2026-11-29)

Answer: leave type-aware analysis out of CI until fallow counts its abstentions apart. The gate catches a new unused
export without it; `typeAware.projects` stays current through `bun run fallow-projects:check`, so turning it on later
is one input; locally `--type-aware` stays opt-in. "I chose; the agent recommended the same."

Rationale: decision 9 cannot be met as written. Decision 9 turns on `type-aware-require` once every project is fully checked. Every project now has no blocking
diagnostic (the Cloudflare patch, and the 64 tsconfig files named, held by `bun run fallow-projects:check`), but
56 are complete and 8 unavailable: fallow's checker abstains on single candidates by its own rules (a comment in
front of a declaration, a file reached through a workspace package, a destructured export), and any abstention
leaves the run partial. With the requirement on, a pull request that only touches `xlsx/src/internal/sheet.ts` would
fail with nothing wrong in it. The gate's probe fails a new unused export, dependency and cycle the same with and
without `--type-aware` (goals/fallow, PLAN, "The gate").

Rejected were `type-aware: true` without the requirement and `type-aware-require` anyway. The options as asked:

- **Leave it out of CI until fallow counts its abstentions apart (recommended, chosen).** The gate works without it; the
  projects list stays current by the law, so turning it on later is one input. Locally `--type-aware` stays opt-in.
  The 4 inherited false positives it would remove (`SheetReader`'s three members, `TestApp`) stay in the report.
- `type-aware: true` without the requirement: those 4 go, and a project can no longer fall out unseen, which was
  decision 9's reason against it alone; it adds the sidecar to every audit.
- `type-aware-require` anyway: fails pull requests that change nothing wrong.

Reverse: add `type-aware: true` (and `type-aware-require: true`) to the audit step.

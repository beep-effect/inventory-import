---
type: Decision
title: "Traits does not apply excludes: said in the standard, and shipped"
date: 2026-12-03
state: answered
reversal: "Patch traits in packages/patches to filter matched files against excludes, or hold checks until upstream mends it."
---

Question: how the setup treats a fault found in review. Traits 0.5.17 passes the `excludes` of `traits.ts` to Effect's `FileSystem.glob` as an `exclude` option, and Effect 4.2.0's glob reads no such option, so every pattern is dropped. Only git-ignored files are left out. Seen through the server: a copy of a file known to break a trait, put in the vendored kit's `hooks` folder, was judged and found.

Answer: say so and ship. `docs/standards/traits.md` and the skill tell an agent to name the files it changed, never a folder; the setup notes record the test; the pull request carries a report for upstream, which Benjamin sends. `traits.ts` keeps its `excludes`, which apply once Traits or Effect is mended. "I chose; the agent recommended the same."

Rationale: a check stays right while agents pass their own files, which the skill already asks. Rejected: a patch of Traits here (more to keep in step at each upgrade, outside the brief's sketch), and holding the pull request until upstream is fixed.

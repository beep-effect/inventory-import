---
type: History
title: "Step 2: the documentation standard and its skill, 2026-12-03"
description: What step 2 of doc-standard wrote (docs/standards/documentation.md, the changed lines of building, engineering, idioms and the schema-first prompt, the documentation skill and the agent files that name it), how it was checked, and what it leaves.
from: goals/doc-standard
---

# Step 2: the documentation standard and its skill, 2026-12-03

This entry belongs under step 2 of [PLAN.md](../PLAN.md). It is kept here because PLAN.md takes no new prose on a
branch.

- **Written.** [docs/standards/documentation.md](../../../docs/standards/documentation.md), DOC-1 to DOC-20: every
  rule of the brief's "The standard" and of each file of the exploration's `decisions/` that bears on a doc block, a
  comment or a category, each with its check. Four checks are built and named (`module-headers:check`,
  `imports:check`, `try:check`, `throw:check`); the rest are named as planned with their step of this plan, or as
  read by the loop. Listed in `docs/standards/index.md`.
- **Changed to match.** `docs/building.md`, "Comments and documentation", `docs/standards/engineering.md`,
  "Documentation", ID-2 of `docs/standards/idioms.md` and the documentation part of
  `docs/standards/schema-first-development-prompt.md` no longer ask for `@example`, `@param`, `@returns` or `@since`,
  nor for a comment to name its decision in prose; `.claude/agents/domain.md` no longer asks for `@since` on a block
  file's exports.
- **The skill.** `.agents/skills/documentation/SKILL.md`, linked from `.claude/skills/` and `.codex/skills/`, listed
  in `.agents/skills/README.md` and in the table of `docs/agents.md`; one worked example per form from
  `packages/catalog/domain` (`itemKeyOf`, `plural`, `CatalogModelPurpose`, `ConfirmStillSaving`, `StageUpload`,
  and comments of `CatalogMember.api.ts`, `OutcomeWord.value.ts`, `ConfirmChanged.rules.ts` and `Review.rules.ts`).
  The backend, frontend and domain agent files name it.
- **Checked.** `bun run docs:check` and `bun run check:changed` pass on the branch.
- **The laws' headers.** The opening doc block of every `*.check.ts` under `packages/tooling/tool/cli/src/commands/`
  (52 files) no longer carries a name, a date, a goal, a step, a pull request number or a path to a decision: the
  reason stays, the provenance went. `test/LawHeaders.test.ts` of the tooling CLI holds it until the provenance law
  (step 8) reads every comment; it failed on the headers as they were (246 lines). The bodies of the laws and their
  refusal messages still carry provenance; they are the provenance law's ledger and the migration's.
- **Open, for Benjamin.** The order of the four tags (DOC-4), the spelling of an example's heading (DOC-6), and how a
  `decision:` pointer names one file when two `decisions/` folders hold a file of the same name (DOC-16). The
  standard marks each open; the laws of steps 6 and 8 are built to the answers.
- **Left.** The vendored `quality-review-fix-loop` skill's reviewer roles still name `@since`;
  that skill is copied from beep-effect as it stands. The fences in the examples of the standard and the skill are
  not run: the runner is step 9.

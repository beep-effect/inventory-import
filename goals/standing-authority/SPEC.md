---
type: Goal
title: Standing authority
description: Give agents standing authority for routine work while keeping the merge gate and production approvals.
status: active
from: explorations/agent-autonomy
---

# Standing authority

Graduated on 2026-12-04 from the [agent-autonomy brief](../../explorations/agent-autonomy/BRIEF.md). Read [report 02](../../explorations/agent-autonomy/research/02-where-work-waited.md) for the evidence behind this goal.

## Objective

On work Benjamin has started, an agent can push a feature branch, merge its own green pull request through the gate, deploy outside production, change approved console settings, use a free dev-server port and clean up its own merged worktree. This rewrite started under the December 4 decision.

> **Do it yourself.** A secret, a token, a sign-in, a console setting, a deploy outside production, a push of a
> feature branch, a dev server, cleaning up your own merged worktree, and merging your own green pull request
> through the gate are yours to do. Do not plan a step for Benjamin that is one of these, and do not ask leave.

> **Still his.** A product or architecture decision. A production release and a production data export. And the
> hard stops, whatever a goal says: a payment method or paid plan; deleting or archiving a 1Password item or
> vault; deleting a repository, a database or a resource that holds data; adding or removing a member of an
> organization or account; DNS or registrar records of a live domain.

## Non-goals

- Seeded goals still start when Benjamin gives the word. A reserved product or architecture decision stays with him.
- GitHub and Cloudflare automation is the seeded `consoles-as-code` goal.

## Constraints

- Keep `bun run beep pr merge <n> --wait --head <sha>` and its red-main and moved-head refusals. Keep the Bash refusal of `gh pr merge`. Report the merge after it lands.
- Preserve dirty and unmerged worktrees, protected branch and tag rules, the production release and export gates, and the hard stops quoted above.
- Re-read held steps before releasing them. Use a new decision where a binding decision needs supersession.

## Acceptance

- [ ] The projected rule and `CLAUDE.md` match the brief. `bun run beep docs commands --write` regenerates the dev-server guidance from source and `bun run beep docs check` passes.
- [ ] A disposable feature-branch push in each configured harness proceeds without a command prompt. Policy inspection or fixtures show that main, release branches, tags and force-pushes are still refused.
- [ ] An agent-owned green PR merges via `bun run beep pr merge <n> --wait --head <sha>`. Gate tests still refuse a red main and a moved head. The Bash hook still refuses direct `gh pr merge`.
- [ ] Two isolated dev-server processes bind separate ports and each owner stops its own. Checks run without requesting a slot. A clean merged fixture worktree is removable and dirty or unmerged ones are preserved.
- [ ] A review of every held plan step records the released procedural steps and the remaining decision or dependency for each hold. The project memory index points to the standing rule in place of the roughly eighty single-use authorization notes.
- [ ] beep-effect and DankStation Ops publish their updated merge and deployment guidance and pass their document checks.

## Decisions

- [Deploy and configure outside production](../../explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md)
- [Merge through the green gate](../../explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md)
- [Graduate all five goals](../../explorations/agent-autonomy/decisions/2026-12-04-five-goals-graduate.md)
- [Routine pushes, ports, checks and cleanup](../../explorations/agent-autonomy/decisions/2026-12-04-push-ports-slots-and-cleanup-need-no-ask.md)
- [Use password and one-time code and test passkeys](../../explorations/agent-autonomy/decisions/2026-12-04-sign-in-is-password-and-one-time-code.md)
- [Keep the packets here and open PRs in the changed repositories](../../explorations/agent-autonomy/decisions/2026-12-04-the-goals-live-here.md)
- [Preserve the hard stops](../../explorations/agent-autonomy/decisions/2026-12-04-the-hard-stops-are-money-deletion-people-and-dns.md)
- [Start two rewrites and seed the builds](../../explorations/agent-autonomy/decisions/2026-12-04-the-two-rewrites-start-at-once.md)

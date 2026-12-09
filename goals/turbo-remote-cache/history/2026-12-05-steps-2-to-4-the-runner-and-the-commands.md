---
type: History
title: Turbo remote cache steps 2 to 4, the rule, the runner and the commands
description: The enrollment and plan schemas, the one rule with its matrix, the runner taking its plan, and cache enroll, status and probe, with what was checked.
---

The enrollment lives in one file per machine, written by `bun run beep cache enroll` with mode 0600, and holds the
Worker's address, the team, the principal and the token's 1Password reference. Its field is named `reference`, not
`token`, because the schema laws refuse a clear-text field named for a token. One pure rule, `cachePlanOf`, decides
each turbo run's cache from the environment, the machine's file, the caller's own words, the Node and Bun pins and
the token's reading; the check's runner uses its plan in place of `cacheTokenEnv`, for turbo commands only, and
prints one line before each run. A plan on the local cache unsets `TURBO_TOKEN` and, when the caller set no mode,
sets `TURBO_CACHE=local:rw`.

Checked: the CLI package's type-check (only main's errors in the census files remained), the rule's matrix and the
commands' tests with a fake HTTP client and a stand-in `op`, and, on tbk-worker before enrollment, `cache status`
printing "local only, this machine is not enrolled" and exiting 0, `cache probe` exiting 1 with "Nothing to probe"
and `cache enroll` refusing a token that is not an `op://` reference with nothing written.

Not checked here: a round trip with the real Worker, any machine's enrollment and a replay between worktrees, which
are steps 5 and 6.

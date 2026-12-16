---
type: History
title: type-aware-lint step 2, the untyped four made errors
description: no-unused-vars (names starting _ allowed), no-useless-escape, no-loss-of-precision and no-extra-boolean-cast set to error in the six configs; on main they had 3 sites left, all allowed by the _ pattern, so no code changed; proved on tbk-worker.
---

# The untyped four made errors

Pull request A of the [plan](../PLAN.md), on branch `type-aware-lint/untyped-four` from `main` at `903eed91e`.

## Configs

The four rules are `"error"` next to the twelve `"off"` lines in the six configs: the root `.oxlintrc.json`,
`.oxlintrc.web.jsonc`, and the csv, xlsx, infra and tool/cli `.oxlintrc.json`. The root says why, citing Benjamin's
`2026-12-08-*-is-a-ci-law` decisions; each package config repeats the rules, since none inherits the root.

```jsonc
"eslint/no-unused-vars": [
  "error",
  {
    "argsIgnorePattern": "^_",
    "varsIgnorePattern": "^_",
    "caughtErrorsIgnorePattern": "^_",
    "destructuredArrayIgnorePattern": "^_"
  }
],
"eslint/no-useless-escape": "error",
"eslint/no-loss-of-precision": "error",
"eslint/no-extra-boolean-cast": "error"
```

oxlint 1.95.0 honours all four option names. A fixture outside the repository, linted with `-c .oxlintrc.json` and
with `-c packages/tooling/tool/cli/.oxlintrc.json --quiet`: `_a` (argument), `_v` (variable), `_e` (caught error) and
`[_x, y]` (destructured) passed; `w`, `a` and `e` without the underscore each failed as an error, and so did `\-` in
a regular expression, `123456789012345678` and `!!!x`.

## Sites and fixes

[Step 1](2026-12-09-count-on-main.md) found 3 sites of the four on `main`, all `no-unused-vars`, and none of the
other three rules. The audit's other twelve, including `SheetLayout.test.ts:61` and `Authenticator.config.ts:149`, were
already fixed on `main` (most by `a47d6d1de`).

| Site | Fix |
| --- | --- |
| `packages/foundation/modeling/utils/src/thunk.ts:269` | none: a rest parameter `_`, allowed by `argsIgnorePattern` |
| `packages/foundation/modeling/utils/src/thunk.ts:310` | none, the same |
| `packages/foundation/modeling/utils/src/thunk.ts:330` | none, the same |

The three parameters give the thunks a signature that takes any arguments. The SPEC keeps names starting `_` allowed,
so they stay. No source file changed in this step.

## Proof, on tbk-worker

| Command | Result |
| --- | --- |
| `node_modules/.bin/oxlint -f json apps packages` | exit 0, 0 diagnostics of any rule (3 `no-unused-vars` before the change) |
| `bunx turbo run lint --force --concurrency=4` (each package's own `oxlint --quiet src test`) | 46 of 46 tasks successful |
| `bun run lint` | exit 0, 48 tasks |

No test ran: no source or test file changed. The red run of a throwaway commit that plants one site of each rule is
still to come, through CI, and will be linked here.

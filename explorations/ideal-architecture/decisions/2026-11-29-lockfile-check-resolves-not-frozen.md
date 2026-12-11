---
type: Decision
title: "`lockfile:check` resolves bun.lock again and compares it, instead of trusting `--frozen-lockfile`"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/test/DepsLockfile.test.ts
---

After I pulled main (5183962b), `bun install` added a line to bun.lock: `@beep/schema` in a workspace's
`devDependencies`. #199 then needed the same kind of fix for `@beep/xlsx`. Both had passed `lockfile:check` and every
CI job. The agent found why: bun 1.4.4's `--frozen-lockfile` does not notice a `workspace:*` dependency that a
workspace's package.json lists and its block in bun.lock does not. A non-frozen `bun install --lockfile-only
--offline`, run on a copy and compared byte for byte, finds it in about a quarter of a second. Three questions. I
chose; the agent recommended the same each time.

- How does the check become that? Options: "beep deps lockfile (Recommended)"; "In-place plus git diff". Answer: a
  `beep deps lockfile` effect/cli command. It copies the root's and every workspace's package.json, bun.lock,
  bunfig.toml and the files they point at into a temporary folder, resolves there offline, and compares the result
  with the committed bun.lock. The `lockfile:check` script runs it, so `check`, `check:changed` and CI get it
  unchanged. The working tree is never written.
- What does it do when bun.lock is behind? Options: "Fail, print the fix (Recommended)"; "Fix it locally and fail".
  Answer: it fails, prints the lines bun.lock is missing or has extra, and says to run `bun install` and commit
  bun.lock. It writes nothing anywhere, in CI or locally.
- A git hook as well? Options: "No hook (Recommended)"; "pre-commit hook"; "post-merge install hook". Answer: no hook.
  The check stops the drift reaching main, so a pull never brings any; a hook has to be installed in every clone and
  is skipped by `--no-verify`.

Reverse: point `lockfile:check` back at `bun install --lockfile-only --frozen-lockfile --offline` and delete the
command. Drop it, too, if a bun release makes `--frozen-lockfile` see the missing workspace line: the command's test
says what it must catch.

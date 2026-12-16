---
type: History
title: Turbo remote cache step 7, the primary clone's .env and the close
description: The three cache lines leave DankStation's primary .env, the probe passes there on the machine's enrollment, and how pull request 1376 reached main.
---

Step 7 is done. Its documents (`.env.example`, the agent guide and `docs/turbo-cache.md`) went to `main` with the
commands in pull request #1376. On 2026-12-09 the lane removed `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN` from the
`.env` of Benjamin's working copy on DankStation, as he
[decided](../../../explorations/turbo-remote-cache/decisions/2026-12-05-the-lane-removes-the-primary-clones-cache-lines.md),
and nothing else: the file went from four lines to one, `TURBO_CACHE_API`, and `git status` there stayed empty.

In that working copy afterwards, with the pinned Node and Bun first on `PATH`:

- `bun run beep cache status` printed "This checkout's environment: TURBO_API, TURBO_TEAM and TURBO_TOKEN are not all
  set, so the machine's file is used", "Token: read with op read." and "Cache: remote read and write as dankstation
  (this machine's enrollment), local ~/.cache/beep/turbo".
- `bun run beep cache probe` printed "Write: PUT ... answered 200: stored.", "Read: GET ... answered 200: the bytes
  read back match." and "Probe passed: this machine reads and writes the remote cache.", and exited 0.

How #1376 reached `main`. Its CI found three things in the branch's own files, each mended on the branch: Fallow's
audit refused `cacheProbe`, `cachePlanOf` and `checkRunIn` as too complex (the probe is now one program for a plan
that writes and one for a plan that only reads); the schema-operations law asked for `UnknownValue.FromJson` where the
machine's file is read; and the misused-spread law, new on `main` by then, asked for `Struct.assign` in four copies of
the cache's inputs. On tbk-worker at the last head, `c057e54b8`, the CLI type-checked, that law passed, and the
`CacheCommand`, `TurboCachePlan` and `Root` tests passed, 52 in all. The pull request was merged on 2026-12-09 by the
drain Benjamin ordered for every open pull request, not through the gate; `main` was green again at `b5aa5a2ab`.

Not done here: no check ran on DankStation but the two commands above, which start no turbo task.

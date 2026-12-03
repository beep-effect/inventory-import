---
type: History
title: "Step 6, the acceptance read from real runs"
description: What the runs after Benjamin's deploy of 2026-12-03 showed of the shared cache, line by line against the SPEC's acceptance, with the run numbers and what does not hold yet.
from: goals/ci-cache
---

# Step 6, the acceptance read from real runs

Read on 2026-12-03, after Benjamin's steps 2 to 4. The GitHub stack's deploy wrote `TURBO_CACHE_API`
(`https://beep-turbo-cache.beep-effect.workers.dev`) and `TURBO_CACHE_TEAM` (`inventory`) at 07:45:53 UTC,
`TURBO_CACHE_READ_TOKEN` at the same second, and the environment `turbo-cache-write`. Each number below is from `gh run
view --log` or from the run's `turbo-runs-*` artifacts (turbo's `--summarize`), which name every task's hash and
whether it came from the cache, and from where.

## A run takes the settings it was created with

Main's push run 47059583807 (head 1465c938) was created at 07:38, before the variables, and its jobs started from
07:45:49 to 07:52, after them. Every job's "The shared cache" step shows `API:`, `TEAM:` and `TOKEN:` empty and says
"No shared cache for this run: turbo keeps its local cache". GitHub fixes a run's `vars` when it creates the run,
not when a job starts. So the runs to read are those created after 07:45:53, and #725's documents-only run
(47060421465, created 07:44:28) is not one.

## The four lines

**1. The token reads and writes its own team, and no more.** Run by the orchestrator at about 07:55 UTC through the
1Password service account (`op run`, no value printed), against the Worker, team `inventory`, with the `ci-pr`
(read) token:

| Request | Token | Answer |
| --- | --- | --- |
| `PUT /v8/artifacts/00000000000000000000000000000000deadbeef?slug=inventory` | `ci-pr` | 403 |
| `GET /v8/artifacts/status?slug=inventory` | `ci-pr` | 200 |
| `PUT /v8/artifacts/00000000000000000000000000000000deadbeef?slug=inventory` | none | 401 |

A read token is refused a write (beep-effect's `Protocol.ts`: a `read` credential asking to upload is
`403 read_only`), and with no token nothing is reached. **Not run:** the line as the SPEC words it, this team's
token asking for team `beep` (`GET /v8/artifacts/status?slug=beep`), which the Worker answers `403 forbidden` by the
same file's order of checks, a token of another team being refused before the bucket is touched. That order is
beep-effect's tested code; the request itself was not sent.

**2. Main's push takes the cache, runs everything and writes it.** The first push run of main created after the
deploy and not replaced by a newer one is 47061159701 (head 7ed6612a, created 07:49:45; the seven pushes between
07:48 and 07:49 were replaced while waiting, as `ci.yml`'s concurrency keeps only the newest). Every job that runs
turbo says "The shared cache, team inventory: local:rw,remote:rw" and "Remote caching enabled", and every one shows 0
cached: `rest` 0 of 99, `laws` 0 of 75 (and its ledgers' second pass 0 of 21), `web` 0 of 5, `slow` 0 of 8, the
proofs 0 of 3, the search 0 of 3, the review region and its mutants 0 of 4. It passed.

It wrote what it made: the pull requests below replayed tasks from `REMOTE` whose hashes equal the ones this run
made (each a `MISS` in this run), and no other run could have put them there. 47059583807 had no cache, and every
other push of main in that hour was replaced before it started.

**3. The next pull requests replay what main wrote.** Every pull request run created after the deploy says "The
shared cache, team inventory: local:rw,remote:r". Read on the runs whose jobs started after main's wrote:

| Run | Pull request | `rest` | `slow` | proofs | search | `web` | `laws` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 47062789704 | #734 | 29 of 99 | 0 of 8 | 0 of 3 | 0 of 3 | 1 of 5 | 0 of 75 |
| 47064500912 | #735 | 26 of 99 | 3 of 8 | 1 of 3 | 1 of 3 | 0 of 5 | 0 of 75 |
| 47064778550 | #739 | 22 of 99 | 3 of 8 | 1 of 3 | 1 of 3 | 0 of 5 | 0 of 75 |
| 47064793843 | #740 | 21 of 99 | 2 of 8 | 0 of 3 | 0 of 3 | 0 of 5 | 0 of 75 |

On #735 every hit is `REMOTE` and its hash is main's: 26 package `lint`s, the usage model's `prove` and `verify`,
and three `test:slow`. "N cached" holds. What does not hold is in the next section.

**4. `test:slow` replays.** On #735 (47064500912) and #739 (47064778550), `@beep/better-auth#test:slow`,
`@beep/d1#test:slow` and `@inventory/access-host#test:slow` replayed from `REMOTE`, saving 2.3 s, 7.5 s and 26.4 s.
`@inventory/app#test:slow` did not: its own files had main's hashes, and its hash changed through `transit`, the
source of the packages it is built from. Both runs tested a main (41f46822) that holds #736, which changed the
catalog's host package. The replay itself works: `test:slow` waits only for `transit`, not for `//#encoded:write`.

**The documents-only pull request.** On a change to documents only, `rest`, `web`, `slow` and the model jobs run no
turbo task at all (`beep check profile` says `documents=true` and their turbo steps are skipped): that is less than
a replay. The `laws` job runs every law, and 46 of its 75 are never replayed (`cache: false`: each compares a
ledger with main's, which no file turbo hashes holds), so 29 can be. Read so far:

- #733 (47062350037, documents only, merged with 7ed6612a, the main that wrote): 1 of 75 cached
  (`//#encoded:write`, from `REMOTE`), and 65 of its 75 laws had the hash main's run made. Its `laws` job ran from
  08:07, before main's `laws` job had written (08:11 to 08:14), so only the one task main had already uploaded was
  there to replay.
- #738 (47064468892, documents only): 0 of 75. Its merge was with main at 41f46822, and that main's push run
  (47064218696) was replaced before it ran, so nothing of that main was written; 1 of its 75 laws had a hash main's
  run made.
- #747 (47068899342, this step's own pull request, documents only, merged with main at 65a4e0fc): 8 of 75 cached,
  every one from `REMOTE`: `ceilings`, `config-sync`, `fallow-projects`, `lockfile`, `patches:prove` (39.7 s saved),
  `private-paths`, `registry-order` and `screens`. 65a4e0fc's own push run (47068866056) was replaced before it
  ran, so these eight are laws whose inputs no merge since main's last write had changed; the other 21 that can be
  replayed read code files that had.

## What does not hold: a code change replays only `lint`

On #735, #739 and #740 the hits in `rest` are `lint` and nothing else: no package's `check`, `test` or `build`
replayed, though most packages were unchanged. Each of those tasks waits for `//#encoded:write` (`turbo.json`, from
goals/merge-conflicts step 3), a root task whose inputs are every code file and `package.json` in the repository. A
task's hash holds its dependencies' hashes, so a change to any code file anywhere gives every package's `check`,
`test` and `build` a new hash. `@beep/csv#test` on #735: its own inputs unchanged, `//#encoded:write`'s inputs
changed in six files of other packages, so its hash changed (f846cb1d0926b1ff on main, 99e49abceabec638 on #735).
`lint`, `prove`, `verify` and `test:slow` do not wait for it, and they replay.

So the SPEC's line "one whose commit passed `bun run check` locally replays those tasks and the proofs" cannot hold
for `check`, `test` and `build` while they wait for one task that hashes the whole repository. It is the same on the
workstation.

## A second limit: few mains write

Between 07:45 and 08:36, 23 pull requests merged (#721 to #743) and one push run of main (47061159701) wrote; the others were
replaced while they waited. A pull request's laws replay only when its merge is with a main whose run wrote, and
after that run's `laws` job has finished. At today's pace of merges that is the exception. Main's own run is not
cancelled while it runs (`cancel-in-progress` only for a pull request); only the waiting ones are replaced.

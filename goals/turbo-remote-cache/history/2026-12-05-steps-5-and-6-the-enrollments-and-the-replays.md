---
type: History
title: Turbo remote cache steps 5 and 6, the four enrollments and the replays
description: Each machine's enrollment and probe as printed, the replay between two worktrees and between machines, and the hashes CI and the worktrees share.
---

Step 5 is done. Each of the four machines ran `bun run beep cache enroll` with its own token's 1Password reference,
and `bun run beep cache probe` stored a few bytes and read them back with that token: PUT 200, GET 200, the bytes
match. A run on tbk-worker, on dankserver, and on DankStation with the pinned Node first on `PATH` prints "remote read
and write". A run in DankStation's default agent shell finds Node 26.14.0, and a run on beep-worker finds Bun 1.4.2;
each prints "remote read only" with the version that differs, and its probe skips the write and reads a hash that is
not there: 404, "the token may read". beep-worker's stored probe ran before the probe learned to skip that write.

Step 6 is half done. The task was `bun run beep check run -- turbo run check --filter=@beep/csv`, at commit
`504222b5f`:

- On tbk-worker one worktree ran it with `--force` and published. A second worktree, its local folder empty, gave
  "3 cached, 4 total" in 1.158s, each of the three a `HIT` from `REMOTE` in turbo's run summary.
- On dankserver, in a fresh worktree with an empty local folder: "3 cached, 4 total" in 518ms, the same three hashes,
  `HIT` from `REMOTE`.
- On beep-worker, the same, in 436ms, on a run that publishes nothing.
- With DankStation's token, a GET of the artifact tbk-worker published answered 200.

The three hashes are `e576d77d9df28112` (`@beep/csv#check`), `947a90b28b585bfc` (`encoded:write`) and
`4b17871d8b8800e9` (`examples:write`). The forced run of `main`'s CI at `69818ec91` printed the same three, so CI and a
worktree on any of these machines name a task's result alike. The fourth task, `patches:installed`, is never cached.

A reference to an item that does not exist gave "Cache: local only, the cache token could not be read (op read
failed)" once, and the run went on and passed.

The last of step 6, on 2026-12-06, in pull request #1376. At the branch's head `ce33303a5`, a worktree on tbk-worker
ran the CLI's type-check with `--force` and an empty local folder: `@beep/repo-cli#check` had the hash
`efb8618288df7e25` and was stored on the Worker with `encoded:write` (`84ce2e7bb046519f`) and `examples:write`
(`7ad37b898cf20e81`). The pull request's CI at that commit (run 47615292525, "Check, test and build of the CLI and the
catalog's domain") printed "cache hit, replaying logs" with each of the three hashes, and closed with "8 cached, 11
total". A pull request's run only reads the cache, and no run of `main` had this branch's files, so what CI replayed
is what the worktree stored. So step 6 is done.

Found on the way: on beep-worker `patches:installed` failed, because `bun install` under Bun 1.4.2 does not apply
`packages/patches/alchemy-domain.patch`. A file `~/.local/bin/bun` stood before the mise shims on `PATH` there. It is
now a link to the shim, with 1.4.2 kept as that machine's own Bun for a project with no pin. In a fresh worktree
after that, `bun run beep patches installed` passed for 7 patched packages, `cache status` printed "remote read and
write as beep-worker", `cache probe` stored and read back, and the `@beep/csv` check gave "4 successful, 4 total" with
3 cached. So all four machines now read and write.

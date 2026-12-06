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

Left of step 6: a worktree's task read as "cached" in a pull request's own CI log, which needs a pull request.

Found on the way: on beep-worker `patches:installed` failed, because `bun install` under Bun 1.4.2 does not apply
`packages/patches/alchemy-domain.patch`. A file `~/.local/bin/bun` stood before the mise shims on `PATH` there. It is
now a link to the shim, with 1.4.2 kept as that machine's own Bun for a project with no pin. In a fresh worktree
after that, `bun run beep patches installed` passed for 7 patched packages, `cache status` printed "remote read and
write as beep-worker", `cache probe` stored and read back, and the `@beep/csv` check gave "4 successful, 4 total" with
3 cached. So all four machines now read and write.

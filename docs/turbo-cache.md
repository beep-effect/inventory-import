---
type: Guide
title: The machine's turbo cache
description: Enroll a machine once in the shared turbo cache, read what a run will do with it, and what being off the pins changes.
---

# The machine's turbo cache

Every turbo run the repository's runner starts (`bun run check`, `bun run check:changed`, the pre-push checks) uses
the cache of the machine it runs on. The settings live in one file per machine, outside any checkout, so a new
worktree needs no step: it reads the same file and the same local folder as every other checkout on the machine.

## What a machine needs

- The pinned Node and Bun on `PATH` (`.tool-versions` and `.bun-version`). Off the pins, the run reads the shared
  cache and publishes nothing (below).
- The 1Password CLI, `op`, able to read the machine's write token. The machine's file holds only an `op://`
  reference; the runner reads the token with `op read` for each run and never writes it anywhere.
- One write token per machine, issued for that machine's principal. Issuing one is not done from this repository.

## Enroll a machine

Run once on the machine:

```sh
bun run beep cache enroll --principal <machine> --token "op://<vault>/<item>/<field>"
```

On tbk-worker, whose item name holds spaces, the reference is quoted whole:

```sh
bun run beep cache enroll --principal tbk-worker --token "op://tbk-worker-development/Inventory turbo cache tbk-worker/credential"
```

`--api` and `--team` default to the cache Worker `https://beep-turbo-cache.beep-effect.workers.dev` and team
`inventory`. The command refuses a token that is not an `op://` reference, reads the token, and asks the Worker for
the team's status. Only when the Worker answers 200 does it write the file, with mode 0600, at
`$XDG_CONFIG_HOME/beep/inventory-import/turbo-cache.json` (or `~/.config/beep/inventory-import/turbo-cache.json`),
and it says where. A refusal writes nothing.

The three lines `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN` in a checkout's `.env` still override the machine's file
for that checkout, but only when all three are set. A token there that is an `op://` reference is read with `op read`;
a plain value is passed to turbo as it is (never commit one).

## Read what a run will do

`bun run beep cache status` prints the machine's file, whether the checkout overrides it, the Node and Bun pins
against what is found, and the one line every turbo run prints before it starts, for example:

```text
Cache: remote read and write as tbk-worker (this machine's enrollment), local ~/.cache/beep/turbo
Cache: local only, this machine is not enrolled; run `bun run beep cache enroll`; local ~/.cache/beep/turbo
```

It always exits 0. `bun run beep cache probe` then writes and reads one random artifact through the Worker. It prints
what the write and the read answered, and fails when the read fails or when a plan that writes had its write refused.
A token that may only read is reported as "reads, cannot write". When the plan only reads (off the pins, or a
caller's mode that reads), the probe publishes nothing either: it says the write is skipped and why, and reads an
address nothing was stored under, where a 404 says the token may read.

## What a run does

- In CI the runner adds nothing: the workflow sets the cache. `cache enroll` still works there, as anywhere.
- A cache mode the caller gives (`TURBO_CACHE`, `--cache`, `--force`, `--no-cache`, `--remote-only`,
  `--remote-cache-read-only`) is the caller's; the runner sets no mode of its own, and a mode that reads no remote
  cache gets no credentials, and 1Password is not asked for the token.
- A machine that is not enrolled, a malformed file or a token that cannot be read gives a run on the local cache only,
  with a line saying why. The check itself goes on.
- On the pins, the run reads and writes the shared cache (`local:rw,remote:rw`).
- Off the pins, the run reads the shared cache and publishes nothing (`local:rw,remote:r`). A caller's mode that would
  write gets no credentials off the pins, and the line says so.
- Outside CI, every run shares the local folder `~/.cache/beep/turbo` unless `TURBO_CACHE_DIR` or `--cache-dir` names
  another. The pre-push checks read the same folder and write nothing.

## Off the pins

"Off the pins" means the `node` or `bun` found on `PATH` is not the version in `.tool-versions` or `.bun-version`. A
result made with another runtime might differ from what CI would make, so such a run never publishes it. Install the
pinned version, or run through mise, to write again.

A bare `bunx turbo` outside the runner reads none of this and gets nothing from the shared cache.

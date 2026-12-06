---
type: Decision
title: "The leftovers check also passes over this user's processes that refuse to be read, while no hook runs"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Also own refusals, if no hook runs"
  - "Other users and process 1 only"
  - "Run it as root once"
  - "Leave them"
recommended: "Also own refusals, if no hook runs"
answer: "Also own refusals, if no hook runs"
decides: goals/check-footprint#2
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-05-check-footprint-leftovers-pass-over-a-process-that-cannot-use-the-repo"
---

I chose that `bun run beep ci leftovers --remove` passes over every process whose open paths refuse to be read, my
own included, and removes an old folder or ref only while no pre-push hook runs and after nothing in it changed for
two hours, as it already requires. The agent recommended the same.

The pass-over I chose first, for another user's processes and process 1, would not have been enough. On this machine
998 processes of root and other users refused, and so did 76 of mine that are not dumpable: the `op` shim, `railway`,
`mcp-grafana`, `1password-mcp`, `ssh-agent`, `gpg-agent`, `scdaemon`, my session's `systemd`, `kwin` and the polkit
agent. Any one of them kept everything, and one of them nearly always runs.

Only the hook's own processes work in its clones, and the tool keeps everything while one runs. What this gives up is
a proof, for each process that refuses, that it has nothing open in a clone; the running hook and the two hours stand
in for it.

Turned down: passing over only other users' processes and process 1, which removes nothing here while any of those
programs runs; running the tool once as root; and leaving the 2.9 GB and 23 refs.

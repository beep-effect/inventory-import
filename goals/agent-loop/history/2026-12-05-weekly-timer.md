---
type: History
title: Weekly loop units and rebuild-machine readback
description: The weekly service and its private review runner, the installation readback on dankserver, and the Cloudflare lookup.
---

The [proposal runner](2026-12-05-loop-runner.md) has a weekly entry point in
[`agent-loop.timer`](../../../packages/tooling/tool/agent-record/systemd/agent-loop.timer) and
[`agent-loop.service`](../../../packages/tooling/tool/agent-record/systemd/agent-loop.service). The timer runs
Sundays at 03:20 UTC and catches up after downtime. The service checks the canonical enrollment and local Witness
paths before invoking `beep agents loop-weekly beep-effect/inventory-import`.

The service reads a private `~/.config/agent-record/loop.env` at installation time. That file supplies
`AGENT_RECORD_CHECKOUT`, `AGENT_LOOP`, and a `PATH` with Bun, Git, gh and Codex. The enrollment's Worker origin
takes precedence over `AGENT_RECORD_WORKER`. The service needs the rebuild machine's local redacted segments
and current Witness tables, read access to the enrolled repository, a Git commit identity, GitHub access for the
loop account, and working headless Codex authentication. The loop account uses its own Worker credential.

The command checks enrollment, the open proposal limit and the Worker credential before cutting new candidates.
If the usable cases fall short of five sessions or fourteen elapsed days, the command ends before starting Codex.
One private, ephemeral session can assess the redacted cuts and edit one file in a disposable checkout. The outer
runner reloads the authoritative evidence, applies the per-pattern threshold, and commits only the approved path.
The existing proposal publisher checks the body and change for private material, checks the open limit again and
opens at most one labelled pull request. The runner scopes the checkout and assessment to the lifetime of the run.

## Operational readback

The coordinating agent checked dankserver over SSH as its configured user. `agent-loop.timer`,
`agent-outcomes.timer` and `agent-briefings.timer` each returned `LoadState=not-found` and
`ActiveState=inactive`. The canonical `~/.config/agent-record/enrollment.json` and
`~/.local/share/agent-record` paths were absent.

The Cloudflare Workers metadata API accepted the existing credentials from the Inventory Import preview and
production Alchemy profiles. Both accounts returned zero script matches for `agent-record` and `ingest`. This
lookup established account access and the absence of a Worker under those names. It did not establish a live
`/loop/candidates` route or a deployed `AGENT_LOOP` binding. The repository's `agent-loop` label is live.

Systemd accepted both unit files and the calendar expression without starting the service. The rollout still
requires a deployed Worker with the loop binding, authenticating a read of its candidate list without exporting
the reply, configuring and installing the units on dankserver, and a real enrolled record that clears the
evidence bar. Step 3 remains doing until that record yields its first qualifying proposal.

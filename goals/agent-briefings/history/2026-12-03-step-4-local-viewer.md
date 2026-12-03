---
type: History
title: Agent briefings step 4, local session viewer
description: Synthetic capture, rebuilt Witness tables, browser verification and shutdown for the local viewer.
---

`bun run beep agents view <session>` reads the exact ID from the local Witness tables and exports the
session, turns, model calls and tool calls via OTLP/HTTP JSON to a viewer bound to loopback for the
command's lifetime. To use an alternate record directory, pass `--data <directory>` to both
`agents rebuild` and `agents view`. The viewer displays recorded UTC timestamps, including the model and
token counts from Witness. Call durations are unknown.

Used invented transcripts in a temporary directory with `beep agents capture` and `beep agents rebuild`.
The browser showed three turns, one model call and two tool calls for the selected session. The matching
Witness counts were three, one and two. The other captured session, the unenrolled fixture and the
synthetic prompt and tool-input markers did not appear. Ctrl+C ended the command with status 130 and
the loopback port refused a subsequent connection. The CLI test also checks exact ID matching, the
session URL, HTML escaping, rejection of unauthenticated OTLP requests and listener cleanup on exit.

The evidence comes from the local capture, rebuild and viewer. No real record was opened.

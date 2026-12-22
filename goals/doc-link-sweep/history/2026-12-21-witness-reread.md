---
type: History
title: Reading the Witness inputs and the remote briefing
description: Two independent readers checked the nine host items. Three additions explain the requests, the subject and where the briefing comes from.
---

# Reading the Witness inputs and the remote briefing

At `1ad6e48c18` two independent readers examined all nine items in the six modules
of the [merged host](2026-12-21-merged-links.md#agent-briefings-host).
They read the source and its destinations before seeing each other's answers.
The block identities, ranges, hashes and target records matched the fresh workspace inventory.
These readings are separate from the automated loop. They replace no earlier receipt.

The readers agreed to keep the command, identity declaration and test links.
They left two headers standalone and the Vitest configuration exempt.
They differed on the other three blocks. I checked the tool registrations, the server
signature and the adapter's return value to settle each finding.

- The [server header](../../../packages/agent-briefings/host/src/Witness.mcp.ts) described
  a read-only connection. A caller choosing a tool now sees its name beside the input it takes.
- The server declaration already linked the SQL reader and the briefing result. The new
  link to `BriefingSubject` explains how to name a package or skill.
- The [adapter](../../../packages/agent-briefings/host/src/WitnessRead.adapter.ts) checks
  the current generation before running SQL locally. For the other operation it sends the
  generation and subject to the worker. Its documentation now distinguishes the two paths.

The identity test, lint and type checks passed. The package-only inventory resolved
the three local links. The workspace inventory resolved all 14 links and showed no
missing companion direction in the host. Removing JSDoc left the same source bytes.
The edited blocks still need independent verification.

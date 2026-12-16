---
type: Decision
title: "Antigravity's push test turns its terminal sandbox off for that session only"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Sandbox off, this test only"
  - "Antigravity never publishes"
  - "Turn its sandbox off for good"
recommended: "Sandbox off, this test only"
answer: "Sandbox off, this test only"
---

# Antigravity's push test turns its terminal sandbox off for that session only

## Question

In the [throwaway clone](2026-12-06-antigravity-is-tested-in-a-throwaway-clone.md) Antigravity's git worked, but
`bun` was still missing. Its shell's PATH already held the mise shims. Its terminal sandbox, on by default, hides
`~/.local/share/mise`, and its settings offer no way to add one folder. The only switch is `enableTerminalSandbox`.
How is its guarded push proven?

## Answer

I chose sandbox off for this test only; the agent recommended the same. The retest ran with
`agy --settings '{"enableTerminalSandbox":false}'`, which is never saved, so Antigravity's saved settings keep the
sandbox. Antigravity can publish only in a session started that way.

## How to reverse

Record that Antigravity never publishes, or save `enableTerminalSandbox: false` so every session can.

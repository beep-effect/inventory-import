---
type: Decision
title: "Antigravity's push test runs in a throwaway clone"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Throwaway clone + PATH fix"
  - "Throwaway clone, no config"
  - "Antigravity never publishes"
recommended: "Throwaway clone + PATH fix"
answer: "Throwaway clone + PATH fix"
---

# Antigravity's push test runs in a throwaway clone

## Question

Antigravity's guarded push failed from a linked worktree. Its command shell could not read the worktree's `.git`,
which lives in the parent clone outside its workspace, and it found no `bun`. The agent had first recommended "the
primary clone", which was wrong: no agent needs Benjamin's working copy. How does the test run?

## Answer

I chose a throwaway clone with a PATH fix; the agent recommended the same, and the orchestrator's dialog got the same
answer. A fresh clone in the session's scratch folder keeps its `.git` inside the workspace, and Benjamin's working
copy is never used. The run then showed that PATH was not the cause of the missing `bun`: the shell's PATH already
held the mise shims, and Antigravity's terminal sandbox hides `~/.local/share/mise`. That led to the
[sandbox decision](2026-12-06-antigravity-runs-the-push-test-unsandboxed.md).

## How to reverse

Test without any change, proving the `.git` part only, or record that Antigravity never publishes.

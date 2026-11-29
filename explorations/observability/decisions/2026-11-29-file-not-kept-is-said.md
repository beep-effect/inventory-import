---
type: Decision
title: "A file that cannot be kept is said in the Upload step"
date: 2026-11-29
state: answered
reversal: "Remove the line; keep the Warn log."
---

Question: how `FileNotKept` is said. It is dropped with `Effect.ignore` today (`SavedProgress.hook.ts`), so a
refresh loses the chosen file without warning.

Answer: a line in the Upload step beside the file's name, which stays while it is true: the file is loaded, and a
refresh would need it chosen again. It is also logged at Warn. "I chose; the agent recommended the same."

Rationale: nothing is lost at that moment, and the person knows before it matters. Rejected: a toast (seen once,
then gone), and a log line only (the refresh still loses the file without a word).

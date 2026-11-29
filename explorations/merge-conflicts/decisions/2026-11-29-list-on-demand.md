---
type: Decision
title: "The list of decisions is rendered on demand; no index is committed"
date: 2026-11-29
state: answered
reversal: "Have the command write decisions/README.md and check it for drift."
---

Question: how a reader sees the whole list once each decision is a file, when an index every decision adds a line to
would be the next conflict file.

Answer: `bun run beep decisions list [packet]` prints title, date and state from each file's frontmatter. Nothing is
committed. "I chose; the agent recommended the same."

Rationale: nothing two branches both edit. Rejected: a generated, committed table (it conflicts again, and GitHub
ignores a regenerate merge driver), and no list at all (open and superseded decisions could not be told apart
without opening files).

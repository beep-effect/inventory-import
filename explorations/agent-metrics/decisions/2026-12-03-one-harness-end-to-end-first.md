---
type: Decision
title: "The first slice is Claude Code alone, from capture to one true number"
date: 2026-12-03
state: answered
reversal: "Capture every harness's raw files first and parse later."
---

Question: what is the first thing built? beep-effect tried to qualify every harness before using one and ended with none; its two lasting wins were each one cheap mechanism.

Answer: one harness, end to end. Claude Code only (about 28 GB on this machine, the most used): capture the raw files, redact, send through the ingest Worker to R2, rebuild the tables, sweep this repository's merges for outcomes, and join them, with a receipt saying what each run could and could not see. It ends with one true number, for example the rework rate by model and effort. Codex, T3 and the rest follow one at a time; the MCP server and the loop are later goals. "I chose; the agent recommended the same."

Rationale: every part is exercised once before any is widened. Rejected: raw capture for all harnesses first (nothing lost, and weeks of collection before anything can be asked); the loop first on what the repository already holds (the fastest path to a harness change, and it cannot say what the agent did).

Known cost, taken with this answer: Codex deletes its JSONL rollouts after about 8 days and T3 compacts its database, so their sessions from before each is added are captured only as far as their SQLite stores still hold them.

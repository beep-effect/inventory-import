---
type: Decision
title: "Questions to Benjamin go to one questions thread"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "One questions thread"
  - "Keep asking here"
recommended: "One questions thread"
answer: "One questions thread"
---

# Questions to Benjamin go to one questions thread

**Question.** While a question to you is open in this thread, I can't merge or pass on anything new. Where should I ask
you things?

**Answer.** One questions thread. Benjamin chose it; the agent recommended the same.

**What follows.** A separate T3 thread titled "Questions for Benjamin" asks him and hands the orchestrator the answer
word for word. The orchestrator checks the answer by reading that thread before it acts on it, and goes on merging
while a question waits. The steps are in the [orchestrate skill](../../../.agents/skills/orchestrate/SKILL.md).

**Rationale.** An open question holds the thread that asks it. In a thread of its own it holds nothing else.

**Relation.** How a question is put and where its answer is written stay as `CLAUDE.md`, "Decisions by dialog", says.
Only the thread changes, and only for the orchestrator.

**Rejected.** Keep asking in the orchestrator's thread: merges and red checks wait for as long as the question does.

**Reverse.** Ask in the holder's own thread again and take the section out of the skill.

---
type: Decision
title: "The model has one neutral unit of work; each repository declares its kinds"
date: 2026-12-03
state: answered
reversal: "Drop the record and answer packet questions by joining on paths and branch names."
---

Question: how do this repository's own units of work (an exploration, a goal and its numbered steps, a quality-loop round) enter a model that must not be inventory-specific? Today the pull-request footer already names the packets a branch touched.

Answer: a generic unit of work. The model has one neutral record: a unit of work with a kind, an identifier, a parent and a state, which sessions, pull requests and outcomes point at. Each repository declares its kinds in a small file (here: exploration, goal, step, round), and a reader command fills them from the repository's own documents. beep-effect, or a repository with plain issues, declares its own. "I chose; the agent recommended the same."

Rationale: it settles the question [built here, liftable](2026-12-03-built-here-liftable.md) left open. Rejected: nothing modelled, every packet question rebuilt by hand from paths (and a step with no files of its own cannot be told apart); tables for explorations, goals, steps, decisions and rounds with their real fields (the richest answers here, and another repository must adopt our scheme or fork the schema).

What follows: the identifier is the one `documents-graph` gives a document (`goals/forms`, `goals/forms#7`); the [rework rule](2026-12-03-held-up-is-rework-within-thirty-days.md) can then leave out a rewrite by a later step of the same goal.

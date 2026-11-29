---
type: Decision
title: "A decision is named by its date and slug, never by a number"
date: 2026-11-29
state: answered
reversal: "Add a number to the frontmatter and a law that refuses a duplicate."
---

Question: how a decision is named and referred to. module-taxonomy numbers its decisions ("decision 36"), and two
sessions in parallel both take the next number.

Answer: `decisions/<date>-<slug>.md`, referred to by the slug in prose and links. The numbered decisions keep their
numbers in the frozen archives. "I chose; the agent recommended the same."

Rationale: no shared counter, so no collision. Rejected: the pull request's number (unknown until it is open, and
several decisions in one pull request need a suffix), and a checked sequence (the collision shows only after the
first branch merges, and the second renames its file and every reference).

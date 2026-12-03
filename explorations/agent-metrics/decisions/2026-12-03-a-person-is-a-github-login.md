---
type: Decision
title: "A person is named by their GitHub login, bound to their ingest token"
date: 2026-12-03
state: answered
reversal: "Name a person by a handle chosen at enrollment and keep a mapping to GitHub logins."
---

Question: what names a person on every record? Provider accounts cannot: four Claude and four Codex accounts sit behind one proxy on one machine, and Grok, Junie, Cursor and T3 record no account at all ([report 01](../research/01-what-exists.md)).

Answer: the GitHub login. A person is their GitHub login, written once in the machine's enrollment and bound to the ingest token, so the Worker stamps it. It is the same name already on commits and pull requests, so sessions join to outcomes with no mapping table. Provider accounts are kept as a separate field, as found in each session. "I chose; the agent recommended the same."

Rationale: it settles the question [me now, team-shaped](2026-12-03-me-now-team-shaped.md) left open. Rejected: a handle chosen at enrollment (works without a GitHub account, and needs a mapping to reach commits); a work email (personal data on every row, and not what commits here carry).

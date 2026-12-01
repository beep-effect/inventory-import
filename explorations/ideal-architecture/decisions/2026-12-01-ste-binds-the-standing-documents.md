---
type: Decision
title: "STE binds the standing documents"
date: 2026-12-01
state: answered
---

Asked by dialog on 2026-12-01, with a count: in `docs/` and the root documents, 1,259 of 3,751 sentences have more
than 25 words (63 files, a rough count by the agent, code and tables left out). He chose the option the agent
recommended.

- Question: which text must follow STE?
- Answer: "Standing documents (Recommended)". `docs/`, `CLAUDE.md`, `AGENTS.md`, `README.md`, the README of each
  package, and the `SPEC.md` of each goal.
- Not bound: a `PLAN.md`, a decision file (it is in his voice: "I chose"), a research report, a frozen
  `DECISIONS.md` (it cannot be edited), TSDoc comments, the words a screen shows, and the skills under `.agents/`.
- Rejected: plus goals and decisions (about 180 more files, and a first-person exception), plus TSDoc comments
  (the largest rewrite, in every package), the architecture documents only.
- Reverse: a new decision widens or narrows the list the command reads.

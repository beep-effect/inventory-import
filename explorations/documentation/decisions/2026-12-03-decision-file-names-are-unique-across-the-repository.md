---
type: Decision
title: "decision file names are unique across the repository, so `decision: <slug>` names one file"
date: 2026-12-03
state: answered
---

Raised while writing `docs/standards/documentation.md` (DOC-16): file names are not unique across `decisions/`
folders. Two folders each hold a `2026-11-29-packet-home.md`, and five hold a `2026-12-03-the-brief-matches.md`, so
a pointer could name two files, the existence check could pass for the wrong one, and DOC-17 could not tell which
decision must list the code. He was asked by dialog, with the recommended option first, and chose it.

- Question: how does `decision: <slug>` name exactly one file?
- Answer: "Unique file names (Recommended)". Every decision file's name is unique across the repository, and the
  pointer law checks it. The two names that are shared today (`packet-home`, `the-brief-matches`) are renamed by the
  step that adds the check.
- Rationale: the pointer stays short and unchanged, and one check keeps it unambiguous. Rejected: "A qualified
  pointer `decision: <packet>/<slug>`" (a longer pointer that carries a folder's name, which moves when a packet
  graduates).
- Changes: `docs/standards/documentation.md` (DOC-16) and the `documentation` skill.
- Reverse: let names repeat and make the pointer `decision: <packet>/<slug>`.

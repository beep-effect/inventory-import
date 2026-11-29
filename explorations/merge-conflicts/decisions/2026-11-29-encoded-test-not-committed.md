---
type: Decision
title: "Encoded.types.test.ts is generated and not committed"
date: 2026-11-29
state: answered
reversal: "Remove the ignore line, commit the files and restore the drift check."
---

Question: what becomes of the 24 generated `Encoded.types.test.ts` files, whose imports are numbered `M0..Mn`, so
adding one module renumbers every line after it.

Answer: git-ignored, written by a turbo task the type-check depends on. "I chose; the agent recommended the same."

Rationale: the file is a pure projection of the source and the type-check is its gate, so nothing is lost; no branch
can conflict on it and `encoded --write` is never forgotten. An editor shows it only after one run. Rejected:
committed with names taken from the path (neighbouring modules still conflict, a stale file still fails), and one
generated test per module (a few hundred small generated files in the tree).

---
type: Decision
title: "The locale machinery is a new foundation package, @beep/locale; each context keeps its cases and catalogs in its contract"
date: 2026-12-03
state: answered
reversal: "Move the package and rewrite its import lines before a second package imports it."
---

Question: where the locale tags, the formatters, the two locale services and the words service live.

Answer: a new foundation package `@beep/locale`, made with `bun run beep create-package` as a primitive, the way `@beep/observability` holds a runtime layer. Each context keeps its own cases and catalogs in its contract package. A catalog file is a new kind in the kinds registry. "I chose; the agent recommended the same."

Rationale: nothing in it is specific to inventory, so it can go back to the starter, and it is what the package command offers today. Rejected: a new capability kind first (a change to the package command before any work starts), and the kernel (it holds shared business language only: ideal-architecture, 'the kernel holds shared language only').

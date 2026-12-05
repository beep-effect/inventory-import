---
type: Decision
title: "The commit scope names a place; the kind of change is its own field"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Scope is where, a Change-Class trailer is what kind"
  - "Scope carries both, from one closed list"
  - "beep commit writes the whole header from the diff"
recommended: "Scope is where, a Change-Class trailer is what kind"
answer: "Scope is where, a Change-Class trailer is what kind"
---

# The commit scope names a place; the kind of change is its own field

## Question

182 scopes are in use, 48 of them once, and 36% of commits have none. The field mixes packages (`catalog-web`),
folders (`scratchpad`), goal slugs (`drizzle`), concepts (`laws`, `review`) and synonyms (`cli`, `repo-cli`, `tool`)
([research 01](../research/01-what-the-history-says.md#commits)). What does the scope mean from now on?

## Answer

Benjamin chose "Scope is where, a Change-Class trailer is what kind"; the agent recommended the same (dialog, 2026-12-04).

## Options

- **Scope is where, a Change-Class trailer is what kind.** Scope is a key into a generated list: workspace packages,
  `goal:<slug>`, `exploration:<slug>` and a few surfaces (`repo`, `ci`, `deps`, `config`). A `Change-Class:` trailer
  (schema, law, ui, doc, decision, config, test, ...) carries the kind, so `laws` and `review` survive as classes.
- **Scope carries both, from one closed list.** One curated list mixing places and kinds; simpler, still overloaded.
- **beep commit writes the whole header from the diff.** The author writes only the subject sentence; type and scope
  are derived. Type (`feat` against `refactor`) cannot be read from paths, so this needs a fallback anyway.

Recommended: the first, because a check selector needs place and kind as separate keys and the history's concept
scopes would otherwise be lost ([research 03](../research/03-commit-taxonomy-ideation.md#2-scope-is-a-foreign-key-into-the-workspace-graph)).

## Reversing it

A new answered decision that supersedes this one, before any goal builds on it.

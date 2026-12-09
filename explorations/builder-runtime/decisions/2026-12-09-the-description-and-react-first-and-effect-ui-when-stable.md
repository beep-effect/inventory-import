---
type: Decision
title: "The description and React first, and effect/ui when stable"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Description and React now, effect/ui when stable"
  - "Both renderers now, one conformance suite"
  - "An A2UI-style screen document, React only"
recommended: "Description and React now, effect/ui when stable"
answer: "Description and React now, effect/ui when stable"
---

# The description and React first, and effect/ui when stable

I chose; the agent recommended the same.

## Question

The screen kit is [one description drawn by two renderers](2026-12-08-one-kit-two-renderers.md), React and
`effect/ui`. When is the `effect/ui` renderer built, and what is the description?

Checked on 2026-12-09 in Effect's source at `5a7df87056`
([report 01](../research/01-the-runtime-lane-by-lane-and-checked.md), section 6): every public module of
`effect/ui` in Effect 4.2.1 is marked experimental and may break in patch releases. Its kit is bound to HTML parts,
and it has no React host, so the two renderers can share logic and description, never markup. A2UI, at v1.0, is a
published format for a screen as a document over a widget catalogue.

## Answer

The description (tokens, words, states, accessibility) and the React renderer are designed first. The `effect/ui`
renderer is written once its modules are no longer experimental. The taxonomy browser and the documentation site
keep using `effect/ui` directly meanwhile.

## Rationale

Building both renderers now under one conformance suite is the earliest proof that the split works, on modules that
may change under it. An A2UI-style screen document drawn by React alone serves generated screens best and sets the
two-renderer decision aside.

Nothing is built on this until the packet has a brief.

## How to reverse

A new decision that builds the second renderer sooner, or that drops it.

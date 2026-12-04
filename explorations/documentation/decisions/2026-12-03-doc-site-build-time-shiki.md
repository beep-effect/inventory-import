---
type: Decision
title: Highlight reference examples with Shiki at build time
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Build-time Shiki"
  - "Plain code"
  - "Small tokenizer"
recommended: "Build-time Shiki"
answer: "Build-time Shiki"
decides: goals/doc-site#1
---

# Highlight reference examples with Shiki at build time

How should TypeScript examples be highlighted on static reference pages?

Run Shiki during the static build. Emit highlighted HTML styled with theme tokens in light and dark mode. Readers get TypeScript grammar highlighting with JavaScript disabled.

Benjamin selected **Build-time Shiki** after considering Plain code and Small tokenizer. [Trial page](../research/09-a-trial-page-on-effect-ui.md)

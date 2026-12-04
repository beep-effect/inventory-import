---
type: Decision
title: "An annotation lead is compared ignoring wrapping"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Ignore wrapping, exact punctuation"
  - "Also ignore one final period"
  - "Exact text"
recommended: "Ignore wrapping, exact punctuation"
answer: "Ignore wrapping, exact punctuation"
---

A schema's doc block takes its lead from the schema's `description` annotation. The annotation-lead law compares the two. 99 leads differed from their annotation only in how the line was wrapped or in one final period. He was asked by dialog, with the recommended option first, and chose it.

- Question: When does a block's lead equal its annotation?
- Answer: "Ignore wrapping, exact punctuation (Recommended)". Runs of whitespace and line breaks are read as one space; every other character must match. The 97 leads that differ by a final period are findings of the law, counted in its first ledger, and `docs fix leads` rewrites them.
- Rationale: A block wraps at the line width and an annotation does not, so wrapping carries no meaning. A period is a character the reader sees on the site. "Also ignore one final period" would leave two spellings of one sentence. "Exact text" would refuse every wrapped lead.
- Reverse: Compare after also dropping one final period, and lower the ledger by the leads that then agree.

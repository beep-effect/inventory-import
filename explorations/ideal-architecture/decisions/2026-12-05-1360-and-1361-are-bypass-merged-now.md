---
type: Decision
title: "#1360 and #1361 are bypass-merged now"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, bypass-merge both now"
  - "No, wait for #1363"
recommended: "Yes, bypass-merge both now"
answer: "Yes, bypass-merge both now"
---

Question: are #1360 and #1361 bypass-merged now, or do they wait for #1363?

Answer: I chose to bypass-merge both now. The agent recommended the same.

Why: both mend main and were clean; waiting for #1363 keeps main red for no gain, since #1363 does not change what
they fix. They land by the method of
[bypass-merging mend pull requests](2026-12-05-main-repair-mend-prs-are-bypass-merged-when-clean.md).

Rejected: "No, wait for #1363" holds two clean repairs behind an unrelated pull request.

Reverse: a merge is not undone by a decision; a later fault is mended by a new pull request.

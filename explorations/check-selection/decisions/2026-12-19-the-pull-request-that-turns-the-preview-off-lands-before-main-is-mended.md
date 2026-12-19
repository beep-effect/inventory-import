---
type: Decision
title: The pull request that turns the preview off lands before main is mended
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
options:
  - "You merge #2171 first"
  - "You merge both by hand"
  - "Keep both waiting"
recommended: "You merge #2171 first"
answer: "You merge #2171 first"
---

# The pull request that turns the preview off lands before main is mended

## Question

Benjamin was to merge #2171, which turns the preview off, once `main` was green
([the decision](2026-12-19-benjamin-merges-the-pull-request-that-turns-the-preview-off.md)). But #2172, which mends
`main`'s red nightly run (one similar-code candidate with no verdict), is red on the preview too, so the gate refuses
it, and `main` cannot go green until #2171 lands. In what order do they land?

## Answer

Benjamin merges #2171 first, from GitHub, once its own checks but the preview have passed, while `main`'s nightly run
is still red (the agent recommended the same). That red is unrelated to #2171. #2172 then gets a run without the
preview and goes through the gate with its "Mends main" line, and the pull requests held behind it follow.

The other options: he merges #2172 and then #2171 by hand, two merges outside the gate; or both wait.

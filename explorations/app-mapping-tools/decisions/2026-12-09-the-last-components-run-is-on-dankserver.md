---
type: Decision
title: "The last components run is on dankserver"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "DankStation, once"
  - "tbk-worker with Playwright's Chromium"
  - "The pull request's preview"
  - "dankserver"
recommended: "DankStation, once"
answer: "dankserver"
decides: goals/app-mapping-tools#16
---

# The last components run is on dankserver

Benjamin delegated the night's decisions to the orchestrator; it chose against the agent's recommendation.

## Question

Step 16's last run is `map components` over the own app's review and Result screens, signed in, after a real import
reaches Result, with its screenshots, then `map validate`. It needs a browser and a running app. DankStation runs no
dev server or Playwright (Benjamin's compute rule), and tbk-worker has no Chrome that runs. Where does it run?

## Answer

On dankserver, which has a working Chrome and Playwright's Chromium in the user cache and little load: a checkout of
its own (not the agent-record runtime clone), one dev server on a free port and one headless browser, both stopped
and the checkout removed afterwards. If dankserver cannot run the app, the fallback is tbk-worker with Playwright's
own Chromium in the user cache, no root, after #1422 lands. Screenshots stay out of git.

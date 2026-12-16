---
type: Decision
title: "The slow project warms Chrome once first"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Raise its limit to 30 s"
  - "Warm Chrome once first"
  - "Skip it with a reason"
recommended: "Raise its limit to 30 s"
answer: "Warm Chrome once first"
---

# The slow project warms Chrome once first

I chose against the recommendation.

## Question

On the hosted runner, `packages/tooling/tool/app-map/test/RecordedStreams.slow.test.ts` timed out at its 15 s limit
while Chrome was still starting. It is the first file in the run, so it pays the runner's cold Chrome start, and the
later files start Chrome in 1 to 3 s. Should its limit rise to 30 s, should the slow project start Chrome once
before the slow files, or should the test be skipped with a reason?

## Answer

Start Chrome once first. A global setup for the app-map slow project
(`packages/tooling/tool/app-map/test/fixtures/WarmChrome.fixture.ts`) starts the system Chrome, opens and closes one
page, and closes it, so no test pays the cold start. Vitest calls that setup and awaits it, so the file joins the
promises law's entry points.

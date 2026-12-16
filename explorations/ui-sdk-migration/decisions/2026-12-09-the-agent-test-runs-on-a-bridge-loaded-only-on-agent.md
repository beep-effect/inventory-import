---
type: Decision
title: "The agent test runs on a bridge loaded only on ?agent"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Bridge loaded only on ?agent"
  - "Preview-only build flag"
  - "jsdom tests per screen in CI"
  - "Drop it from this goal"
recommended: "Bridge loaded only on ?agent"
answer: "Bridge loaded only on ?agent"
decides: goals/ui-sdk-migration#19
---

# The agent test runs on a bridge loaded only on ?agent

## Question

The goal's acceptance asks for ui-sdk's agent test (`createAgent`) to find every control by name on the import's four
steps, Items, Activity and People. It needs the bridge in the page. Dev servers are out under the compute rule, and a
pull request's preview is a production build: the app has no stage flag. No package renders a screen in a jsdom test
today. How does the test run?

## Answer

Bridge loaded only on ?agent.

## Rationale

I chose; the agent recommended the same. The web entry imports `@ui-sdk/react/agent` lazily, only when the page's
address has `?agent`, before the page is drawn (the bridge only hears components made after it), and puts it on the
page as `uiSdkAgent`. Its `allow` refuses every step on an element marked `data-agent-confirm`, so the bridge never
confirms an import or takes one back; other steps run, so the test can act on each screen. Without `?agent` the chunk
is never fetched. It proves the real screens on the preview with one small file, where jsdom tests would mean new
test infrastructure for six screens and a preview-only flag would mean a new build define and a workflow change.

## How to reverse it

A new answered decision in this folder that supersedes this one, and the removal of `AgentBridge.browser.ts` and its
call in `web.main.tsx`.

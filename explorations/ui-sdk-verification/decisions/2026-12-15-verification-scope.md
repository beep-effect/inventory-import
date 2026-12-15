---
type: Decision
title: Prioritize verification across the kit and app
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Verification across the kit and app"
  - "Agent-driven QA first"
  - "Agent access as a product feature too"
recommended: "Verification across the kit and app"
answer: "Verification across the kit and app"
---

# Prioritize verification across the kit and app

## Question

What should this exploration optimize for?

## Answer

I chose verification across the kit and app. Prioritize regressions agents can catch, including where
visual checks still need a browser.

## Rationale

The agent recommended the same. A control can have a name and accept an agent action while keyboard
focus goes to the wrong place or a phone layout hides it. Compare checks for the behavior our kit adds
with checks for what a person can do in the app. Identify where [browser measurements and screenshot
review](../../../docs/reviewing/screen-review.md) still supply evidence the SDK cannot.

Putting agent journeys first would give less attention to component regressions. Opening the product to
external agents through WebMCP would require separate decisions about access and permissions. The
[existing bridge decision](../../ui-sdk-migration/decisions/2026-12-09-the-agent-test-runs-on-a-bridge-loaded-only-on-agent.md)
still applies.

## How to reverse it

Supersede this decision in this packet if the priority changes or product-facing agent access enters scope.

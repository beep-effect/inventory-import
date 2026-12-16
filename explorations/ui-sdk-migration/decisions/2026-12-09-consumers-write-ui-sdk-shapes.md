---
type: Decision
title: "Consumers write ui-sdk's shapes, not Radix's"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep paths, props, slots"
  - "ui-sdk's shapes everywhere"
recommended: "Keep paths, props, slots"
answer: "ui-sdk's shapes everywhere"
---

# Consumers write ui-sdk's shapes, not Radix's

## Question

124 files outside the kit import `@inventory/ui/components/*`. Keeping every component's export path, props (`asChild`, `onOpenChange`, `side`/`align`) and `data-slot` names, each wrapper translating to ui-sdk inside, leaves 5 consumer files to edit; giving the wrappers ui-sdk's own shapes changes about 49 source files, 7 tests and the QA gates ([report 03](../research/03-repository-census.md), 5.4).

## Answer

ui-sdk's shapes everywhere.

## Rationale

I chose against the recommendation. The agent recommended an adapter layer that keeps today's props, so the consumer sweep would be five files and the lanes independent. I chose ui-sdk's shapes everywhere: a wrapper keeps our styling and takes ui-sdk's props as they are (`render` for `asChild`, `value`/`defaultValue`/`onValueChange(value, details)`, `open`/`onOpenChange(open, details)`, ui-sdk's part names and positioning props), so nothing Radix-shaped remains for a consumer to write. The consumer files, their tests, the QA agent's gates and the docs that name slots move with it, and a `data-slot` value follows the ui-sdk part. The consumer lanes code against ui-sdk's documented API, so they run beside the component lanes, not after them.

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.

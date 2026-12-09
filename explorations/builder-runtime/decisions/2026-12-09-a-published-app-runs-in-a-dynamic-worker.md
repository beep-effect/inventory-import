---
type: Decision
title: "A published app runs in a Dynamic Worker"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "A Dynamic Worker per app and version"
  - "A Workers for Platforms script"
  - "Leave open until a trial"
recommended: "A Dynamic Worker per app and version"
answer: "A Dynamic Worker per app and version"
---

# A published app runs in a Dynamic Worker

I chose; the agent recommended the same.

## Question

For an app builder: where does an app a customer published run? The three research lanes agree that code an agent
wrote runs in a Dynamic Worker with no network and one binding, the action API.

Checked on 2026-12-09 against Cloudflare's own pages: Dynamic Workers have been in open beta since 2026-03-24. The
first 1,000 unique Workers a month are included, then $0.002 for each Worker a day. At most 4 distinct Dynamic
Workers are in flight for one Worker request, and 10 for one Durable Object. Workers for Platforms is $25 a month
with 1,000 scripts, then $0.02 a script, and Cloudflare Workflows cannot be deployed into its namespaces.

## Answer

A published app is a Dynamic Worker, loaded by its app and version when a request arrives, with the same limits and
the same one binding as code an agent wrote. There is one mechanism for both.

## Rationale

A Workers for Platforms script for each published version is generally available and has its own metrics and
limits, and it is a second mechanism with a deploy step at publish. A trial of both first would cost one more
round. The cost accepted here is a beta and its caps on Workers in flight.

Nothing is built on this until the packet has a brief.

## How to reverse

A new decision that publishes an app as a script. An app's code is one repository, so it can be deployed either
way.

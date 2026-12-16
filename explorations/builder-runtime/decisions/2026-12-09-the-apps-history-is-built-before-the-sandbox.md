---
type: Decision
title: "The app's history is built before the sandbox"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "App history first"
  - "Sandbox first"
recommended: "App history first"
answer: "App history first"
---

# The app's history is built before the sandbox

I chose; the agent recommended the same.

## Question

The brief maps four goals in order, and none launches until an active goal has closed
([one in, one out](../../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)).
The workflow table is first and the screen kit's description is last. Which comes second: the
[app's history in Cloudflare Artifacts](2026-12-09-an-apps-history-is-kept-in-cloudflare-artifacts.md), or the
[Dynamic Worker a published app runs in](2026-12-09-a-published-app-runs-in-a-dynamic-worker.md)?

## Answer

The app's history is second and the sandbox third.

## Rationale

A published app is loaded by its version, and a version is a commit in the app's repository. With the history
built first, the sandbox loads something real from its first slice.

The sandbox has the most unknown limits (four in flight for a request, ten for a Durable Object, an open beta),
and its first slice could load an app from a string, which would test that risk sooner. That order was not chosen;
the limits stay a rabbit hole the brief names.

## How to reverse

A new decision that swaps the two. Neither goal has launched, so the order is only a line of the brief's Map.

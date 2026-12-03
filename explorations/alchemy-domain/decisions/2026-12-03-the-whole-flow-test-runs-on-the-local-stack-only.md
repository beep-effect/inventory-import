---
type: Decision
title: "The whole-flow test runs on the local stack only, for now"
date: 2026-12-03
state: answered
---

**Decision:** move 3's Q16 (research 09, section 3). tests-21 is the whole import flow run against a deployed stage.
A preview answers only named emails behind Cloudflare Access, so a test runner reaches one only with an Access service
token kept as a CI secret, or not at all.

**Answer:** local only. tests-21 runs against the local stack (`ALCHEMY_DEV=1`). No service token is created and no
secret is added to CI. A run against a deployed stage waits until I have set up Access and a stage. I chose; the agent
recommended the same.

**Why:** a service token is a new credential and a change to the Access policy, both mine to make, and the local stack
runs the same Workers and Durable Objects.

**Where:** `goals/alchemy-domain-uptake/INVENTORY.md` (tests-21), a root `test/integ.slow.test.ts` when it is built.

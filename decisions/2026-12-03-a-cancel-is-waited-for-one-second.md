---
type: Decision
title: "A cancel is waited for one second before the app says it could not confirm it"
date: 2026-12-03
state: answered
---

**Question (row 37, PR #728):** when the person presses Cancel, how long does the app wait for the cancel to be
confirmed before saying it could not confirm it: one second or five?

**Answer:** one second. I chose; the agent recommended the same (by dialog with the orchestrator, 2026-12-03).

**Why:** a cancel on a working connection is confirmed well within a second, and the person hears quickly when it was
not, so they can act. Five seconds would mean fewer such messages on a slow connection, but a longer wait in silence.

**Where:** row 37's answer 16 in `@inventory/access-web`, on `main` since #728.

---
type: Decision
title: "Prepare a static import shell and a bounded grant for one membership"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Cache only the required static files and verify a scoped offline grant on entry and use"
  - "Keep the last session response and replay it on offline navigation"
  - "Require the original tab to stay open for the whole shift"
recommended: "Cache only the required static files and verify a scoped offline grant on entry and use"
answer: "Cache only the required static files and verify a scoped offline grant on entry and use"
---

# Prepare a static import shell and a bounded grant for one membership

## Question

What lets an opted-in operator start the app after closing the browser with no connection?

## Answer

Under [Benjamin’s delegation](../CAPTURE.md), the agent chose the first option. Prepare a versioned static shell and a server-issued, locally verifiable grant for one browser profile, account, organization and stable member. Bind its read and edit permissions to the last successful check, server time and session end. Store no session credential in it. Open only that prepared scope. Disallow impersonation and demo sessions in this first rollout.

## Rationale

[The current session read](../../../packages/access/contract/src/Session/SessionState.read.ts) does not establish a portable expiry. Replaying a response can cross a switch or extend stale access. Keeping a tab alive defeats the [reopen requirement](../../../decisions/2026-12-21-offline-permission-window.md). Verify expiry on entry, wake and use. A clock regression or required check left unresolved locks the copy. Verify again online before any send.

Prepare and test [the whole offline route](../research/04-offline-and-reconnect.md), including lazy reader assets. Cache no personalized response. Unprepared devices keep the current route. A browser profile can expose stored data to someone controlling it. Explain that limit and the retention of costs and vendors before opt-in.

## Reverse

Stop granting new offline access and lock existing scopes. Keep a compatible authorized recovery path to send or discard private drafts before retiring the shell.

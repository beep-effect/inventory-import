---
type: Decision
title: "better-auth-ui is ported by hand to this repository's standards"
date: 2026-12-16
state: answered
chose: benjamin
asked: chat
options:
  - "Port by hand to our standards"
  - "Depend on @better-auth-ui/effect-ui"
  - "Copy its files as written"
recommended: "Port by hand to our standards"
answer: "come up with a plan to port the various pieces we would use for our app over to our own standards"
---

## Question

Is better-auth-ui a dependency, copied files, or a source the pieces are ported from?

## Answer

Benjamin's request of 2026-12-16 ([capture](../CAPTURE.md)) answers it: "come up with a plan to port the various
pieces we would use for our app over to our own standards". The agent recommended the same. Nothing of better-auth-ui
is installed; its designs, states and words are rebuilt as this repository's schemas, atoms and kit components.

## Rationale

- Rejected, depending on `@better-auth-ui/effect-ui`: it pins Effect 4.2.0 as a peer, and its views draw with
  `effect/ui`, not React ([report 06](../research/06-better-auth-ui-in-effect.md)).
- Rejected, copying files as written: its React files hold the state hooks this repository refuses, and its markup is
  shadcn's, not our ui-sdk kit's ([report 07](../research/07-the-kit-for-auth.md)).

## How to reverse

A new decision naming a package to install, with its version.

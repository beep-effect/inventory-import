---
type: Decision
title: "A page whose session became someone else's says so, and reloads on a press"
date: 2026-11-29
state: answered
governs:
  - packages/access/web/src/Session/Session.atoms.ts#stalePage
---

**Decision:** Whether a page opened as one member is told before it reloads, once the browser's session has become
someone else's or has ended. Today it reloads by itself about 60 ms after the refusal, without a word, and the press
that met the refusal is lost.

**Answer:** The page shows the sentence ("You are signed in as someone else in this browser. Reload to carry on as
them.", or the no-session words) with a Reload button, and stays as it is until the person presses it, as the
missing-chunk alert does. I chose; the agent recommended the same.

**Why:** the lost press is explained, and the sentence written for the case is seen. Rejected: keeping the silent
reload, with the cause in the log alone.

**Where:** found in the browser look of failures-said step 4 (pull request #251). Built as its own pull request
after that goal.

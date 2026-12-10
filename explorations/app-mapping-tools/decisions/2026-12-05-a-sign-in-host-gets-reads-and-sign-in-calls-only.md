---
type: Decision
title: "A sign-in host gets reads and sign-in calls only"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Reads and SignIn rules only"
  - "Any method until landing"
  - "Redirect plus SignIn posts"
recommended: "Reads and SignIn rules only"
answer: "Reads and SignIn rules only"
superseded_by:
  - "explorations/app-mapping-tools/decisions/2026-12-09-http-rules-read-form-bodies-and-listed-query-keys#a form post to a sign-in host is held"
---

# A sign-in host gets reads and sign-in calls only

I chose; the agent recommended the same.

The [sixth independent review](../../../goals/app-mapping-tools/history/2026-12-05-trial-7-review-6.md) found that a
host the target lists under `signInHosts` was sent any method while the person signed in. A script on the login page
could post to it, and a rule labelled Write on that host was released before recording. A read still inside
`context.request.fetch` when the landing check passed could also finish afterwards.

- While the person signs in, a sign-in host is sent reads (GET, HEAD and OPTIONS with no body) and the calls the
  target lists for it under rules whose effect is `SignIn`, judged field by field like any listed call. Every other
  method is held, before and after the landing check.
- A target may name a sign-in host in a rule only when that rule's effect is `SignIn`. A Write rule on such a host
  fails to decode, so it can never be released before recording.
- The sign-in browser's transports are cancelled when the landing check passes: a request in flight then never
  completes, and none starts after it.
- The own-app targets that sign in through the app list their sign-in post as a `SignIn` rule. A target that denies
  the sign-in path sends no sign-in post at all.
- Attack cases: an unlisted post, a listed write and a form post to a sign-in host are held; the listed sign-in post
  passes; a read in flight at the landing check never completes.

This narrows [the sign-in browser sends reads and sign-in only](2026-12-05-the-sign-in-browser-sends-reads-and-sign-in-only.md)
for sign-in hosts and supersedes none of it.

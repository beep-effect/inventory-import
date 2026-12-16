---
type: Decision
title: "The sign-in browser sends reads and sign-in only"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Reads and sign-in only"
  - "All listed calls"
  - "Sign-in post only"
recommended: "Reads and sign-in only"
answer: "Reads and sign-in only"
---

# The sign-in browser sends reads and sign-in only

I chose; the agent recommended the same.

The [fifth independent review](../../../goals/app-mapping-tools/history/2026-12-05-trial-7-review-5.md) found that
the sign-in browser of `map capture` still released listed calls after its landing check. Every own-app import route
is a `Call`, and `mayWrite` held back only the other actions. A script on the login page could stage an upload and,
with a press in hand, confirm it.

- The sign-in browser sends reads, the target's sign-in post while the person signs in, and the member reads, which
  are listed read calls.
- It holds every listed write until recording: upload, chunk, finish, commit, take-back, and any rule whose action
  is a write.
- It goes offline as soon as the landing check passes. From then on its handler releases nothing, and what it is
  refused is logged without counting toward the session's stop.
- A failed delivery in that browser never lets a write through: no write is ever handed to the transport there.
- Whether a call is a read comes from the target's rules, never from a route's name. A `Call` names its effect,
  `Read`, `SignIn` or `Write`, in the Target schema, and the field is required, so a target says what each call does.
- Attack cases: a script on the login page stages an upload and confirms it; both are held and the server sees
  neither. A member read passes.

No earlier decision lets the sign-in browser send listed writes, so this one supersedes none.

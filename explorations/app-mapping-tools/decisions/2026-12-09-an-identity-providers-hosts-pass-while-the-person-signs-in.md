---
type: Decision
title: "An identity provider's hosts pass while the person signs in"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Email sign-in, guarded"
  - "Let Google's hosts through"
  - "Walk in your own Chrome"
recommended: "Email sign-in, guarded"
answer: "Don't know what sign in rules I agreed to but google should be fine & is what I intended"
---

# An identity provider's hosts pass while the person signs in

I chose against the recommendation.

## Question

The person signs in to the target with their Google account. Google's sign-in runs on Google's own hosts and posts
there with headers and bodies of its own, so the guard refuses it: those hosts are not the target's, and a sign-in
host takes only reads and the target's `SignIn` calls. Should the person sign in another way in the guarded browser
(by email), should the guard let Google's hosts through while they sign in, or should the walk use the person's own
browser outside the guard?

## Answer

Google sign-in should work in the guarded browser.

- A target may name `capture.session.identityHosts`: the hosts of an outside identity provider. Such a host is never
  one of the target's hosts, a record host or a sign-in host; the Target schema refuses a target that lists it as one.
- While the person signs in, a request to an identity host passes with any method, header and body, as written, and
  is never recorded. A socket to it is refused. A redirect there is followed.
- From the landing check on, an identity host is refused like any host the target does not list.
- Nothing else changes. The target's own hosts keep their rules, and every listed write stays held until recording.
  The target's sign-in hosts keep their reads and `SignIn` calls.

Neither [the sign-in browser sends reads and sign-in only](2026-12-05-the-sign-in-browser-sends-reads-and-sign-in-only.md)
nor [a sign-in host gets reads and sign-in calls only](2026-12-05-a-sign-in-host-gets-reads-and-sign-in-calls-only.md)
covers a host outside the target, so this supersedes neither.

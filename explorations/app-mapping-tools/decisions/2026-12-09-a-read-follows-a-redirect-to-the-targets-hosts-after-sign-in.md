---
type: Decision
title: "A read follows a redirect to the target's hosts after sign-in"
date: 2026-12-09
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Reads follow guarded redirects"
  - "Only this script's redirect"
  - "Hold the walk"
recommended: "Reads follow guarded redirects"
answer: "Reads follow guarded redirects"
---

# A read follows a redirect to the target's hosts after sign-in

I chose; the agent recommended the same.

Redirects were followed only while the person signs in. On a real target the recording browser's first page load
stopped there: an auth provider's script loader answers a plain read with a redirect to a versioned path on its own
host.

- After sign-in, a `GET` or `HEAD` may follow a redirect to one of the target's hosts or its sign-in host, over
  https. The browser's next request is judged by the guard like any other.
- A write is never redirected after sign-in, and a redirect to any other host is refused.

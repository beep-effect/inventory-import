---
type: Decision
title: "Name hosts to drop quietly"
date: 2026-12-09
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Name hosts to drop quietly"
  - "No outside write counts"
  - "Keep the count"
recommended: "Name hosts to drop quietly"
answer: "Name hosts to drop quietly"
---

# Name hosts to drop quietly

I chose; the agent recommended the same.

A target's own error tracker posts to its outside host within seconds of the sign-in page loading. The guard refused
each post, so nothing left the browser. But under
[off-target reads don't count](2026-12-05-off-target-reads-do-not-count.md) three refused posts to another host stop
the session, and the walk ended before the person could sign in.

- A target file may list `capture.quietHosts`: outside hosts (an error tracker, analytics) whose requests are refused
  and written to the receipt but never counted toward the stop, whatever the method or the reason.
- A quiet host is never one of the target's own hosts, record hosts, sign-in hosts or identity hosts: the target file
  is refused if it names one.
- Any other outside host keeps the 2026-12-05 rule: three refused posts to it stop the session.

---
type: Decision
title: "Off-target reads don't count"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Off-target reads don't count"
  - "Count per page load"
  - "Keep the count"
recommended: "Off-target reads don't count"
answer: "Off-target reads don't count"
---

# Off-target reads don't count

I chose; the agent recommended the same.

Under [the stop counts a refusal by its address too](2026-12-05-the-stop-counts-a-refusal-by-its-address-too.md),
headed `map capture` on the own app stopped after a few page loads. The stop counted reads the guard refused only
because their host is not the target's. These were the dev server's fallback socket on `127.0.0.1`, a web font, and a
dev tool's script. Each page load refused them again.

- A request is exempt only when it is a `GET` or a `HEAD` refused for its host alone ("Origin is outside the target"),
  or a socket's upgrade to a host the target does not list. Exempt requests are still refused and written to the
  receipt. They do not count toward the stop.
- A write to any host still counts. So does any refusal on the target's own hosts, a read included.
- Attack cases cover both sides: `GET` and `HEAD` to another host three times, and three sockets to another host,
  leave the session running. Three posts to another host, and three refused reads on the target's own host, stop it.

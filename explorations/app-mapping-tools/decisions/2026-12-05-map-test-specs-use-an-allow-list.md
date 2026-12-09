---
type: Decision
title: "map test specs use an allow-list"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Allow-list plus lock"
  - "Longer deny-list plus lock"
  - "Network namespace"
  - "Leave the gaps named"
recommended: "Allow-list plus lock"
answer: "Allow-list plus lock"
supersedes:
  - "explorations/app-mapping-tools/decisions/2026-12-05-map-test-checks-specs-and-guards-request"
---

# map test specs use an allow-list

I chose; the agent recommended the same.

The independent review of trial 7 stored four records on the fixture past the deny-list and the instance locks: through
`_innerFetch` on the request's prototype, through `["fe" + "tch"]` on the same prototype, through the page's `route`
reached on its prototype with `route.fetch`, and through `unrouteAll` on the context's prototype followed by a page
post. The check also missed `request.post` and a name built with `String.fromCharCode`
([review](../../../goals/app-mapping-tools/history/2026-12-05-trial-7-independent-review.md)). A deny-list names what
an author reaches for; the review showed it misses what an author builds.

- The spec check becomes an allow-list. A spec imports `test` and `expect` from `@beep/app-map/playwright` and nothing
  else, takes only the `page` fixture, and uses its own `const` and `let` bindings, arrow functions, literals, and a
  fixed list of Playwright page, locator and expect members that send nothing from Node and remove no route. Every
  computed member, `new`, tagged template, `_`-prefixed name and name off the list is refused before the spec loads,
  with its file, line and construct.
- `evaluate` stays on the list: its code runs in the page, and every request the page sends passes the context's
  route, which the lock keeps in place.
- The worker locks, on their prototypes, every Playwright method that sends from Node or takes the guard off: the
  request context's sending methods and `_innerFetch`, `Route.fetch` and `continue`, the page's and the context's
  route methods, the CDP sessions, and connecting to another browser. A call reached through `Object.getPrototypeOf`
  meets the same refusal.
- `Attack.slow.test.ts` gains the review's four, `request.post` and `String.fromCharCode`: each refused by the check
  before load, and each refused at run time by the lock with the check skipped, with nothing on the server's ledger.
- What the allow-list cannot see is named in the goal's SPEC.

I did not choose a longer deny-list (it would miss the next built name), a network namespace (the strongest, and a
larger build), or leaving the gaps named.

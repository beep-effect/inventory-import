---
type: Decision
title: "map test checks specs and guards request"
date: 2026-12-05
state: superseded
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Check specs, guard request"
  - "Network namespace"
  - "Specs are trusted code"
recommended: "Check specs, guard request"
answer: "Check specs, guard request"
superseded_by:
  - "explorations/app-mapping-tools/decisions/2026-12-05-map-test-specs-use-an-allow-list"
---

# map test checks specs and guards request

I chose; the agent recommended the same.

Trial 7 found that a spec run by `map test` is Node code: its own `fetch` reached the fixture server, answered 201,
without passing the browser's guard ([trial record](../../../goals/app-mapping-tools/history/2026-12-05-trial-7.md)).

- `map test`, and `map test --mcp`, refuse before any replay a spec that imports anything but
  `@beep/app-map/playwright`, or uses `fetch`, a `node:` import, `process`, `require`, `eval` or `Function`, or a
  dynamic `import`.
- The fixture sends Playwright's `request` fixture, `page.request` and `context.request` through the same guard, or
  refuses them.
- `Attack.slow.test.ts` gains a case for a spec's own `fetch`, for `request`, and for each refused construct.
- What is left is named in the goal's SPEC and in the trial record: a static check is evaded by an author who means
  to evade it.

I did not choose a network namespace (the strongest, and a larger build), nor treating specs as trusted code read by a
person before each replay.

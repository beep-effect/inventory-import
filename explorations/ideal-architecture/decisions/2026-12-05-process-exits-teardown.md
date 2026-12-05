---
type: Decision
title: "How Effect maps a command outcome to an exit code"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/effect-process-exits
options:
  - "Default teardown first"
  - "Default teardown only"
  - "Leave teardown choice open"
recommended: "Default teardown first"
answer: "Default teardown first"
---

How should first-party programs map expected failures to nonzero status?

I chose default teardown first. Represent an expected failure through the Effect error channel. When that failure needs a specific process status, give it `[Runtime.errorExitCode]` and let `runMain` apply default teardown. A custom teardown is appropriate when the status depends on the whole `Exit`.

The failure that explains an exit code is a single place to maintain that contract. Some outcomes require information from the whole exit. Whether a custom mapping needs that information is the judgment the trait should examine.

To change this rule, record a superseding decision.

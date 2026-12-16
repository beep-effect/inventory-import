---
type: Decision
title: "Which source the process exit law reads"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/effect-process-exits
options:
  - "All first-party executable source"
  - "Effect entry points only"
  - "Include simulated child programs"
recommended: "All first-party executable source"
answer: "All first-party executable source"
governs:
  - packages/tooling/tool/cli/src/commands/Laws/ProcessExits.check.ts
  - packages/tooling/tool/cli/src/commands/Laws/internal/processExitsCode.ts
  - packages/tooling/tool/cli/test/ProcessExits.test.ts
---

Which executable source should the process exit law cover?

I chose all first-party executable source. Check owned JS and TypeScript, including helpers, tests, fixtures and tooling wherever they live. A file is in scope even when it has no `runMain` import. Treat simulated child-program strings as data and exclude upstream skill bundles according to their provenance.

A helper can change the status of every command that calls it. Restricting the law to entry points would miss that case. A subprocess stand-in exercises its caller’s response to another program, and copied skill scripts have an upstream owner.

To change this rule, record a superseding decision.

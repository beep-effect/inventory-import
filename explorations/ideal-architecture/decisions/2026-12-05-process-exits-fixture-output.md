---
type: Decision
title: "What invalid crash fixture arguments print"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/effect-process-exits
options:
  - "Preserve silence"
  - "Print usage"
recommended: "Preserve silence"
answer: "Preserve silence"
governs:
  - packages/tooling/tool/cli/test/support/docLoopCrash.ts
  - packages/tooling/tool/cli/test/DocLoopCrash.test.ts
---

What should the crash fixture write for invalid arguments?

I chose to preserve silence. For invalid arguments, the fixture exits with status 2 and writes zero bytes to stdout and stderr. Exercise an unrelated failure to verify that its diagnostic remains visible.

The fixture is invoked by an automated recovery test. Preserving the observed behavior avoids changing that subprocess contract. Adding usage text would change stderr, while disabling all failure reporting would also hide unexpected failures.

To change this rule, record a superseding decision.

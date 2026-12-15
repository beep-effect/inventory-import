---
type: Decision
title: "libpff's three real-tool tests skip in hosted CI"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#6
chose: benjamin
asked: dialog
options:
  - "Accept the three skips"
  - "Install bubblewrap in CI"
  - "Install pffexport and add a PST"
recommended: "Accept the three skips"
answer: "Accept the three skips"
---

# libpff's three real-tool tests skip in hosted CI

I chose; the agent recommended the same.

## Question

Wave C, libpff: three tests need a tool the hosted runners lack. The isolation case of `Libpff.pffexport.test.ts`
needs bubblewrap at `/usr/bin/bwrap`. The two live cases of `integration/Libpff.pffexport.live.test.ts` need a real
`pffexport` and a PST named by `BEEP_TEST_LIBPFF_PST`. Each skips without what it needs, as upstream wrote them. The
other libpff tests run against a bash stand-in for `pffexport`. Should CI install the tools, or accept the skips?

## Answer

Accept the three skips. CI installs nothing for libpff. The bash stand-in covers the driver's code paths, and only
the runs against the real tool skip. The live test's property round trip runs in every case.

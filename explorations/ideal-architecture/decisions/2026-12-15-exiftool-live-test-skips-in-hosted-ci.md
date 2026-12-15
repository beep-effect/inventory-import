---
type: Decision
title: "exiftool's live test skips in hosted CI"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#6
chose: benjamin
asked: dialog
options:
  - "Accept the skip"
  - "Install exiftool in CI"
recommended: "Accept the skip"
answer: "Accept the skip"
---

# exiftool's live test skips in hosted CI

I chose; the agent recommended the same.

## Question

Wave C, exiftool: `test/integration/Exiftool.live.test.ts` needs a real `exiftool`, which the hosted runners lack, so
it skips with "The exiftool executable was not found.", as upstream wrote it. The package's other four tests use no
binary. Should CI install exiftool, or accept the skip?

## Answer

Accept the skip. CI installs nothing for exiftool. The other four tests cover the driver's parsing and error mapping,
and only the round trip against the real tool skips.

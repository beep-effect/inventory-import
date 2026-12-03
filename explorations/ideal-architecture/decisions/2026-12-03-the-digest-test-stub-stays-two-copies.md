---
type: Decision
title: "The digest test stub stays two copies"
date: 2026-12-03
state: answered
---

**Decision:** The Alchemy re-pin to 3b8fa1b fingerprints each command sent with an id using WebCrypto's digest, which
finishes on a worker thread, off the test clock. Two tests need it answered at once: the client's in-process host
(`packages/client/test/Counting.fixture.ts`) and the catalog's `PolicyRetries.story.test.ts`. No test package is
shared by both. Should the ten-line stub (`digestAtOnce`) become one shared helper?

**Answer:** "Keep two copies (Recommended)". I chose; the agent recommended the same. Each copy says why it is there
and what it does not tell apart. A third copy, or the library becoming testable another way, is the time to share it.

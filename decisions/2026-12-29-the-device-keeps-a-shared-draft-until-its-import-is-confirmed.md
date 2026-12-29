---
type: Decision
title: "The device keeps a shared draft until its import is confirmed"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/offline-import-sharing#7
options:
  - "After its import is confirmed"
  - "Once everything is shared"
  - "When the person removes it"
recommended: "After its import is confirmed"
answer: "After its import is confirmed"
---

# The device keeps a shared draft until its import is confirmed

**Question.** Once a draft made offline has been shared with colleagues, when should the device let go of its own copy?

**Answer.** After its import is confirmed. I chose; the agent recommended the same.

- The copy goes once the import is confirmed and its Result was read on this device.
- Until then the draft still opens offline.
- Any choice the Result does not include is listed first.
- A second offline file waits until then.

**Rejected.** "Once everything is shared". The copy would have gone as soon as the server had accepted every choice. The
next offline file could have started at once, but the shared draft would then have opened only online.

"When the person removes it". Nothing would have gone by itself. The person would have had one more thing to do before
each new offline file.

**Reverse:** a new decision.

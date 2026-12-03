---
type: Decision
title: "Step 7, C06 keeps sixteen of its lines"
date: 2026-12-01
state: answered
---

**Decision:** C06, the CLI's manifests read as unknown, had 28 open lines. The lane moved 12 of them. Should the
other 16 stay as they are?

**Answer:** Yes, all 16. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The orchestrator
chose to keep all 16, with the reasons the lane gave. The agent recommended the same.

**Why:**
- Nine keep a shape that is printed or stored, which a lane may not change:
  - the Alchemy commands port a Python script that reads third-party manifests of any shape and prints what the
    script printed (9, 11, 15, 16, 20);
  - the app's version is read by the pattern that rewrites it (394);
  - the vendored package files and `vendor.json` are written as they are (422, 424);
  - the `beep` block create-package writes (79).
- Two are a law's resolution and comparison of values of any shape: an exports target (307) and the Effect plugin's
  settings (380).
- Three would only wrap a function in a codec (33, 174, 199).
- 165 and 166, the boundaries law's `Kind`, are a hidden sum: an app has no context or layer. They are kept for the
  reason 217 was in part 8: rewriting a law's rule table, which compares `family` and `layer` words in 44 places, is
  not part of a lane.

A part of their own after 309, for 165 and 166 together with 217, is open for Benjamin to order.

Each line's own reason is in the census, `census/tooling-tool-cli.md`.

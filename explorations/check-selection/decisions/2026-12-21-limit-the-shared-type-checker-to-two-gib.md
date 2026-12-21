---
type: Decision
title: "Limit the shared type checker on DankStation to 2 GiB"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "2 GiB"
  - "4 GiB"
  - "Keep it temporary"
recommended: "2 GiB"
answer: "2 GiB"
decides: goals/back-pressure#3
---

# Limit the shared type checker on DankStation to 2 GiB

Benjamin chose 2 GiB as the permanent memory limit for the shared type checker on DankStation.
At the limit the server stops. Edit checks continue without type feedback.

The [larger CLI trial](../../../goals/back-pressure/history/2026-12-20-step-3-measurement.md)
peaked at 1,501,315,072 bytes. The [two live sessions](../../../goals/back-pressure/history/2026-12-21-step-3-live-sessions.md)
peaked at 413,945,856 bytes. The chosen limit leaves about 616 MiB above the larger peak.

This ceiling applies to the shared server. The separate [edit call limits](2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md)
and the week of observations still apply.

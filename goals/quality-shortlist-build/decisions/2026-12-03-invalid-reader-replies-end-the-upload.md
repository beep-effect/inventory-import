---
type: Decision
title: "Invalid reader replies end the upload"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Manual retry"
  - "Retry once"
recommended: "Manual retry"
answer: "Manual retry"
---

**Decision:** An invalid worker reply stops the upload and runs its cleanup. Say “The file reader returned an invalid response. Choose the file again.” The person chooses when to retry. When a reader request has no usable filename, say “We couldn’t open the selected file. Choose it again.”

**Who chose:** Benjamin, by dialog for shortlist row 38.

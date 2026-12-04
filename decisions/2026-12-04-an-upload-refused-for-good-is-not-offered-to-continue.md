---
type: Decision
title: "An upload the server refused for good is not offered to continue"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Hide after a refusal"
  - "Keep it as it is"
  - "Keep it, drop Continue"
recommended: "Hide after a refusal"
answer: "Hide after a refusal"
---

# An upload the server refused for good is not offered to continue

**Question.** When the server refuses an upload for good (a bad request, a missing upload, a role), the Upload step
says "The file was not saved" once and nothing sends it again. Above the sentence, the saved-progress card still read
"Stopped before it was saved. Continue reads it again from this browser." with Start again and Continue, and Continue
could only be refused again. Should that card show after a permanent refusal?

**Decision.** I chose to hide it after a refusal; the agent recommended the same. After a refusal for good the file is
no longer kept in this browser, so the card is not offered. After a failure another try may pass (the network, a
server error, the retries run out) the card stays with Continue, as before. Signed out also keeps it, for after
signing in.

**Who chose:** Benjamin, by dialog for shortlist row 38.

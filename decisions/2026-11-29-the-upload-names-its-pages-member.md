---
type: Decision
title: "The upload says which member its page was opened for, like every other request"
date: 2026-11-29
state: answered
---

**Decision:** Whether the file upload sends the page's member (`x-page-member`). It is the one request that does not:
with the session changed in another tab, an upload from one member's page is judged as whoever the cookie names now
(seen as a 403 "You are a viewer" under a sidebar reading "Dana Whitfield, Admin").

**Answer:** Yes. The upload sends it, so the server refuses it as another member's instead of saving a file under a
name the screen does not show. I chose; the agent recommended the same.

**Why:** a file must never be saved as someone the screen does not name. Rejected: leaving the upload exempt with a
recorded reason.

**Where:** found in the browser look of failures-said step 4 (pull request #251). A fix with a test, as its own pull
request after that goal.

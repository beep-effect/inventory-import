---
type: History
title: "A permanent upload refusal ends after the first request"
description: "The begin, chunk and finish requests in shortlist row 38 retry network and server failures using the client's shared classifier."
---

# Upload refusals

Begin, chunk and finish use the client's positive transient-failure check. A bad request reaches the existing refusal screen as soon as the server answers. Network and retryable server errors keep their three retries, exponential backoff and upload key.

The four upload retry tests passed on the test clock. The new bad-request case stopped on the first Begin and sent neither a chunk nor a finish. Advancing the clock through the backoff period left the request count at one.

In Chromium, the real sample's Begin request received a test HTTP 400. The screen said **The file was not saved** and **Something in it was not accepted. Reload the page and try again.** Only one request was sent.

With a stand-in worker, the screen showed **Reading 3 of about 12 rows**, continued through invalid progress and showed **Reading 4 of 10 rows** on the next valid update. An invalid reply ended the worker and showed **The file reader returned an invalid response. Choose the file again.** A request with no filename returned the selected-file sentence in the worker test. On Match, supplying an unlisted choice kept SKU at column index 2, showed **Choose a column displayed in the list.** and sent zero matching requests. Stored-notice tests cover the older encoding, fractional milliseconds and one out-of-range date among valid entries.

---
type: History
title: A session cookie could be lost just after an online launch
description: Why one socket handshake reached the trial's server without its cookie, what was measured on hosted CI, and what stays unproven.
---

# A session cookie could be lost just after an online launch

On December 25 the merge queue dropped a pull request because one trial in `CaptureSocket.slow.test.ts` saw a
socket handshake with no Cookie header (run 51760012715, job 160013212648). The same trial had passed in run
51758565712.

## Cause

`openOwnedBrowser` closed Chrome's blank startup page when it launched online. That was the profile's only window.
On Linux, Chrome deletes a profile's session cookies when its last window closes, and does so after it has reported
the close. The trial launched online, went offline and added its session cookie, so the deletion could arrive after
the cookie. The socket owner then read an empty cookie jar and sent no Cookie header.

The close dates from when the guard needed a browser with no page. The guard now refuses any browser launched
online, so the page stays open.

## Measured on hosted CI

All runs used Playwright 1.66.1 and Chrome 159.0.8154.58, from a throwaway branch since deleted.

| What ran | Session cookie lost |
| --- | --- |
| Add a session cookie, then close the last page | 61 of 61 |
| Close the last page, then add the cookie | 1 of 61 |
| Keep a page open | 0 of 61 |
| Launch offline with the socket owner, as a capture does | 0 of 61 |
| The trial's launch sequence, old source | 1 of 2,484 |
| The trial's launch sequence, page kept open | 0 of 2,484 |

In the first row the loss mostly showed 9 to 50 ms after `page.close()` returned. A cookie with an expiry date always
survived.

With the last window closed on purpose after the cookie was added, the trial fails as it did in the queue: all six
handshakes, three from Node and three from Bun, arrive with no Cookie header (run 51765754008). The new case "hands
out an owned browser with its blank page open" fails on the old source in the same run and passes on the new one.

## What stays unproven

- The trial never failed by itself in at least 1,185 repeats on the old source. The queue's failure is explained by
  the mechanism and by the one natural loss above.
- The queue's log did not say which handshake differed. The trial now names each one and its runtime.
- One loss against none in 2,484 launches is too few to show the fix by numbers. The fix rests on no longer closing
  the window.

## Captures

`map capture`, its session check and `map record` all launch offline, where the guard opens its own page before it
closes the first. None lost a cookie at launch. If something later closed every page of a capture, Chrome would drop
its session cookies for HTTP as well as sockets. That was not tried.

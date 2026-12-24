---
type: History
title: The recording driver now connects through a filtered relay
description: The December 5 decision first reached code on December 24. The second-client browser trials still need CI evidence.
---

# The recording driver now connects through a filtered relay

Benjamin [chose a filtered CDP endpoint](../../../explorations/app-mapping-tools/decisions/2026-12-05-the-driver-endpoint-is-filtered-to-the-cdp-methods-drivers-use.md)
on December 5 for step 10. This corrects the implementation record. As of `9cea071a28`, capture still published
Chrome's debugging port. The second-client trial expected the server to receive a source map fetched through
`Network.loadNetworkResource` even when the page route would have refused it.

The first implementation went on the local relay branch on December 24. Playwright owns Chrome over its pipe.
After the landing check succeeds, an opted-in recording publishes only the loopback relay. Another local process
can discover that port and try to connect. The relay accepts one driver at a time. The driver can run JavaScript
on the page and see its data, so use a trusted driver.

The method list follows Playwright 1.66.1's connection, frame initialization and page walk. The relay limits
new pages to a blank start, forces downloads off and rewrites root and child auto-attachment to pages and frames.
That keeps shared workers out of Playwright's resume-before-detach path and service workers out of its automatic
resume path on the second connection. The owner still guards workers. An unsupported method stops recording.
The session bridge relies on Playwright's internal session API, which needs another review when Playwright changes.

The revised trial requires a working page inspector in the owned context before it asks for a source map.
The refusal must stop recording and the server must see no map. The real guard closes a page in a fresh
driver context before it runs. Other trials cover shared worker startup and a frame and popup closing during evaluation. The branch includes
the worker follow-up from `60c30562dd` that missed #2332. These cases await CI. No local browser run or
new reproduction of the old leak was performed for this correction.

Step 10 remains open. A driver script in an isolated world can still open a native socket. Page code in
the main world can also reach a native socket through Playwright's mock. Both paths existed on main, where
the driver received Chrome's debugging address. A second source review found that the attempted per-world
lock missed new realms, could act on a reused context ID and could block unrelated pages during navigation.
The relay drops that lock. The separate owner-sockets change must address both paths before this step can close.

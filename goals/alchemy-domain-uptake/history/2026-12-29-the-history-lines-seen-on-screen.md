---
type: History
title: The Result step's history lines, seen on screen
description: On December 29 I looked at the history list on the local app for web-35. It appeared with the second line, came back after a reload, and filled in after the tab had been cut off.
---

# The Result step's history lines, seen on screen

On December 29 I ran `bun run dev` at [6dfbe98f16](https://github.com/beep-effect/inventory-import/commit/6dfbe98f16)
plus the new test, and used the app in the T3 preview browser, signed in as Dana Whitfield, a seeded member. Both
imports were the sample file, loaded from the first screen. No stored row was edited by hand.

## Two lines, then a reload

1. I pressed "Use items_messy.csv", "Import 155, skip 45" and "Import 155 items". The Result step read "Imported
   items_messy.csv", with Not imported 45, Imported 155, Already there 0 and All 200. It showed no history list,
   because one line says nothing the title does not.
2. I pressed "Take back this import" and "Take back 155 items". About five seconds later, without a reload, the list
   read "Imported 155 items, Dana Whitfield, Dec 29, 2:56 AM" and "Then: Took back 155 items, Dana Whitfield,
   Dec 29, 2:57 AM".
3. I reloaded the page. It showed one list with the same two lines, under "Took back items_messy.csv" with Taken back
   155, Not imported 45, Imported 0 and All 200.

## A line made while the tab was cut off

I imported the sample again and opened its Result step in two tabs. Tab A showed no list. The preview browser has no
network switch, so I cut tab A off from inside its page: its open sockets were closed, new ones went to a dead port,
`fetch` failed, and the page was told it was offline.

In tab B I took the import back, and B showed the two lines. Tab A still read "Imported items_messy.csv" with no
list. When I restored its connection, tab A went from no list to the same two lines, each once, 2.6 seconds later.
It did not reload, and its title became "Took back items_messy.csv".

## What the test holds

[HistoryLines.test.ts](../../../packages/catalog/web/test/Result/HistoryLines.test.ts) covers the lines and their
order, the words that appear only when a count is above zero, the rule that one line is not listed, and the list drawn
when an entry arrives on the open stream. I broke each of those in the source and saw the test fail.

## Not seen

- A real loss of the network. The cut was made inside the page.
- A different member in the second tab. Both tabs were Dana's.
- An import confirmed before the history stream existed. catalog-43 covers the rebuild with tests.
- Anything deployed.

---
type: History
title: An import followed through a reload
description: What a local browser read for web-27 when the messy sample was confirmed and its page was loaded again while the items were being written. Every run ended with 155 items stored once.
---

# An import followed through a reload

[web-27](../INVENTORY.md) asked for one thing nobody had recorded: confirm the messy sample, load the page again while
its items are being written, read "Writing your items", then the Result with 155 created. It was seen, and the item is
done. The [December 25 record](2026-12-25-four-items-on-screen.md) had found a page stuck after such a reload. No run
here got stuck.

## How it was looked at

On December 29, from 07:56 UTC, on the code of `b2e6bc8f74`, which holds #2490, #2491, #2493 and #2494. One local
stack (`bun run dev`) ran on a fresh database, with one headless Chrome. The local data lay on the workstation's normal
disk, which made the write slow enough to see. No file of the app was changed and no stored row was edited by hand. The
person was the test admin. Nothing was deployed.

Run a used `items_messy.csv` itself. The others used copies of it with fresh SKUs, because a second import of the same
file adds nothing. Each file has 200 rows: Ready 155, Needs a decision 24, Cannot import 21.

## What was read

Seconds count from the press on "Import 155 items". A page loaded again first shows placeholders for one to two
seconds.

| Run | What was done | What the page read, and when | End |
| --- | --- | --- | --- |
| a | no reload | "Importing 155" from 0.4 s, "Writing your items" at 42.3 s for a moment | Result at 42.8 s |
| b | reload at 1.1 s | "checking" at 2.4 s, "arrived" at 2.5 s, "Writing your items" from 22.2 to 29.7 s | Result at 30.0 s |
| c | reload at 12.4 s, the button at "Importing 155" | "checking" at 13.7 s, "arrived" at 13.8 s, "Writing your items" at 29.0 s for 0.2 s | Result at 29.5 s |
| d | reload at 0.9 s, then again at 25.3 s, the page at "Writing your items" | "Writing your items" from 24.8 s, and after the second reload again from 27.1 to 32.5 s | Result at 32.9 s |
| e | the import opened in a second tab at 8.3 s | second tab: placeholders until "Writing your items" from 30.5 to 37.4 s. First tab: "Importing 155", then "Writing your items" at 35.5 s | Result at 36.2 s in the first tab, 37.7 s in the second |

The words in full, with each run's own file name:

- "checking": "You pressed Import just before this page was loaded again. The app is checking whether the press arrived."
- "arrived": "Your press on Import arrived. This page shows what came of it as soon as it is known."
- "Writing your items", and under it "The items from messy-b1.csv are being written. The counts show here once every one
  is stored. Nothing is lost if you leave this page."
- The Result: "Imported messy-b1.csv", "Not imported 45", "Imported 155", "Already there 0", "All 200" and "Imported 155 +
  Not imported 45 = 200 rows in messy-b1.csv".

After each run Items had grown by exactly 155 (155, 310, 465, 620 and on to 930), and Activity, Imports, listed the
file once with Imported, 155 items, 45 not imported, 200 rows.

A first try at run d reloaded at 20.4 s. The Result came at 38.9 s without the words, because by then the items were
nearly written. That import ended right too and is in the counts above.

## A press sent off and cut at once

- **Reload in the instant the request left** (0.3 s), nothing else running: "arrived" at 1.6 s, "Writing your items" at
  23.8 s, Result at 35.0 s with the same counts.
- **Reload at 1.1 s while a file of 600 rows was being written**: this press was cut before the import accepted it, the
  case [#2491](https://github.com/beep-effect/inventory-import/pull/2491) says it does not prevent. The page read
  "checking" at 2.5 s, and at 39.3 s "Your press on Import has not gone through so far, and this import is still open.
  Once its rows are shown, you can press Import again: two presses never import the file twice." The rows and "Import
  155, skip 45" were back at 65.1 s. Activity did not list the file then. Import was pressed again at 88.1 s and the
  Result came at 131.1 s: Imported 155, Not imported 45. At the end Items had 1,840 items, which is the 600 and eight
  times 155, and Activity listed each of the nine imports once.

## Small things, not defects of this item

- A second tab shows placeholders without a word until "Writing your items", 20 s in run e. Only the tab that pressed
  keeps the press. #2491 names this.
- After a reload the page can read "arrived" over placeholders for up to about 22 s before "Writing your items".
- Under "Writing your items" the line with who confirmed and when comes some seconds late. In run e it went away again
  after 0.2 s.

## Not seen

- A deployed stage. These times are those of a slow local disk.
- `items_messy.csv` itself through a reload: the reloads used its copies with fresh SKUs.
- A lost connection, another person's screen, a phone, and any browser but Chrome.
- What is stored, read directly. The counts are those the screens show.

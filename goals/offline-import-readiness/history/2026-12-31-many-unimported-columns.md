---
type: History
title: Many columns that are not imported, counted and listed on request
description: What the import says about the columns it does not import, how much room its table keeps with up to 185 of them, and what was left as it was.
---

# Many columns that are not imported, counted and listed on request

Written on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings). It carries out the decision [to count them and list them on request](../../../decisions/2026-12-31-many-unimported-columns-are-counted.md).

## What changed

- Up to three columns are named, each with how many rows have a value. From four on, one button says how many there are and opens a list of all of them.
- Match, Review, Result and the offline Review share that line. The offline Review said nothing about these columns before.
- A name in a sentence is cut to 40 characters. The list shows it whole.
- The rows of the offline Review keep at least 288 px with their page buttons. On a phone the text above them can fill the window, and the screen then scrolls.

## Seen on screen

The files were made up: the messy sample with extra columns, 20 cells the app fixes, 24 rows that need a decision, 22 that cannot be imported and one warning from the reader.

| Screen, 1280 × 720 | Extra columns | Import button, from the top | Table height |
| --- | --- | --- | --- |
| Review | 1, 4, 50, 185 | 211 to 243 px | 317 px when counted |
| Review | 3 | 255 to 287 px | at least 253 px |
| Match | 185 | does not apply | at least 492 px |
| Result | 185 | does not apply | 424 px |

At 320 × 720 the Import button of Review stays at 666 to 710 px with 0, 1, 3, 4, 50 and 185 extra columns, and nothing scrolls sideways.

A file of 25 rows and 185 extra columns was imported from the first screen to Result. "Import 25 items" was pressed, and Result read "Imported 25 = 25 rows" and "185 columns are not imported".

From the keyboard, Enter opens the list, End scrolls it to its last column, and Escape closes it and returns to the button.

Offline, with the browser's network off, the same files were chosen on the prepared page and read up to Review. With 185 extra columns it read "185 columns are not imported", and the list held 185 names.

| Extra columns, offline Review | Table at 1280 × 720 | Table at 320 × 720 |
| --- | --- | --- |
| 0 | 399 px | 207 px |
| 3 | 342 px | 206 px, after a scroll |
| 185 | 338 px | 206 px, after a scroll |
| one name of 3,000 characters | 342 px | 206 px, after a scroll |

Before the rows had a height of their own, the phone left them 84 px with 185 extra columns.

## What is as it was

- The count includes columns with a name and no value in any row, as the sentences did. The list says "0 rows have a value" for each.
- On a phone the online Review shows no line about these columns, counted or named. Match and Result show it.
- The offline Match says nothing about them. That is incomplete and not false.
- No test covers the link from the online Review to the button, or the height of the offline rows. Both were seen on screen only.

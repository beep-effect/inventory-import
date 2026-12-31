---
type: History
title: What was repaired on the offline page after its reviews
description: The small faults the reviews of steps 5 and 6 left, the rule that settles most of them, what was seen on screen with two tabs, and what is left.
---

# What was repaired on the offline page after its reviews

Written on 2026-12-31. It follows [what steps 5 and 6 built](2026-12-30-the-page.md) and changes three things that page says: a refused file chosen by another tab no longer hides the name of the file chosen here, the text "1 file accepted." no longer follows a refused file, and a takeover by a second tab has a test.

## The rule

**Only a press of the person ends a message.** The page reads and saves by itself too: when its worker takes over, when another tab saved, when it shares a new draft, when it lets a confirmed copy go. Each of these used to wipe what the page had just said. Now a message stays through them, as long as the page still shows the same file, or still none. A new message replaces it. The page's own Share does not, where its answer was lost or it was refused for lack of room and the latest save could be read. Where the worker could open the draft for reading only, the page says after the message that the device has no room. After a refused Share where the worker still has the draft open for writing, the page says nothing of the room. While a change waits for its retry, the draft on screen is not called the last save.

A new online check still clears it, because the page opens anew.

## What the page does now

- **Two sheets of one workbook.** The tab that comes second names the sheet it did not read, and the one that was saved first.
- **A file refused in another tab's place.** Where the other tab's file is refused, the page names the file chosen here as well, before the reason.
- **A workbook the person let go.** Where another tab's draft opens instead, the page names both files and no cause. Either tab may have let the workbook go.
- **A workbook that gave way to a saved draft.** The tab that puts the record right writes in it which unread file gave way (`gaveWay`). The tab that asks about that file then says that the other one was saved first, whichever of the two tabs came to the record first. Before, that was chance: CI read the sentence without a cause where every run here had read the other. Where the record tells nothing, the page still names no cause.
- **A cleared draft.** The page says what the online import had when this browser last heard of it, and that it may have been removed since. Offline it cannot know.
- **The note that a confirmed copy is gone** needs a copy that was here. A tab that opens while another one acknowledges a cleared draft says nothing of a confirmed import.
- **A change in the record** is read from the record. The browser may hand over a text that is older than what the page has read.
- **The keyboard** goes back to the question after a sheet that was refused, each time, and once to "Choose file" when no question is left. A button that had the focus gets it back after the page was busy, unless something else has it by then.
- **The checks of a file.** Asking for a sheet that is not there answers with that. The schemas of what the reader hands over admit no name, sheet or format the reader cannot make.

## Seen on screen

Headless Chromium against the rehearsal build with sharing on. The files were made up for this. The two tabs were offline unless said otherwise. A held request or a tab that was kept from hearing the other stands for bad timing.

| Done | Read |
| --- | --- |
| Two tabs asked about "yard.xlsx". The second pressed Notes, held back, and the first pressed Items | Both opened Items with Ready 9 and $189.00. The second said: Sheet “Notes” was not read, because sheet “Items” of “yard.xlsx” was saved first. |
| Then closed the first tab, and typed 77 over the quantity 11 in the second | The sentence stayed as the second took over. After the edit: 77 in the cell, $288.00, "Saved on this device · Pending actions 1" |
| The first tab was reading a damaged workbook. The second chose "bay.xlsx" | “bay.xlsx” was not kept, because another tab had already chosen a file. "damaged.xlsx" could not be read: it looks damaged or incomplete. |
| Two tabs asked about "bay.xlsx". The second let it go and chose "shelf.csv". The first, still asking, pressed "Choose another file" | “bay.xlsx” is no longer kept here. “shelf.csv” was saved in another tab and is open now. |
| The second tab saved "shelf.csv" without a network. The first, connected, chose "late.csv" | “late.csv” was not kept, because “shelf.csv” was saved first. It stayed while the page shared "shelf.csv" by itself, and went once 44 was typed in a quantity |
| Shared "late.csv" and confirmed it online, with a second tab open without a network, then closed the first tab | Result online: Imported 3. Both tabs: The import was confirmed and its Result was read on this device, so the copy here is gone. The second still said so after it took over |
| Shared a draft, deleted its database, reopened offline | "Your browser cleared this draft", the new words on the online import, and its link |
| Opened a tab while another pressed "I understand" on that draft | The file choice, with no word about a confirmed import |
| Chose a sheet with headings and no rows, twice, then "Choose another file" | The reason each time, with the focus on the question's heading. Then the focus on "Choose file". A later refused file did not take the focus |
| Chose a damaged workbook | The reason, and "accepted" nowhere, the text for screen readers included |

Only in a test: the cause read from the record, a late text of the record from the browser, a message beside a device without room, a message after a lost or refused Share, and the focus given back after the page was busy. All but the late text were repaired after this look. "A later refused file did not take the focus" now holds only where the button did not have it.

## Left

- A slow opening and a change in another tab still share one sentence. No repair needed other words, and none needed a Web Lock for each draft.
- A tab that hears by itself that another sheet was saved, before a sheet is pressed in it, opens that draft without a word. Nothing was asked of it.
- A tab that is still opening while a confirmed copy is let go may show the file choice without the note.
- Where a workbook is let go here and the file of another tab is then refused, the page gives that reason alone.
- An offline tab opened while the online check of the first tab is still under way comes up locked, with "Check access online". That is the access check, which was not changed.
- No journey plays two tabs with two files yet. That is [step 9](../PLAN.md#step-9-the-journey-and-the-close).

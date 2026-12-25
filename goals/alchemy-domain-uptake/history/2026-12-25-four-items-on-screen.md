---
type: History
title: Four items seen on screen, and what the reload found
description: What was typed and read for usage-04, usage-08, web-27 and web-36 in a local browser. Three are seen. A reload during a slow confirm left an import that its page could not finish.
---

# Four items seen on screen, and what the reload found

| Item | What the screen showed | State |
| --- | --- | --- |
| [usage-04](../INVENTORY.md) | The admin's count moved when an editor's call was taken | Seen |
| [usage-08](../INVENTORY.md) | Used and left, live from another tab, 40 left after midnight UTC, offered to the admin only | Seen |
| [web-27](../INVENTORY.md) | "Writing your items" never appeared, and one reload left the import stuck | Open, with a defect |
| [web-36](../INVENTORY.md) | Adding, changing a role, and the refused change of the last admin | Seen |

## How it was looked at

On December 25, from 02:16 to about 02:50 UTC, on the code of `6844174990`. One local stack ran at a time, each on a
fresh database, with one headless browser. Both ran in a network namespace with only a loopback device, so no call
could reach a model, mail or payment service. The people are the public test accounts. No stored row was edited by
hand. Nothing was deployed.

The usage items need a model key to be set, so the local settings file held a made-up one. The stack kept its data
on the workstation's disk or in memory-backed storage (tmpfs), as each part below says.

## usage-04 and usage-08

On tmpfs, after importing `items_messy.csv` as the admin:

- The admin opened Model calls. It read "Model calls today", "40 a day, back at midnight UTC", Used 0, Left 40.
- An editor opened the table assistant on Items in another session, typed "sort by name, only Box" and pressed
  Enter. The admin's open page went to Used 1, Left 39 in about a quarter of a second, with no press there.
- The admin typed "only supplies" in the assistant in a second tab. The first tab went to Used 2, Left 38.
- A page opened with the browser's clock at 23:59:25 UTC read Used 2, Left 38. It stayed open past midnight and read
  Used 0, Left 40 at 00:00:26 on that clock, with no call taken. This moved the browser's clock, not the server's.
- The sidebar listed Model calls for the admin. The editor and the viewer had no such line, and the page's address
  opened Import for both.

A failed call still counts by design, so the count is real although no model answered.

**A smaller fault, on the local stack only.** The assistant said "No AI key is set up, so the model was not asked"
while the count fell. The key in `apps/inventory/.dev.vars` reaches the site, which takes the call. The model Worker,
which asks the model, does not get it: in
[Inventory.stack.ts](../../../packages/infra/src/Inventory.stack.ts) the Worker's key comes from the stage's plan and
the site's also from the local settings. With a real key in that file the assistant would spend calls and never ask.
A stage whose plan names the key gives it to both. That was read in the code, not run.

## web-36

On tmpfs, as the admin on People:

- "Add a person", `tom@sample-supply.test`, "Editor: can import", Add. The button read "Adding" and was disabled for
  about 0.3 seconds. Then the list held the new person as Editor and a message said they were added.
- An editor's role was changed to Viewer. It showed at once and was still Viewer after a reload. Activity listed both
  changes.
- With 1.5 seconds of delay added to the browser's network, the role was changed back. The new role showed at once
  and its control stayed disabled for about 3 seconds, until it settled.
- The only admin's own role was changed to Viewer. It showed Viewer, disabled, then went back to Admin with "That did
  not work", and the sentence that this person is the only admin and someone else must be made an admin first.

Removing a person was not pressed.

## web-27

The item asks for "Writing your items", then 155 created, after a reload pressed in between. No run showed those
words.

| Storage | Reload | What the page read |
| --- | --- | --- |
| tmpfs | none | Result after 4.4 seconds: Imported 155, Not imported 45, All 200 |
| tmpfs | 1.5 seconds after the press | Placeholders, then the same Result within 4 seconds |
| disk | none | "Importing 155" for about a minute, then the right Result |
| disk | 4 seconds after the press | Placeholders for over a minute, then Review as if nothing had been confirmed |

On fast storage a reload loses nothing, but the write ends too soon to see the words. On the disk the write is long
enough, and the reload goes wrong.

### The defect

1. Start the local stack with its data on a busy disk and open the first screen as the admin.
2. Press "Use items_messy.csv", then "Import 155, skip 45", then "Import 155 items" in the dialog.
3. Reload after 4 seconds, while the button reads "Importing 155".
4. The page shows placeholders for more than a minute, then Review with "Import 155, skip 45".
5. Items lists all 155 items. Activity, Imports, does not list the import.
6. Press Import again. The page reads "That did not work. items_messy.csv was already imported. Nothing was written a
   second time." and stays on Review. It offers no Result and no "Take back".

About seven minutes after the first press the import was unchanged. It was seen once with this reload. A run whose
page was closed after 35 seconds also left 155 items and no import in Activity. In an earlier one the confirm gave no
answer in 40 seconds, and Items and Activity were both empty when looked at.

**What is known of the cause.** The model held the confirm and its items while D1 had no confirm for the import.
During each slow confirm the log filled with "The ownership delivery exceeded its directory write deadline", at
least 150 lines a run and several hundred in the longest. There were none on tmpfs. The two-second limit is in
[OrganizationRecords.host.ts](../../../apps/model/src/OrganizationRecords.host.ts), and a delivery past it is sent
again.

**What is not known.** Why the confirm's D1 half did not finish after the reload. The site marks
[writes to run to their end](../../../apps/inventory/src/server/WhenLeft.rules.ts) when a client leaves, so either
that does not hold on the local runtime or something later stopped the write. Whether a deployed stage does the same
was not checked.

web-27 stays open until the reload during a slow confirm ends in the Result, with the words shown on the way. Slowing
the item writer in a local run would show the words without depending on the disk.

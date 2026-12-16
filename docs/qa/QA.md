---
type: Guide
title: Browser test passes
description: One dated section per browser test pass, appended by the qa agent, with findings and what was not tested.
tags: [qa, evidence]
---

# Browser test passes

Each section below is one pass by the `qa` agent (`.claude/agents/qa.md`), oldest first. The agent appends; nobody
edits a pass afterwards.

## 2026-11-18, v0.2.0 (frozen copy, production build, http://localhost:5274)

Tested as Dana Whitfield (admin, Example Works (test)) in the qa agent's own headless browser. Console: 0 errors,
0 warnings over the whole pass.

**What I did.** Signed in; opened the result of the stored items_messy.csv import (by its address: nothing on screen
links to it); "Fix 39/45 not imported"; read every group's reason text; typed a name (row 7), picked the day-first
date (row 44), picked a category (row 40), kept row 4 over row 10, accepted the cost and SKU group proposals;
undo twice, redo twice, refresh; confirmed 6; took the import back; items_clean.csv twice; a fresh items_messy.csv
left unconfirmed for the auto-fixed view, the phone cards, keyboard and dark theme; a .txt and a wrong .csv.

**Three numbers.**

| Case | Rows in file | Result says | Stored (Items page and GET /api/v1/items/page) |
| --- | --- | --- | --- |
| items_messy.csv as found | 200 (and one empty row, 123) | Imported 155, Not imported 45, Already there 0, All 200 | 155 |
| after 6 answers and "Import 6 items" | 200 | Imported 161, Not imported 39, All 200 | 161 |
| after the take-back | 200 | Taken back 161, Not imported 39, Imported 0, All 200; headline "removed 6 items" | 0 |
| items_clean.csv | 25 | Imported 25, Not imported 0, All 25 | 25 |
| items_clean.csv again | 25 | "Nothing new: this file is already in", 25 rows Already there, no confirm button | 25 |

Stored values of the answered rows read back: RJS-3545 "Walnut Dowel 10mm"; BGP-3307 first received 2024-06-04;
EHZ-0900 supplies; ETU-6105 30.46; CWB-5404 35.82; YDR-8742 is row 4 (Oak Cutting Oil).
Undo/redo/refresh: counts went 40/4 -> 42/3 -> 43/2 -> 42/3 -> 40/4 (Needs a decision / Ready) and were the same
after a refresh, with undo still available.

**Step 6 values.**

| Measure | Reopened messy review, 1440 | Clean review, 1440 | Clean review, 390 |
| --- | --- | --- | --- |
| Page does not scroll | true | true | true |
| Filled buttons | none ("No items ready yet" is outline, disabled) | "Import 25 items" | "Import 25 items" |
| Words outside the table / sentences | 59 / 0 (limit 40) | 42 / 0 (limit 40) | 23 / 0 |
| Data rows wholly in view | 5 of 5 (the group has 5) | 18 | cards, no table |
| Table scrolls sideways | no | no (1134/1134) | no table |
| Past the right edge | [] | [] | [] (also [] at 375 and 768) |

Items page at 1440: the table is 2062 px in a 1110 px frame. Upload, Review, Result and Items at 768 and 375: no
sideways page scroll, nothing past the right edge; confirm button in view (768: 616,970; 375: 223,758, 136x44).
Counts on a fresh messy review add up: groups 5+4+5+6+4+2+4+1+5+2+7 = 45; Needs a decision 45 + Ready 155 = All 200.

**Findings, most harmful first.**

| # | Harm | Steps | Expected | What happened (the page's words) |
| --- | --- | --- | --- | --- |
| 1 | Told wrong after a take-back | Result of messy import (155 then 6 imported) > Take back this import > "Take back 161 items" | Headline and toast say 161 | Headline "Took back items_messy.csv … removed 6 items", toast "Took back 6 items from items_messy.csv"; the tab says "Taken back 161" and Items is 0 |
| 2 | A confirmed import cannot be found again | Confirm an import, go to Upload, Items or Activity | A link to its result (take back, fix the not imported) | Upload lists only open imports; Activity's "Imported items" row is not a link. Reached only by typing /?import=<id>&step=result |
| 3 | A group proposal names one value for rows that get different ones | Review > Cost; also SKU, and the auto-fixed date group | Each row's own value in the label | "35,82 (1) · 30,46 (1) becomes 35.82 · 2 rows", button "Use 35.82 for the 2 ticked" (row 191 in fact becomes $30.46); "Use AWP-1853 for the 2 ticked" (row 195 becomes JLK-2867); "Jun 19, 2024 (1) · Jun 20, 2024 (1) → 2024-06-19" |
| 4 | "Why?" says something false | Review > Date > Why? on 04/06/2024 | The reason for a date | "In the file, First received is "04/06/2024" on 1 row, which is not on your first received list. That is a guess with low confidence, so nothing changes until you choose." |
| 5 | "Why?" is missing where it was decided | Fresh messy review: auto-fixed view, Ready view, groups SKU/Category/Cost/Number, and every card at 375 | Why? on every proposal and fixed cell; a sheet on a phone | Why? exists only on the two-reading groups (Date, True or false, Vendors, Discontinued) at 1440. 0 Why? buttons in the auto-fixed view, 0 at 375. Fixed cells for First received and Active are not in the row at all (columns Name, SKU, Category, Unit of measure); only the expanded row shows "was Jun 19, 2024 now 2024-06-19" |
| 6 | Counts that do not add up on a reopened review | Result > Fix 45 not imported | Parts that sum to what the sentence says | Tabs "Needs a decision 45 · Ready 0 · All 200" (155 Already there have no tab); footer "45 won't be imported: Needs a decision 45 · Already there 155"; confirm dialog "39 items won't be imported (Needs a decision 38, Left out 1)" beside "Download the 194 rows not imported (CSV)" |
| 7 | Money shown with four decimals | Fresh messy review, footer | $40,259,038.27 | "Stock value $40,259,038.2722" (Items shows "$3.3756" for ALY-5698) |
| 8 | Reasons and totals cut off | Review at 1440, SKU clash group and All view; any review at 768/375 | Reason in full; totals readable | "SKU YDR-8742 is also on r…", "Quantity on hand "12.5" is …" beside an empty Resolve column; in the SKU cell "see row 10" overlaps the SKU and runs into Category ("see row 10supplies"); footer ends "KG …"; at 768 "All 25 ready · 25 to imp…", at 375 "All 25 ready ·…" and tab "Needs a de…"; at 768/375 "20 values fixed for you" and the totals are not shown at all on the messy review |
| 9 | Buttons in the file's raw form | Review > Vendors (two preferred); Discontinued; True or false | "Keep Ridgeline Metals as preferred"; "Mark not active" | Buttons "Use [{"vendor_name":"Ridgeline Metals",…}] for 1" (whole JSON, three of them for row 108); "Use false for 2"; at 375 "false for 2" and "true → ?" with no field name |
| 10 | The other reading is not offered | Review > Discontinued | Two choices: not active, or clear the date | "Either it is not active, or it has no discontinued date." but only "Use false for 2", "Other active", "Leave out 2" |
| 11 | Items row action out of reach | Items at 1440 | Edit in view | Edit button at x 2316 in a 1440 window; headings cut ("U…", "Qty on h…", "Reorder p…") |
| 12 | A wrong file says nothing | Upload > Choose file > a .txt of one sentence (the picker accepts .txt) | A message | Nothing: no message, no toast, page unchanged after 4 s. (A .csv with other headings is handled: "None of the columns of wrong.csv matches a field of an item: is this the right file?", Review disabled) |
| 13 | Side-by-side compare leaves blanks and few fields | SKU clash > "see row 10" | "Not set" or the default; vendors, dates, tags compared | Quantity on hand blank for row 4, Reorder point blank for row 10; cost "21.37" / "9.3" not as money; six fields only though the reason says "with different values" |
| 14 | Defaults not shown; quantities unformatted in review | Clean or messy review, Quantity on hand | "0 EA" as the default, "3,845 EA" | "Not set" for an empty quantity (stored 0, Items shows "0 EA"); "3845", "2948" without separator or unit |
| 15 | A second problem on a row is not said | Row 56 (LWR-7294) | Both the two preferred vendors and the SKU shared with row 151 | Row 56 says only "2 vendors are marked preferred…"; row 151 says "SKU LWR-7294 is also on row 56" |
| 16 | Small words | Review | The person's words | "Type the sku" (lower case, beside "Type the SKU" in another group); dialog "Kept over a row with the same key"; "40 decisions left" beside "Needs a decision 45" with no word on why, and it went from 34 to 35 after accepting the SKU group; Activity "was Poly Crate now Poly Crate" (the trimmed spaces cannot be seen) and "Rule · high"; the empty row 123 is never mentioned ("200 rows read") |

Worked as it should: reason text on all 11 kinds of row names the column and the value; typed name, date pick,
category pick and keep-one each moved the counts by one and were stored as chosen; second load of the clean file
adds nothing and says so; take-back emptied Items; keyboard (visible ring, Enter opens the editor, focus moves to
the next row's action, Ctrl+Z undoes); dark theme reads.

Screenshots worth keeping: `.scratch/shots/v0.2.0-04-compare-1440.png` (finding 8 and 13),
`.scratch/shots/v0.2.0-18-autofixed-1440.png` (findings 3 and 5).

**Not tested.** A viewer trying to import and the second organization (the production build's user menu has only
Theme and Sign out, and one account was given); .xlsx; a re-import where a stored item differs from the file;
take-back after an item was edited; the downloads' contents; the Match step by hand; the Items editor, search and
assistant; People. Left on the copy: 25 items stored (items_clean.csv) and three open imports on the Upload page
(items_messy.csv untouched, items_clean.csv "Nothing left to decide", wrong.csv).

## 2026-11-18, v0.5.3 (frozen copy, production build, port 5274), short pass

Browser: playwright-qa, signed in as the first test account (admin). Copy held 180 items (messy once with no answers 155, clean 25) and one open import of items_messy.csv.

What was done and read, at 1440 x 900 unless said:

- Open import, Review: "200 rows read", views Needs a decision 24, Cannot import 21, Ready 0, Already there 155, All 200; the problems strip 2+3+2+2+2+1+3+2+7 = 24; "200 won't be imported: Needs a decision 24, Cannot import 21, Already there 155".
- Pressed "Suggest fixes": "Suggested 2 names. Suggested 2 categories. Answered by the model anthropic/claude-haiku-5.5." (inline under the title row; counts unchanged). Rows 40 and 116 (Category "Misc") show "(suggested by the model) finished-goods? Why?" and "Use finished-goods"; Why? reads "Model · Low. "Misc" on row 40 is not one of the 5 categories; 1 of 12 other rows whose name starts with "steel" says finished-goods." with "Use finished-goods" and "Reject this proposal". Rows 7 and 83 (Name is empty) show "Use Nylon Coil" / "Use Copper Plate 1/4in" with no "(suggested by the model)" and no Why?.
- Accepted row 40: Cannot import 20, Ready 1, "Import 1, skip 199", "1 to import: Stock value $31,818.46, EA 41". Rejected row 116 in its Why?: the row then offers "Pick a category"; counts unchanged. Ctrl+Z: the suggestion is back.
- Ready view, row 40 "was Misc accepted finished-goods (suggested by the model) Why?"; "Undo this fix": Ready 0, Cannot import 21. Ctrl+Y after it: nothing changed.
- "Fix vendors" row 80: the form opens empty (Name, Vendor SKU, Unit cost, Lead time, Preferred), though the cell shows "Keystone Components", "KE-61504". Typed Keystone Components, KE-61504, 4.25, 7; Save: Ready 1, Cannot import 20, button "Import 1, skip 199".
- Confirm dialog: "Import 1 item? 199 items won't be imported (Needs a decision 24, Cannot import 20, Already there 155)...". Pressed "Import 1 item".
- Three numbers: file 200 rows; result "Imported 1, Not imported 44, Already there 155, All 200"; Items "181 items" (was 180). Button, result and Items agree.
- Take back: dialog "Take back this import? This removes from Items the 1 item that items_messy.csv created. Your decisions in the review are kept..." with "Keep the items" / "Take back 1 item". Message "Took back 1 item from items_messy.csv" at top centre (x 542 to 898, y 64 to 118), over the h1 "Took back items_messy.csv", not over a button. Result: "Taken back 1, Not imported 44, Imported 0, Already there 155, All 200". Items: "180 items".
- README "What to try first": step 1 "Use items_messy.csv" opened the review, 200 rows read, Needs a decision 24, Cannot import 21; Ready 0 and Already there 155 here (the copy already holds the 155), and no "20 values fixed for you" line or "auto-fixed" button on this second load. Step 2: "Fix dimensions" row 91 (Length 31.2 and Width 41.4 filled in, Height empty), typed 12.5, saved: Ready 1; Ctrl+Z Ready 0; Ctrl+Y Ready 1. Step 3: search "Poly Bar Stock" on Items found it; same file again created nothing (Already there 155); take-back as above.
- 768 x 1024: Review and Items, no sideways scroll, nothing past the right edge, nothing clipped. 375 x 812: Items clean; Review shows cards ("Decision 1 of 20"), Why? opens a sheet at the bottom (375 x 162) with the rule text; the view buttons "Already there 155" and "All 200" reach past the right edge.
- Themes: Items and Activity, light and dark: one scrolling region each, scrollbar-width thin, thumb the muted ink at 45%, transparent track, no sideways bar.

Step 6 values (1440, review open, after the model's message): page does not scroll true; filled buttons []; words outside the table 79, sentences 1 (the model's message); data rows in view 16; table does not scroll sideways true. At 375: edges = the two view buttons above.

| # | Harm | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | README step 1 is false on a copy that already holds the file | Use items_messy.csv a second time | "20 values fixed for you (press "auto-fixed")", Ready 155 | No fixed-values line or button; Ready 0, Already there 155. A fixed cell's "Undo this fix" cannot be reached then |
| 2 | A model-suggested name carries no source | Suggest fixes, Cannot import, rows 7 and 83 | "(suggested by the model)" and Why?, as on the categories | Only "Use Nylon Coil for row 7"; no source, no Why?, no reject |
| 3 | The confirm is not the filled button | Review with 1 Ready | One filled button, the confirm | "Import 1, skip 199" is outline; no filled button on the screen |
| 4 | The vendors form makes the person retype | Fix vendors, row 80 | The readable part of the cell filled in | Empty form; the cell shows the vendor's name and SKU |
| 5 | Phone: views cut at the edge | 375, Review | Every view in reach | "Already there 155", "All 200" past the right edge (a strip that scrolls, no cue) |
| 6 | Redo after "Undo this fix" | Accept, Why?, Undo this fix, Ctrl+Y | Unsure: redo of the fix, or nothing | Nothing; Ctrl+Z after it not tried |
| 7 | Words outside the table | Review after Suggest fixes | At most 40 | 79 |
| 8 | Low-confidence model category is one press | Row 40 | A weak suggestion not offered as the row's main button | "Use finished-goods" on "Model · Low ... 1 of 12 other rows" |

Not tested: a fresh copy (README counts Ready 155, the auto-fixed list and "Undo this fix" on a rule-fixed cell); the console; keyboard only; viewer role and the second organization; a wrong file; group accept and date readings; the downloads; Suggest fixes without a key; the review's filter and column menus; Items filters Active and Lot tracked; the take-back toast on a phone. Screenshots were saved, not opened. Left on the copy: one new open import of items_messy.csv (row 91's height typed), the first one taken back.

## 2026-11-29: typed values in field order in the left-over line (commit 763ba8b5, asked for ff3b0012)

Own browser (`playwright-qa`), 1440 x 900, dev server on port 5174, a database with nothing in it at the start. Asked
to test ff3b0012; a merge of `origin/main` landed in the worktree while the page was open (the server answered 500 and
the page went blank until the server was restarted), so everything below was read on 763ba8b5. `git diff ff3b0012
763ba8b5 -- packages/catalog` is empty. A scoped pass: one change, not the whole job.

What was done and read:

- "Use items_messy.csv": "200 rows read · 20 values fixed for you", Needs a decision 24, Cannot import 21, Ready 155,
  All 200. Row 25 (Oak Crate), "Type the unit cost", typed 2.44: Cannot import 20, Ready 156. The row then offers only
  "Leave out": no row of the sample has two values to type, and no line with "typed" is shown.
- A row with an empty name and a cost below zero (own four-row file, a real import) offers "Type the name" first and
  the unit cost only after it. Unit cost before Name cannot be typed on screen: a row's problems come up in field
  order, and a SKU shared with another row comes after them. So the reversed order was typed as Unit cost, then SKU.
- File `two_problems_d.csv` (4 rows: row 2 Hinge X cost -4.58 and SKU QAW-0001, row 3 Hinge Y the same SKU, row 4
  clean, row 5 no name and cost -4.58): Needs a decision 1, Cannot import 2, Ready 1, All 4.
- Marcus (editor, a second browser context), offline, row 2: "Type the unit cost" 9.99 first, then "Type another SKU"
  QAW-0007. Dana, row 2: "Type the unit cost" 4.58 first, then "Type another SKU" QAW-0009 (saved; the request sent
  `{"sku":"QAW-0009","unitCost":"4.58"}`). Marcus online again, "Save again".
- Review step, Marcus, before a reload: "1 row waits for you. 1 row was decided since by someone else or another tab:
  pick whose decision stands. Row 2: decided since by someone else or another tab: typed SKU: QAW-0009; typed Unit
  cost: 4.58. Yours: typed SKU: QAW-0007; typed Unit cost: 9.99." with "Use mine" and "Keep theirs". After a reload:
  the same line, word for word. SKU before Unit cost both times, for the stored decision and the unsent one.
- Dana confirmed ("Import 3 items"). Three numbers: file 4 rows; result "Not imported 1, Imported 3, Already there 0,
  All 4"; Items "3 items" (Hinge X QAW-0009 $4.58). They agree.
- Result step, Marcus, after "Use mine": "1 decision of yours was not part of this import. The import was confirmed
  before it was saved, so the rows were imported as the review stood without it: Row 2: you typed SKU: QAW-0007; typed
  Unit cost: 9.99". After a reload: the same line.
- Console: no error but the ones the test caused (requests while offline, one 409 on the decision after the confirm,
  the 500s during the merge).

Step 6 values: not measured in this pass.

| # | Harm | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | A decision saved in one tab is replaced from another tab of the same person without a word | Dana, two tabs on one review (`two_problems_c.csv`). Tab A, row 2: unit cost 4.58, then SKU QAV-0009 (revision 2). Tab B, opened before and not reloaded, row 2: unit cost 9.99 | A line above the review asking which stands, as for another person | The server answered `"changed":true,"decidedSince":[]` to `madeOn {"row-2":0}`; no line in either tab; after a reload tab A's row 2 is back to "SKU clash", the typed SKU gone. Tab A went on showing "was QAV-0001 now QAV-0009" until reloaded |
| 2 | A message promises a place that is not there | Marcus presses "Use mine" on an import Dana confirmed meanwhile | Words that fit a finished import | "Your last decision was not saved. two_problems_d.csv was already imported. Nothing was written a second time. It is listed above the review until you decide that row again or dismiss it; the review shows what was saved." on the Result step, where there is no review |
| 3 | An open review does not learn the import was confirmed | Marcus's review open while Dana confirms | The review says it was imported | It kept "Import 3, skip 1" and the line until a button was pressed |
| 4 | The same notice twice | Offline, two decisions on one row | One notice | "Not saved yet. Your last decision is kept in this browser, and the server did not take it..." with "Save again", shown twice |
| 5 | The second reason of a row cannot be read | Any row whose reason ends "And 1 more." (rows 152, 193 of the sample) | The other reason on the row or behind a press | Only the first sentence; the opened row lists values, not reasons |
| 6 | Development only: a tool's pill covers the totals | Review at 1440 | The footer readable | The react-grab pill sits on "Stock value $..." in the footer line |

Not tested: ff3b0012 itself (the checkout moved to 763ba8b5); Unit cost typed before Name (the screen does not offer
it); a closed tab's decision ("Your closed tab: ...") and a refused one; the notice of an import that was removed;
step 6 measurements, dark theme, narrow window, keyboard only, viewer role, the second organization, a wrong file, the
same file twice; whether finding 1 is meant (the same person, last decision wins).

Screenshots: `.scratch/shots/763ba8b5-04-review-line-after-reload-1440.png`,
`.scratch/shots/763ba8b5-05-result-left-over-1440.png` (both in the primary clone's `.scratch/shots/`, where the
browser server writes).

## 2026-11-29: the review region hands a press on as an act (508649ce), a regression look

Commit tested: 508649ce (worktree `alchemy-domain-uptake`), own dev server on port 5184, an empty local database (the
one that was there, 3 items from the pass above, was set aside as `apps/inventory/.wrangler/state.before-qa-508649ce`),
own headless browser (`playwright-qa`), 1440 × 900. The tree was clean until 02:34 local time, when three uncommitted
files appeared (`Import.state.ts`, `ImportStatus.view.ts`, a test): the Review step, the confirm of 161 and the first
gallery presses were on 508649ce alone; the last gallery presses and the 155 run may have been served with those edits.

What was done, as Dana (admin, Example Works), "Use items_messy.csv". Counts read as Needs a decision / Cannot import /
Ready (/ Left out) = All, and the confirm button's label.

| # | Pressed | Row or group read | Counts | Confirm button |
| --- | --- | --- | --- | --- |
| 0 | Review just opened | "200 rows read · 20 values fixed for you" | 24 / 21 / 155 = 200 | "Import 155, skip 45" |
| 1 | Category, "Use finished-goods for the 2 ticked" (rows 135, 172) | Category chip 3 left to 1 left; "2 fixes accepted" | 22 / 21 / 157 = 200 | "Import 157, skip 43" |
| 2 | Undo | "Undone: 2 fixes accepted"; rows 135, 172 back with "was Finished Good, proposed finished-goods"; Redo reads "Redo: 2 fixes accepted" | 24 / 21 / 155 | "Import 155, skip 45" |
| 3 | Redo | "Redone: 2 fixes accepted"; Undo reads "Undo: 2 fixes accepted" | 22 / 21 / 157 | "Import 157, skip 43" |
| 4 | Cost: unticked row 191, "Accept for the 1 ticked" (row 55, 35,82 to $35.82) | "1 fix accepted"; Cost chip 2 left to 1 left | 21 / 21 / 158 | "Import 158, skip 42" |
| 5 | True or false: "Leave out" on row 175 (Brass Label Roll, "maybe") | "1 row left out"; chip "True or false: done"; a view "Left out 1" appears | 20 / 21 / 158 / 1 = 200 | "Import 158, skip 42" |
| 6 | Reload | same counts, same footer line, Undo still "Undo: 1 row left out"; the "True or false: done" chip is gone | 20 / 21 / 158 / 1 | "Import 158, skip 42" |
| 7 | SKU clash: "Type another SKU" on row 4, typed YDR-8743, Enter | row 4 "was YDR-8742 now YDR-8743, Edited"; row 10 (the other half of the clash) "Ready"; chip 7 left to 5 left; "Value changed" | 18 / 21 / 160 / 1 = 200 | "Import 160, skip 40" |
| 8 | Date: "Use 2024-06-04 (day first)" for row 44 | row 44 "Edited"; chip 3 left to 2 left | 17 / 21 / 161 / 1 = 200 | "Import 161, skip 39" |
| 9 | Undo | "Undone: Value changed"; Date chip 3 left | 18 / 21 / 160 / 1 | "Import 160, skip 40" |
| 10 | Redo | "Redone: Value changed" | 17 / 21 / 161 / 1 | "Import 161, skip 39" |

Footer after press 10: "39 won't be imported: Needs a decision 17, Cannot import 21, Left out 1 · 161 to import: Stock
value $42,260,464.26, EA 147,161, BX 87,424, KG 32,687, M 33,705, L 8,804". Every count added up to 200 after every
press.

Three numbers, with the decisions: the dialog said "Import 161 items? 39 items won't be imported (Needs a decision 17,
Cannot import 21, Left out 1)" with "With a fix you accepted 3, With a value you typed or chose 2, Fixed by a rule 17,
Unchanged from the file 139" (161); Result said "Not imported 39, Imported 161, Already there 0, All 200"; Items said
"161 items" and `GET /api/v1/items` returned 161. They agree. Stored rows read back: YDR-8743 Oak Cutting Oil (typed),
YDR-8742 Nylon Label Roll (row 10), BGP-3307 first received 2024-06-04 (the day-first answer), CWB-5404 cost 35.82,
XEF-3241 and FJK-4550 finished-goods; EGK-4656 (left out), ETU-6105 (unticked, not accepted) and NFV-5604 (never
accepted) are absent.

Three numbers, nothing decided (Elena, admin of Sample Supply Co., whose Items read "0 items" first, so Dana's 161 were
not there): file 200 rows; button "Import 155, skip 45"; dialog "Fixed by a rule 17, Unchanged from the file 138";
Result "Not imported 45, Imported 155, Already there 0, All 200"; Items "155 items", API 155.

Gallery, `/gallery/review`: "Use pcs for the 9 ticked" took Needs a decision 59 / Ready 119 to 50 / 128 and the button
from "Import 119, skip 59" to "Import 128, skip 50"; Undo put back 59 / 119. `/gallery/review?state=parent` (the jobs
review): Questions, Decimal comma, "Use a decimal point for all 3" took Questions 9 to 6, Answered 0 to 3, "16 jobs
ready, 8 won't be imported · 123 of 132 lines" to "19 jobs ready, 5 won't be imported · 126 of 132 lines"; Undo put all
of it back.

Console: no error and no warning in the whole session (57 messages). Server log: no error but two "NotSignedIn" for the
status request made before a session.

Step 6 values, review just opened at 1440 × 900: page does not scroll true; filled buttons ["Accept for the 2
ticked"]; words 88, sentences 0; data rows in view 2 (the opening group holds 2 rows); table does not scroll sideways
true. 390 × 844 not measured.

| # | Harm | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | A button that names nothing | Cost group, untick row 191, "Accept for the 1 ticked" | The remaining proposal ready for its one row | The group that is left reads "Use 30.46 for the 0 ticked" and "Leave out 0", both disabled, row 191 still unticked, until it is ticked again or the page reloaded (after a reload: "Use 30.46 for the 1 ticked"). Not compared with the commit before, so not known to be new |
| 2 | A notice offers an Undo that is already done (gallery only) | `/gallery/review`: accept a group, press the toolbar's Undo | The notice goes, or says "Undone" as the import's status line does | "9 fixes accepted · Undo" stays for some seconds beside counts that are already back; pressed then, it closes and changes nothing. Pressed first, it undoes as it should. Not known to be new |
| 3 | A settled group's chip differs across a reload | Press 5, then reload | The same chips | "True or false: done" before the reload, no chip after it |
| 4 | More words than the standard allows | Review just opened, 1440 | At most 40 words outside the table | 88 |

Not tested: the same presses on the commit before (d09ff250), so nothing above is shown to be caused by 508649ce;
"reject" beyond Leave out ("Other ..." answers, "More answers", "Put back"); Ctrl+Z and Ctrl+Y; "20 auto-fixed" and
its undo; "Suggest fixes"; a press while offline or from a second tab; the months and the other gallery states; take
back; the same file twice; a viewer; 390 wide, dark theme, keyboard only.

Screenshots (in this worktree's `.scratch/shots/`): `508649ce-01-review-after-presses-1440.png`,
`508649ce-02-result-1440.png`.

## 2026-11-29: a keep is the kept row's decision alone (commit 29aa32a5, the change is its parent a321d8be)

Tested 29aa32a5 on the dev server of this worktree, http://localhost:5174, on a fresh local database (the one found
there was set aside as `apps/inventory/.wrangler/state.before-qa-29aa32a5`), in the qa agent's own headless browser,
1440 × 900, as Dana Whitfield (admin, Example Works (test)), then Elena Sokolova (admin, Sample Supply Co. (test)).
"Use items_messy.csv" each time.

**The sample has no exact copy.** Six pairs of rows share a SKU (4/10, 15/89, 43/148, 56/151, 152/193, 171/195) and
every pair differs in other values, so "This row is a copy of row N, which was kept. It is left out." was not seen.

**Opening.** "200 rows read"; Needs a decision 24, Cannot import 21, Ready 155, All 200; button "Import 155, skip 45".
SKU clash group 7 rows, each "SKU YDR-8742 is also on row 10 with different values. Keep one row, or leave one out."
with "see row 10", "Type another SKU", "Leave out". Keep is inside "see row N": a dialog "Rows 4 and 10" with
"Keep row 4" and "Keep row 10".

**Each press.**

| Press | Message | Kept row | Rival | Counts (Needs / Cannot / Ready / Left out), button |
| --- | --- | --- | --- | --- |
| Keep row 4 | "Row kept, 1 copy left out" | 4: "Kept", "Leave out" | 10: "Left out", "SKU YDR-8742 is also on row 4 with different values. Row 4 was kept, so this row is left out."; no Put back, no button but the row's expander | 22 / 21 / 156 / 1, "Import 156, skip 44" |
| Ctrl+Z | "Undone: Row kept, 1 copy left out" | 4: "SKU clash", asking again | 10: "SKU clash", asking again | 24 / 21 / 155 / none, "Import 155, skip 45" |
| Ctrl+Y | "Redone: Row kept, 1 copy left out" | as after Keep | as after Keep | 22 / 21 / 156 / 1 |
| Leave out row 4 (the kept row) | "1 row left out" | 4: "Left out", "Put back" | 10: "Ready", "Leave out" | 22 / 21 / 156 / 1 |
| Put back row 4 | "Row put back" | 4: "Kept" | 10: "Left out", the same sentence naming row 4 | 22 / 21 / 156 / 1 |
| Keep row 43 (rival 148, written "awp-1853", was in the SKU group with a proposal) | "Row kept, 1 copy left out" | 43: "Kept" | 148: "Left out", "SKU AWP-1853 is also on row 43 with different values. Row 43 was kept, so this row is left out."; no button; SKU group 2 to 1 | 20 / 21 / 157 / 2, "Import 157, skip 43" |
| Keep row 89 (opened from row 15) | "Row kept, 1 copy left out" | 89: "Kept" | 15: "Left out", "SKU AGW-1386 is also on row 89 with different values. Row 89 was kept, so this row is left out." | 18 / 21 / 158 / 3, "Import 158, skip 42" |
| Undo button ("Undo: Row kept, 1 copy left out"), then Redo | "Undone: ...", "Redone: ..." | both rows "SKU clash" again, then as before | | 20 / 21 / 157 / 2, then 18 / 21 / 158 / 3 |
| Reload | none | 4, 43, 89 "Kept" | 10, 15, 148 "Left out", same sentences | 18 / 21 / 158 / 3, "Import 158, skip 42"; Undo still offered |

Every set of counts adds up to 200.

**Confirm.** Dialog "Import 158 items?": "42 items won't be imported (Needs a decision 18, Cannot import 21, Left out
3)", "Kept over a row with the same key 3, Fixed by a rule 17, Unchanged from the file 138" (158). "Download the 42
rows not imported (CSV)": 42 rows, no empty Reason, rows 10, 15 and 148 carry the sentences above. Result: "Not
imported 42, Imported 158, Already there 0, All 200"; rows 10, 15, 148 read the same sentence followed by "(Dana
Whitfield)"; "Download 42 not imported": 42 rows, "Why it was not imported" never empty, the same three sentences.
Items: "158 items"; the stored YDR-8742, AGW-1386 and AWP-1853 are Oak Cutting Oil, Rubber Bearing 608 and Rubber Zip
Ties (100), the kept rows. Button 158, Result 158, stored 158: they agree. "Fix 42 not imported" opens Needs a
decision 21, Cannot import 21, Ready 0, Already there 158; rows 10 and 15 now read "Stored differs ... Keep the stored
item, or replace it with this row.", row 148 its SKU proposal again.

**Three numbers, second organization, nothing pressed but Confirm.** Items before: "0 items" (Dana's 158 are not
there). File 200 rows; button "Import 155, skip 45"; Result "Not imported 45, Imported 155, Already there 0, All 200";
Items "155 items", API 155.

Console: no error and no warning (28 messages). Server log: two "NotSignedIn" for the status request made before a
session, and one "[vite] (client) [Unhandled error] Error: ResizeObserver loop completed with undelivered
notifications." at the time of the keep, undo and redo on rows 15/89.

Step 6 values, review just opened. 1440 × 900: page does not scroll true; filled buttons ["Accept for the 2 ticked"];
words 88, sentences 0; data rows in view 2 (the opening group holds 2); table does not scroll sideways true. 390 × 844:
page does not scroll true; filled ["Accept for 2"]; table does not scroll sideways true; edges []. Keyboard: Enter on
"see row 10" opens the dialog, Tab reaches "Keep row 4" then "Keep row 10", Escape closes it with the counts unchanged.

| # | Harm | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | The Left out view gives no reason for a rival | Keep row 4, press the view "Left out" | Row 10 with the sentence that names row 4 | Columns are Row, Name, Status, SKU, Category, Unit of measure, Unit cost, Quantity on hand, Vendors, Resolve: "Left out", no Reason column and nothing under Resolve. The sentence is shown only in the view All (and at Confirm) |
| 2 | "copy" said of a row that is not a copy | Keep row 4 | Words that fit a row with the same SKU and other values | "Row kept, 1 copy left out", while the rival's own reason says "with different values" |
| 3 | A second keep, or a typed SKU, on a rival cannot be tried | Keep row 43, look at rows 148, 10, 15 | A way to keep the rival too, or to type another SKU on it | The rival has no button but its expander: "see row N", "Type another SKU" and row 148's "Use AWP-1853" are gone. The only ways back are Undo and leaving the kept row out, as intended; whether a typed SKU should stay offered is the person's call |
| 4 | Put back changes another row without a word | Leave out kept row 4 (row 10 turns "Ready"), Put back row 4 | The message names what happened to row 10 | "Row put back"; row 4 is "Kept" again and row 10 goes from "Ready" to "Left out" unannounced |
| 5 | The Result does not split what was not imported | Confirm with 3 rivals left out | Named parts with counts (Needs a decision 18, Cannot import 21, Left out 3) | "Not imported 42" alone; the parts are only in the dialog before Confirm. Not known to be new |
| 6 | An unhandled error in the dev server's log | Keep row 89, Undo, Redo | None | "ResizeObserver loop completed with undelivered notifications." once; nothing on screen went wrong |
| 7 | More words than the standard allows | Review just opened, 1440 | At most 40 words outside the table | 88 (as in the pass before) |

Noticed, not chased: row 4 has an empty Qty On Hand in the file and its stored item reads "0 L".

Not tested: an exact copy (the sample has none; no file was made by hand); Keep A then Keep B and a value typed on a
rival of a kept row (the screen offers neither, finding 3); three rows sharing one SKU; the same presses on the commit
before a321d8be; take back; the same file a second time; a wrong file; a viewer; dark theme; the 390 width beyond the
measurements; a press while offline or from a second tab.

Screenshots (in the primary clone's `.scratch/shots/`, where the qa browser writes): `29aa32a5-01-review-kept-1440.png`
(worth keeping), `29aa32a5-02-result-1440.png`, `29aa32a5-03-review-390.png`.

## 2026-11-29: a keep leaves out every rival it names, seen in the review gallery (commit 32b89f82, the fix is in main since pull request 98)

Worktree `alchemy-domain-uptake`, its own dev server on port 5184 (stopped afterwards), the qa browser at 1440 × 900,
`/gallery/review`, state "Default: 178 rows" (fixed rows, `packages/review/test/fixtures/fabrication.ts`). Nothing
was stored and no source or fixture was changed.

**The asymmetric case is not reachable in the gallery's rows.** The fixed rows hold four pairs that share a SKU (rows
5 and 56, 6 and 133, 31 and 82, 107 and 158); each row carries one problem, "Same SKU", and names the other. No row
names a rival whose own problem is another one, no row names two rivals, and the other states (stored, elsewhere,
parent, months, the jobs review) add no rivals. It cannot be made by typing either: the only field a Same SKU row
opens is SKU ("Type a new SKU"), a double click, Enter and F2 on its On hand cell open nothing, and the expander
shows Category, Cost and Supplier as text. So point 1's asymmetric half and point 2 (a kept row that still waits and
names only the rivals still contending) were not seen on screen; what follows is the symmetric case.

**Before.** "Needs a decision 59, Ready 119, All 178"; "Import 119, skip 59"; Same SKU 8. Row 5: "Two different rows
share a SKU. Give one a new SKU, or leave one out.", "see row 56", "Type a new SKU", "Leave out".

**Keep row 5** (row 5, "see row 56", dialog "Rows 5 and 56", "Keep row 5"). Toast "Row kept, 1 other row left out".
"Needs a decision 57, Ready 120, Left out 1, All 178" (178); "Import 120, skip 58"; foot "58 won't be imported: Needs
a decision 57, Left out 1"; Same SKU 6. Row 5: "Kept", in Ready, its only button "Leave out". View Left out, columns
Row, Item, Status, Reason, SKU, Category, Unit, On hand, Resolve: one row, row 56, "Left out", Reason "Row 5 was kept,
so this row is left out.", no "Put back"; under Resolve "see row 5" (its dialog has no Keep button) and "Type a new
SKU". One row turned Left out and the toast says 1.

**Undo** (the button reads "Undo: Row kept, 1 other row left out"): "Undone: Row kept, 1 other row left out"; 59, 119,
178; "Import 119, skip 59"; row 5 asks again with "see row 56". **Redo**: "Redone: Row kept, 1 other row left out";
57, 120, Left out 1, 178; row 5 "Kept", row 56 "Left out" with the same sentence.

**Keep the later row** (row 31, "see row 82", "Keep row 82"): "Row kept, 1 other row left out"; row 82 "Kept"; row 31
"Left out", "Row 82 was kept, so this row is left out.", no "Put back".

**A row the person leaves out.** Row 6, "Leave out": toast "1 row left out"; Left out view: row 6 "Left out", Reason
"You left this row out.", "Put back". Its rival, row 133, turned "Ready" with no word. Counts 55, 121, 2, 178.

**The kept row left out, then put back.** Row 82 "Leave out": row 82 "Left out", "You left this row out."; row 31
"Ready". "Put back" on row 82: toast "Row put back"; row 82 "Kept", row 31 "Left out" with "Row 82 was kept, so this
row is left out." again. Counts 53, 123, 2, 178 before and after.

**A SKU typed on a rival that was left out.** Left out view, row 56, "Type a new SKU": the field opens holding
"WW-ER70S-08", unselected, so "CD-125-25" typed went after it. Toast "Value changed"; row 56 "Edited" in Ready; row 5
still "Kept"; "Needs a decision 55, Ready 122, Left out 1, All 178".

Every set of counts adds up to 178. Console: no error, no warning (4 messages). Server log: one "NotSignedIn" before
the session and one "[vite] (client) [Unhandled error] Error: ResizeObserver loop completed with undelivered
notifications." during the keeps.

| # | Harm | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | Another row changes without a word | Row 6 "Leave out"; or "Put back" on kept row 82 | The message names the rival that changed | "1 row left out" while row 133 turns "Ready"; "Row put back" while row 31 turns from "Ready" to "Left out". As finding 4 of the pass on 29aa32a5 |
| 2 | A typed SKU is added to the old one | Row 56, "Type a new SKU", type without selecting | The old value selected, so typing replaces it | The field holds "WW-ER70S-08" with the caret after it; the typed text is appended. Not known to be new |
| 3 | A kept row with nothing left out still reads "Kept" | Keep row 5, type a new SKU on row 56 | The person's call: "Kept" or plain "Ready" | Row 5 "Kept", row 56 "Edited", nothing left out for row 5 |
| 4 | An unhandled error in the dev server's log | Keep, Undo, Redo | None | "ResizeObserver loop completed with undelivered notifications." once; nothing on screen went wrong (as before) |

No defect was seen in the fix itself, on the symmetric case.

Not tested: the asymmetric case and a row with two rivals (not in the gallery's rows; no fixture was made); the
import's own Review step; the group's "Leave out 8"; the other gallery states and the jobs review beyond reading their
rows in code; dark theme, 390 wide, keyboard only and the step 6 measurements (a check of one fix, not a pass).

Screenshots (`.scratch/shots/` of this worktree): `32b89f82-01-gallery-kept-1440.png` (Same SKU group after Keep row
5), `32b89f82-02-gallery-left-out-1440.png` (the Left out view with both reasons; worth keeping).

## 2026-11-29: a kept row reads Kept only while a row is left out for it (commit a2885948, the change is c81c65d8)

Worktree `alchemy-domain-uptake` at a2885948, with another agent's uncommitted edits to `packages/catalog/model` in
the tree (`ReviewFold.rules.ts` and two new files); the server compiled at the first try. Its own dev server on port
5184 (stopped afterwards), on a fresh local database (the one found there was set aside as
`apps/inventory/.wrangler/state.before-qa-a2885948`), the qa browser at 1440 × 900. Nothing was confirmed, so nothing
was stored as items. The view All was read after each press.

**The review gallery** (`/gallery/review`, 178 fixed rows). Opening: "Needs a decision 59, Ready 119, All 178",
"Import 119, skip 59".

| Press | Message | Kept row | Rival | Counts, button |
| --- | --- | --- | --- | --- |
| Row 5, "row 56", "Keep row 5" | "Row kept, 1 other row left out" | 5: "Kept", "Leave out" | 56: "Left out", "Row 5 was kept, so this row is left out.", "see row 5", "Type a new SKU" | 57 / 120 / Left out 1 / 178, "Import 120, skip 58" |
| Row 56, "Type a new SKU": the field held "WW-ER70S-08" with the caret after it; Ctrl+A, typed "CD-125-25", Enter | "Value changed" | 5: "Ready", no "Kept", "Leave out" | 56: "Edited", SKU "was WW-ER70S-08 now CD-125-25", "Leave out" | 57 / 121 / none / 178, "Import 121, skip 57" |
| Undo ("Undo: Value changed") | | 5: "Kept" | 56: "Left out", the same sentence | 57 / 120 / 1 / 178, "Import 120, skip 58" |
| Redo, then Undo again | | 5: "Ready", then "Kept" | 56: "Edited", then "Left out" | 57 / 121 / none, then 57 / 120 / 1 |
| Row 6, "row 133", "Keep row 6" | "Row kept, 1 other row left out" | 6: "Kept" | 133: "Left out", "Row 6 was kept, so this row is left out.", "see row 6", "Type a new SKU"; no "Leave out", in the view All, in the view Left out and in the "see row 6" dialog | 55 / 121 / 2 / 178, "Import 121, skip 57" |
| Row 6, "Leave out" | "1 row left out" | 6: "Left out", "You left this row out.", "Put back" | 133: "Ready", "Leave out" | 55 / 121 / 2 / 178 |
| Row 133, "Leave out" | "1 row left out" | 6: as before | 133: "Left out", "You left this row out.", "Put back" | 55 / 120 / 3 / 178, "Import 120, skip 58" |
| Row 6, "Put back" | "Row put back" | 6: "Ready", no "Kept" | 133: "Left out", "You left this row out." | 55 / 121 / 2 / 178, "Import 121, skip 57" |
| Row 133, "Put back" | "Row put back" | 6: "Kept" | 133: still "Left out", now "Row 6 was kept, so this row is left out." | 55 / 121 / 2 / 178 |

"Leave out" cannot be pressed on a rival while the keep holds it out, so the person's own leave-out of row 133 was
reached by leaving row 6 out first, then 133, then putting row 6 back. Every set of counts adds up to 178.

**The import's Review step.** Dana Whitfield (admin, Example Works (test)), "Use items_messy.csv". Opening: "200 rows
read"; "Needs a decision 24, Cannot import 21, Ready 155, All 200"; "Import 155, skip 45"; foot "45 won't be imported:
Needs a decision 24, Cannot import 21 · 155 to import: Stock value $40,259,038.27, EA 135,602, ...".

| Press | Message | Row 4 | Row 10 | Counts (Needs / Cannot / Ready / Left out), button |
| --- | --- | --- | --- | --- |
| none | | "SKU clash", "SKU YDR-8742 is also on row 10 with different values. Keep one row, or leave one out." | "SKU clash", the same naming row 4 | 24 / 21 / 155 / none, "Import 155, skip 45" |
| Row 4, "row 10", "Keep row 4" | "Row kept, 1 other row left out" | "Kept", "Leave out" | "Left out", "SKU YDR-8742 is also on row 4 with different values. Row 4 was kept, so this row is left out.", "see row 4", "Type another SKU" | 22 / 21 / 156 / 1, "Import 156, skip 44"; foot "44 won't be imported: Needs a decision 22, Cannot import 21, Left out 1" |
| Row 10, "Type another SKU": the field held "YDR-8742" with the caret after it; Ctrl+A, typed "NLR-0010", Enter | "Value changed" | "Ready", no "Kept", "Leave out" | "Edited", SKU "YDR-8742" struck through, "NLR-0010", "Leave out" | 22 / 21 / 157 / none, "Import 157, skip 43"; stock value $40,284,362.17, EA 138,325 (row 10's 2,723 at 9.30 added) |
| Reload | none | "Ready", no "Kept" | "Edited", "was YDR-8742 now NLR-0010" | 22 / 21 / 157 / none, "Import 157, skip 43"; "Undo: Value changed" still offered |
| Undo | "Undone: Value changed" | "Kept" | "Left out", the sentence naming row 4 | 22 / 21 / 156 / 1, "Import 156, skip 44" |
| Redo | "Redone: Value changed" | "Ready" | "Edited" | 22 / 21 / 157 / none |

Every set adds up to 200. The dialog of "Import 157, skip 43", read and closed with Escape: "Import 157 items?", "43
items won't be imported (Needs a decision 22, Cannot import 21)", "With a value you typed or chose 1, Fixed by a rule
17, Unchanged from the file 139" (157); no "Kept over a row with the same key" line, which agrees with row 4.

Console: no error, no warning (4 messages in the gallery, 12 in the import). Server log: no unhandled error this time.

| # | Harm | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | "Put back" does not put the row back | Gallery: keep row 6, leave row 6 out, leave row 133 out, put row 6 back, then "Put back" on row 133 | Row 133 back in the import, or the message saying it stays out because row 6 is kept | "Row put back"; row 133 still "Left out", its reason changed from "You left this row out." to "Row 6 was kept, so this row is left out."; row 6 turned from "Ready" to "Kept"; counts unchanged at 55 / 121 / 2 |
| 2 | The person cannot leave a rival out themselves while a keep holds it | Keep row 6, look at row 133 | The person's call: a "Leave out" on the rival, or none | No "Leave out" on row 133 in any view; the case is reached only through leaving the kept row out first |
| 3 | A typed SKU is added to the old one | "Type a new SKU" (gallery) or "Type another SKU" (import), type without selecting | The old value selected, so typing replaces it | The field holds the old SKU with the caret after it. As finding 2 of the pass on 32b89f82 |

No defect was seen in the change itself: in both places the kept row read "Kept" while its rival was left out for it,
and "Ready" with no "Kept" once the rival had its own SKU or the person had left the rival out; undo and reload agreed.

Noticed, not chased: in the 1440 screenshot of the import a dark floating pill sits over the foot's totals line and
covers part of "157 to import" (it looks like a development tool, not the app's).

Not tested: Confirm, the Result, what is stored and the three numbers (nothing was confirmed); the other pairs
(31/82, 107/158; 15/89, 43/148, 56/151, 152/193, 171/195); a typed SKU that clashes with a third row; a second
organization, a viewer, a wrong file, the same file twice; dark theme, 390 wide, keyboard only and the step 6
measurements (a check of one change, not a pass); the production build.

Screenshots (in the primary clone's `.scratch/shots/`, where the qa browser writes):
`a2885948-06-import-row4-after-sku-1440.png` (row 4 "Ready", row 10 "Edited"; worth keeping),
`a2885948-05-import-kept-row4-1440.png`, `a2885948-02-gallery-row5-after-sku-1440.png`,
`a2885948-04-gallery-row6-rival-left-out-1440.png`, `a2885948-07-import-after-reload-1440.png`.

## 2026-11-29: kit batch 4 in atoms, Stepper, FileUpload, Tour, ActionBar (commit a4ef110b, branch chore/atoms-batch-4)

Dev server on 5174 from the worktree, fresh database (`bun run db:reset`), the qa agent's own headless browser
(`playwright-qa`) plus a standalone playwright-core script for the hang. `/gallery/kit` is the uncommitted throwaway
page. For comparison, the primary checkout (main, 32365048) ran on 5175 for one page load, then was stopped.

**What I did and read.**

1. Import page (`/`), 1440 × 900: the page shows "Inventory import" and the "Loading who you are" placeholder, then
   the tab stops answering. Every Playwright call to the page times out (30 s, then 30 min). Reproduced three times,
   after a restart and on a fresh database. Paused in the debugger after 4 s: the main thread is 640+ frames deep in
   Effect's `Hash.structure` / `structureKeys` / `hashUnordered`, entered from `MutableHashMap.set` in
   `packages/foundation/ui-system/ui/src/components/stepper.tsx` (the step item's ref callback, `MutableHashMap.set(filed, element, ...)`,
   line 389; `triggerRef` at line 489 does the same), called from React's `commitAttachRef`. The map is keyed by
   `HTMLElement`, and Effect hashes a plain object by walking its keys, so it walks React's `__reactFiber$...`
   expando into the whole fiber tree. A renderer process sat at 94 % CPU for 33 minutes until I ended it.
   Main on 5175: the same page loads in under 1 s and reads "Import 1 Upload 2 3 4". The Stepper part was not
   testable beyond this.
2. FileUpload: lives only on the import page, which never draws. Not testable.
3. Tour (`/gallery/kit`, 1440 × 900): focused "Show me around", Enter: focus on "Close tour" inside the step,
   "First / Step one of three. / 1 / 3", status "tour open: true", ring 28,277 71 × 44 around First (32,281 63 × 36).
   Tab cycles Close tour, Skip tour, Next step, Close tour (Previous is disabled on step 1); Shift+Tab cycles back,
   never leaving the step. Next: "2 / 3", ring 28,409 89 × 44 around Second; Tab now includes Previous step. Next:
   "3 / 3", the button reads Finish, step above Third, ring 28,541. Previous: back to 2; Next: 3; Finish: status
   "tour open: false", focus on "Show me around". Open again: "1 / 3". Close (X), Escape, Skip each close it with
   focus back on "Show me around"; Escape a second time with it closed changes nothing. Reopened after a close at
   step 2, it opens at step 2 (only Finish rewinds to 1; the pre-change code does the same). A click outside the
   step closes it (dismissible by default, as before). Scroll is locked while open (body overflow hidden, wheel does
   nothing) and restored on close, three open/close cycles in a row. `scrollTo(0,120)` with a 420-high window: step
   and ring move up by 120. Moving the target 400 px with no resize: the step follows at once, the ring follows at
   the next resize or scroll (the pre-change code listens to the same two events).
4. ActionBar (`/gallery/kit`): Enter on "Open the bar": status "open: true", bar at the foot (530–910 × 838–884).
   Tab from the opener passes the tour's focus guard span and the react-grab dev overlay, then reaches "Close", then
   "Keep open" (its tabindex turns 0). ArrowRight: Leave out, Export, Keep open (wraps). End: Export, Home: Keep
   open, ArrowLeft from Keep open: Export. Shift+Tab from Leave out: Close; Tab: Leave out (the last focused).
   Enter on Keep open: "Last action: Keep open · open: true"; Enter on Export: "Export", still open; Space on Keep
   open works too. Enter on Leave out: "Last action: Leave out · open: false", bar gone. Escape closes it; Escape
   again does nothing. Enter and a click on the X close it. A click outside leaves it open. At 390 × 844 the bar sits
   8–382 px, nothing past the right edge (`[]`).

Console on `/gallery/kit` over parts 3 and 4: 0 errors, 0 warnings. On `/` nothing is logged: the thread never
returns to log.

Step 6 measures were not run: the review screen never draws.

| # | Harm | Steps | Expected | What happened |
| --- | --- | --- | --- | --- |
| 1 | Blocks the whole import | Sign in (dev), open `/` | The import page, "1 Upload 2 3 4" | The page freezes on "Loading who you are"; the tab never answers again. Main thread stuck in `Hash.structure` from `MutableHashMap.set(filed, element, …)` in `stepper.tsx` (lines 389 and 489), keyed by a DOM element. Main loads the same page in under 1 s. |
| 2 | Low, not from this change | `/gallery/kit`, Tab from the page start or from "Open the bar" | The next control | Two invisible `span[data-tour-focus-guard]` tab stops sit in `<body>` while the tour is closed, because the steps stay mounted in the portal. The pre-change code mounts them the same way. |
| 3 | Low, not from this change | Tour step 3 | The Finish button named Finish | Its accessible name is "Next step" while it reads "Finish". Upstream labelling, unchanged. |
| 4 | Cosmetic, page-only | Tour step at 1440 | "1 / 3" on one line | The counter is 24 px wide in the throwaway footer and wraps to "1 /" over "3". From the gallery page's layout, not the kit. |

Not tested: the whole Stepper (numbers, ticks, `aria-posinset`, clicks, address, Back, keyboard, the `/?import=`
case), the whole FileUpload (click, keyboard, drag-over, drop, .png refusal, two files, same file twice, progress),
step 6 measures, dark theme, and the tour and bar against main side by side (the gallery page exists only in this
worktree; the comparisons above were made against the pre-change source, `git show HEAD~1`).

## 2026-11-29: kit batch 4 again, Stepper and FileUpload after the fix (commit 239ac5df, branch chore/atoms-batch-4)

Fresh database (`bun run db:reset`), dev server on 5174 from the worktree, signed in as Dana Whitfield (admin,
Example Works (test)), the qa agent's own headless browser. The fix is 64179a10 (`stepper.tsx` files steps by value and
triggers by id). Main (0e22a1e0, the same main this branch merged) ran on 5175 from the primary checkout with its
own database for one comparison, read only, then stopped.

**Stepper.**

1. `/` at 1440 × 900: the page draws in under 1 s. The band reads 1 Upload, 2, 3, 4 with three lines between;
   Upload `aria-selected=true`, the other three disabled; `aria-posinset`/`aria-setsize` 1/4, 2/4, 3/4, 4/4. At
   390 × 844: the same four, Upload 16,62, the others 28 × 28 at 121, 225, 330, lines visible, nothing past the
   right edge (`[]`).
2. Dropped items_messy.csv (with items_clean.csv as a second file, see FileUpload): "Reading", "Saving 0 of 200
   rows", then `?import=…&step=review`. Band: Upload and Match show a tick (`data-state=completed`), Review fills
   with 3 (active), Result 4 disabled; positions still 1–4 of 4. At 390 the same, in order.
3. Clicked Upload: `step=upload`, "Import items". Clicked Review: `step=review`. Clicked Match: `step=match`,
   "Match columns". Back: review; Back: upload; Forward: review.
4. Keyboard: from the header's Toggle Sidebar, Tab: breadcrumb "Import", Tab: the Review step (the current one, though
   Match held `tabindex=0` from the earlier click), Tab: "Switch to dark theme". On Review: ArrowRight stays on Review
   (Result disabled, no wrap); ArrowLeft: Match, `step=match`; ArrowLeft: Upload, `step=upload`; ArrowLeft: stays; End:
   Review (the last step that can be opened); Home: Upload; End: Review. Shift+Tab: "Import" link; Tab: back on
   Review. Focus ring seen on Review (green ring, screenshot at 1440).
5. Confirm with nothing answered: "Import 155, skip 45", the dialog "Import 155 items? 45 items won't be imported
   (Needs a decision 24, Cannot import 21)", "Import 155 items". Result: `step=result`, "Imported items_messy.csv",
   Not imported 45, Imported 155, Already there 0, All 200. Band: three ticks, Result 4 active, posinset 1–4 of 4.
   **Three numbers: 200 rows in the file, 155 imported on the result, 155 stored** (Items reads "155 items";
   `GET /api/v1/items` returns 155).
6. `/?import=<that id>` with no step: the Result step shows (Result selected). The address stays
   `?import=<id>`, with no `&step=result`, on 4 of 4 loads. Main does the same with one of its own confirmed imports
   (`?import=75e81a67…`: Result shown, address unchanged). The one load where the address gained `&step=result` was
   while the session cookie was briefly not this server's (401 on the import, from signing in on 5175 in the same
   browser): the band started on Review and moved.

Step 6 measures on the review at 1440 (not part of this change): page does not scroll `true`; filled buttons
`["Accept for the 2 ticked"]`; words 88, sentences 0; data rows wholly in view 2 (the SKU group shows 2 rows); table
does not scroll sideways `true`. At 390: edges `[]`.

**FileUpload** (`/`, first step).

1. Clicks on the dropzone away from "Choose file" (top-left corner, bottom-right corner), on "Choose file", Enter on
   the focused dropzone, Space on it, Enter again: six file-chooser events for six actions, one each.
2. Drag-over (dragenter + dragover with a .csv): `data-dragging` set, the border turns to the primary colour;
   dragleave: removed.
3. Dropped an 8 × 8 .png: "The file was not read" / "\"picture.png\" is not a spreadsheet. Choose a .csv or .xlsx
   file." `aria-invalid=true`, border `oklch(0.47 0.19 27)` (red) at 1.1 s; at 2.6 s `aria-invalid=false` and
   the border back to normal. The message stays.
4. Dropped items_messy.csv and items_clean.csv together: the first was read and saved (200 rows, review); the second
   was left out without a word. The kit's "Maximum 1 files allowed" reaches the page's `onFileReject`, but the
   `onAccept` that follows clears the message. The pre-change kit calls the two in the same order.
5. Same file twice: chose items_clean.csv, went back to Upload, chose it again, and once more: three imports, each to
   its own review (`c282da67…`, `e8387c3c…`, `753e081b…`); the input's value is "" between.
6. "Use items_messy.csv": "Rows of the file", then "Review items_messy.csv 200 rows read".

**Tour and ActionBar** (`/gallery/kit`) re-check: Enter on "Show me around" opens "1 / 3" with focus on Close tour;
Next: "2 / 3"; Escape: "tour open: false", focus on "Show me around". Enter on "Open the bar": "open: true"; Enter
on Export: "Last action: Export · open: true"; Escape: "open: false".

Console over the whole pass: 0 warnings; 2 errors, both `401 (Unauthorized)` on `/api/v1/imports/<id>` and
`/table`, from my own sign-in on the main server in the same browser (cookies are shared across localhost ports),
not from the app.

| # | Harm | Steps | Expected | What happened |
| --- | --- | --- | --- | --- |
| 1 | Low, same on main | Drop two .csv files at once on the dropzone | The first is used and the person is told the second was not | The first is used; nothing says the second was left out (the "Maximum 1 files allowed" rejection is cleared by the accept that follows). |
| 2 | Brief not met, same on main | Open `/?import=<confirmed id>` with no step | The Result step, and the address gains `&step=result` | The Result step shows; the address keeps no step (4 of 4 loads; main the same). |

Not tested: a real OS drag (drag events were dispatched in the page), dark theme, the stepper with a Match step
that needs answers (both files matched every column), a viewer's account, and the Tour and ActionBar in full again
(only opened and closed).

## 2026-11-29: the atoms goal's last pass, the end checklist and the kit refs (commit 4ac6f6be, branch chore/atoms-batch-4)

Commit 4ac6f6be plus the uncommitted dev page `/gallery/kit` (`KitGallery.screen.tsx`, `App.component.tsx`). Fresh
database (`bun run db:reset`, 36 migrations), dev server on 5174 from the worktree, then stopped. The qa agent's own
headless browser, signed in as Dana Whitfield (admin, Example Works (test)). AI is off in dev ("AI suggestions are
off: no AI key is set."). Main was not run.

**A. The end checklist**

1. `/` at 1440 × 900: the band reads Upload 1 (selected), 2, 3, 4 disabled. Console: 0 errors, 0 warnings.
2. "Use items_messy.csv": `step=review` within 1 s. "200 rows read · 20 values fixed for you"; Needs a decision 24,
   Cannot import 21, Ready 155, All 200; problems SKU 2, Category 3, Cost 2, Number 2, Vendors 2, True or false 1,
   Date 3, Discontinued 2, SKU clash 7 (24); "Import 155, skip 45".
3. Undo, redo, refresh: "Accept for the 2 ticked" (SKU): SKU done, SKU clash 9 left, status "2 fixes accepted",
   Undo "Undo: 2 fixes accepted", Redo `aria-disabled`. Undo (button): SKU 2 left, SKU clash 7, "Undone: 2 fixes
   accepted". Redo (Ctrl+Shift+Z): SKU done, SKU clash 9, "Redone: 2 fixes accepted". Reload: SKU gone from the list,
   SKU clash 9 left, Undo still offered. Undo after the reload: back to SKU 2, SKU clash 7. Counts 24/21/155/200
   throughout.
4. Confirm with nothing answered: "Import 155 items? 45 items won't be imported (Needs a decision 24, Cannot import
   21)… Fixed by a rule 17, Unchanged from the file 138", "Import 155 items". Result: "Imported items_messy.csv … 20
   values fixed for you in 17 rows"; Not imported 45, Imported 155, Already there 0, All 200. **Three numbers: 200 in
   the file, 155 on the result, 155 stored** (Items "155 items"; `GET /api/v1/items` 155). Band after Confirm: three
   ticks, Result 4 active, posinset 1–4 of 4; Tab from the breadcrumb lands on Result; ArrowLeft: Upload
   (`step=upload`), ArrowRight: Result, Home: Upload, End: Result.
5. Items: "155 items", Page 1 of 8. Next: `?page=2`, Page 2 of 8; Last: Page 8 of 8, 15 rows (7 × 20 + 15 = 155);
   First: Page 1. Search "brass": `?search=brass`, "17 of 155 items, best matches first", Brass rows first.
6. Edit with a failed save, two ways (Playwright `page.route` on `PUT /api/v1/items/<id>`):
   - Network: every PUT aborted after 1.5 s. Brass Washer M6, Qty on hand 2455 → 2500: the row read 2,500 BX at
     141 ms, three PUTs were sent, and at 6,154 ms it read 2,455 BX again with the toast "The server could not be
     reached / Brass Washer M6 was not saved. Check the connection and try again. Nothing was lost on this page. /
     Edit again". "Edit again" reopened the editor holding 2600. Route removed, Save: 2,600 BX, the API 2600.
   - Server refusal: the UI's PUT forwarded to the server with `quantityOnHand: -5` (route rewrote the body; the server
     answered 400 "Expected a value greater than or equal to 0"). Brass Tool Cart 364 → 77: 77 EA at 194 ms, 364 EA at
     369 ms, toast "This was not accepted / Brass Tool Cart was not saved. Quantity on hand was not accepted. Check it
     and try again. / Edit again". The API kept 364. (One direct PUT of mine, refused with 400 for a missing
     `lotTracked`, changed nothing.)
7. Assistant, AI off: "Only components" → "Answered by Rules / No AI key is set, so the rules answered. / Applied
   changes … Filtered: Category is components", `&category=components`, "5 of 155 items". "most expensive first" →
   "The rules could not read “most expensive first”." and the list of phrases it reads. Its Undo: "Undone … Removed",
   back to 17 of 155. Escape: focus back on "Ask the table assistant".
8. Take-back from the Result step: "Take back this import? This removes the 154 items that items_messy.csv created.
   It keeps the item someone changed since: AAT-7076 Brass Washer M6, changed by Dana Whitfield…" (Brass Tool Cart,
   whose save failed, is not named). "Take back 154 items": "Took back items_messy.csv … removed 154 items"; Taken back
   154, Not imported 45, Imported 1, All 200; the API holds 1 item (AAT-7076, 2600).
9. "Review again": Needs a decision 24, Cannot import 21, Ready 154, Already there 1, All 200; "Import 154, skip 46";
   the dialog "Import 154 items? 46 items won't be imported (Needs a decision 24, Cannot import 21, Already there 1)".
   Result: "40 values fixed for you in 17 rows"; "Then: Imported 154 items"; Not imported 45, **Imported 155, Already
   there 0**, All 200; stored 155. See finding 1.
10. People: "Example Works (test) · 3 people", Dana (you), Marcus, Priya, each with the three role words. Activity:
    Decisions 40, Events 6, Imports 1; Events read Uploaded a file, Imported (155), Edited an item (AAT-7076), Took
    back (154, kept 1), Reopened, Imported (154).
11. Sign out from the user menu: the sign-in page with the five test accounts. Signed in by the form as
    priya@example-works.test: "Importing needs an editor … you are a viewer"; Items 155 with no edit buttons. Switched
    to Elena (Sample Supply Co.): "0 items", the API 0. Back to Dana.
12. Phone, 390 × 844: Items as cards, "155 items", edges `[]`, page width 390. The 50,000-row review: page does not
    scroll `true`, edges `[]`, filled `["Type the SKU"]`, band ticks, 3 Review, 4.
13. Dark theme (header toggle): body `rgb(9, 9, 11)` on `rgb(250, 250, 250)`; the Result and Items at 1440 read well,
    pills and the filled button legible.
14. 50,000 rows: a 16.8 MB file was refused ("\"items_50k.csv\" is 16.0 MB, and files over 10.0 MB cannot be read
    here."), so the file was made again with the sample's 16 headings, Vendors, Description and Internal Notes left
    empty (6.9 MB). Reading "50,001 of 50,001 rows", Saving 0 → 48,500 of 50,000 in 35 s, the review at 60 s. Every
    SKU was BIG-000000 style (my generator's fault), so all 50,000 are Cannot import; the region holds 50,000 rows,
    23 drawn at a time. Wheel scrolling 150 × 1200 px down (to row ~5,000) and back: 30 checks, 0 with a gap in the
    rows; 22 frames a second on average while scrolling (p95 117 ms, worst 267 ms; 60 at rest, headless software
    rendering). Jumps to 25 %, 50 %, 99.9 %, the end and the top: rows drawn within two frames, no gap; the end shows
    rows 49,992–50,001.
15. Console over the pass: 0 warnings; 11 errors, all mine (9 aborted PUTs of the network test, 2 × 400). No React
    warning of any kind.

Step 6 values, the review of items_messy.csv just opened at 1440: page does not scroll `true`; filled
`["Accept for the 2 ticked"]`; words 88, sentences 0; data rows wholly in view 2 (the SKU group holds 2); table does
not scroll sideways `true`. At 390 (the 50,000-row review): does not scroll `true`, edges `[]`; Items at 390: edges `[]`.

**B. The refs that changed**

1. Faceted list (Items, Category): opens with focus in its search, components highlighted (`data-selected` and
   `aria-activedescendant` agree). Typed "s": supplies, components, finished-goods, raw-materials; ArrowDown ×3,
   ArrowUp, End, Home: the highlight and the active descendant moved together every time (components,
   finished-goods, raw-materials, finished-goods, raw-materials, supplies). "pack" + Enter: `&category=packaging`,
   "28 of 155 items", trigger "Category packaging". UoM: ArrowDown ×2 highlights KG 20, click: `?uom=KG`, "20 of 155
   items", the list stays open; Escape: focus on the trigger "UoM KG". Facet counts 29+26+28+35+37 = 155.
2. Sort menu: SKU asc; Add sort twice: `sort=sku.asc,name.asc,category.asc`. Dragged Category's handle to the top
   (mouse, 12 steps): rows slid by 44 px each, dropped Category, SKU, Name, `sort=category.asc,sku.asc,name.asc`, the
   menu stayed open. Dragged Name above SKU while recording every frame: 96 frames, three rows in every frame, the
   drop settles from 280 → 267 px with no jump; `sort=category.asc,name.asc,sku.asc`, the table starts Aluminum
   Spring (components). Escape: focus on "Sort 3".
3. Calendar: not reachable on any screen. Items' Filter offers Name, SKU, Category, UoM, Unit cost, Qty on hand,
   Active, Lot tracked (no date); the editor's dates are the browser's date inputs; `/gallery/grid` has no date
   column. Not tested.
4. Step band: clicks Match (`step=match`, "Match columns"), Upload ("Import items"), Review; keys from Review:
   ArrowLeft Match, ArrowLeft Upload, ArrowRight Match, End Review; positions 1–4 of 4. After Confirm, see A.4.
5. `/gallery/grid`: click r1.text (focus on it, nothing selected); shift-click r3.number: r1–r3 × text, number
   selected, focus stays on r1.text. ArrowDown: r2.text, r3.text. Range r1.text–r2.number, Delete: those four read
   `""`/`null`; Ctrl+Z: "ab"/12 back; Ctrl+Shift+Z: emptied again; Ctrl+Z: back. Long text r4.long, typed "xyz": the
   editor opened holding "abxyz"; Escape: stored "abxyz" (the grid-keys script names this "as published": the popover
   closes and saves). Number r5.number, typed 345, Enter: `number "345"`, focus on r6.number. Ctrl+F: nothing opens;
   the page does not turn search on (`enableSearch` absent), and no screen uses the grid, so the grid's search was
   not tested.
6. `bun run --cwd apps/inventory grid:keys` (server stopped first): "grid:keys OK every editor stored what was typed
   (96 cases)".
7. `/gallery/kit` Tour: Enter on "Show me around": "1 / 3", focus on Close tour, "tour open: true". Next "2 / 3", Next
   "3 / 3 … Finish", Previous "2 / 3", Next, Finish: closed, focus on "Show me around", "tour open: false". Reopen,
   Next, Escape: closed, focus on "Show me around". ActionBar: open, focus the first item: Keep open, ArrowRight Leave
   out, Export, Keep open (wraps), ArrowLeft Export, Home Keep open, End Export; tabindex roves (Export 0, others -1);
   Shift+Tab: Close; Tab: Export (the last focused); Enter: "Last action: Export"; Escape: "open: false", the bar
   gone.

| # | Harm | Steps | Expected | What happened |
| --- | --- | --- | --- | --- |
| 1 | Medium, not compared with main | Confirm items_messy.csv with nothing answered; on Items change AAT-7076; Take back (keeps AAT-7076); Review again; Confirm "Import 154 items" | The result says what this confirm did, as the dialog promised: Imported 154, Already there 1 | The result reads "Not imported 45, Imported 155, Already there 0, All 200" while its own history says "Then: Imported 154 items"; 155 are stored (154 new + the kept one). |
| 2 | Medium, not compared with main | Same steps as 1 | "20 values fixed for you", as the review said | The result reads "40 values fixed for you in 17 rows" and Activity "Decisions 40": the 20 rule fixes are counted again by the second confirm. |
| 3 | Low | Upload a 50,000-row file | Numbers written one way | "50000 rows read · 5000 values fixed for you" and "50000 won't be imported: Cannot import 50000" beside "Cannot import 50,000" and "5,000 auto-fixed"; at 390 "Decision 1 of 50000". |
| 4 | Low | The 50,000-row review at 390 | The card counter uses the set's word | "Decision 1 of 50000" while "Needs a decision 0": every card is a Cannot import row. |
| 5 | Low | Upload the 50,000-row file | "Reading 50,000 rows" | "Reading 50,001 of 50,001 rows", then "Saving 0 of 50,000 rows". |
| 6 | Low | The 50,000-row review at 1440, row 29083 (a name trimmed by a rule) | The name readable | The name cell reads "“.. 29081 ✓ Why?": the name is cut to its quote mark and number (screenshot `atoms-final-04-50k-deep-1440.png`). |
| 7 | Low, kit page only, as upstream | `/gallery/kit`, Tab from the top of the page | Tab goes to the first control | Two invisible `data-tour-focus-guard` spans (tabindex 0) are in the body whenever the Tour is mounted, open or not; the first and last Tab stops show nothing. Main's tour calls `useFocusGuards` the same way; the Tour is not on any app screen. |
| 8 | Low, kit page only | `/gallery/kit`: open the ActionBar, focus an item, Escape | Focus back on "Open the bar" | The bar closes and focus falls to the body. |

Not tested: the calendar (no screen draws it), the data grid's search (no screen turns it on), a saving mark during
the 6 s network failure (I read only the cell and the toasts), a 50,000-row file with valid rows and its Confirm, a
real OS drag, the Match step with questions, comparing findings 1–2 with main, and answering every question before
Confirm (the three numbers were read once, with nothing answered, and once after a take-back).

Not from this branch (it changes only the kit, the ref law, their ledgers and documents): findings 1 to 6 of the pass
above come from the import's server counts and the review's words, which `main` holds the same. Findings 1 and 2 (a
second Confirm after a take-back reads "Imported 155" and "40 values fixed" where its dialog said 154 and the review
20) are left for Benjamin. The calendar, which no screen draws, was then driven on the throwaway page: from 11/10,
ArrowRight 11/11, ArrowDown 11/18, PageDown 12/18 in a newly drawn December, Shift+PageUp 12/18/2025; no console
error or warning.

## 2026-11-29, laws/effect-collections at d560e469 (dev server, http://localhost:5174, AI off)

Tested as Dana Whitfield (admin, Example Works (test)), signed in by the development auto sign-in, in the qa agent's
own headless browser (playwright-qa). Scope: the UI kit's move from native Map/Set to Effect collections (file upload,
stepper, data grid, data table sort and faceted filter). Console over the whole pass: 50 messages, 0 errors, 0 warnings.

**What I did and read.**

- Upload: "Use items_messy.csv" opened the review directly ("200 rows read · 20 values fixed for you"). The upload's
  file input is single (`maxFiles={1}`); setting two files on it is refused by the browser. Dropping items_clean.csv
  and items_messy.csv together on the drop zone: only items_clean.csv was listed ("Reading", Cancel), then its review
  opened ("25 rows read"); the second file was dropped with no message seen afterwards.
- Stepper: on the review, Upload and Match read completed, Review active (aria-current=step), Result disabled.
  Clicking Match went to step=match (Upload completed, Match active, Review inactive); "Review 200 rows" back to
  review. Keyboard from Review: ArrowLeft to Match, ArrowLeft to Upload, ArrowRight to Match, ArrowRight to Review;
  the URL and states followed each press. After "Import 155 items": Upload, Match, Review completed, Result active.
  Tab from the page start reaches the Review tab.
- Data grid (/gallery/grid, the only grid): typed xy in r1 Text, 34 in r2 Number, qq in r1 "Text, own cell"; each
  read back on screen and in the stored list (r1.text "xy", r2.number "34", r1.textShown "qq", shown "qq (shown)").
  Ctrl+Z twice undid qq then 34 in that order; Ctrl+Shift+Z twice redid 34 then qq. Ctrl+C on r1 Text put "xy" on
  the clipboard; a shift-selected r1 Text..r2 Number range copied "xy\t12\nab\t34". Right-click on a range offered
  Copy / Cut / Clear; Clear emptied 4 cells (toast "4 cells cleared"), Ctrl+Z brought all four back; Delete on r4 Text
  emptied it, Ctrl+Z restored "ab". Five edits on three cells in turn each landed in its own cell.
- Review region (import review, items_clean.csv): search "Poly" listed rows 3, 11, 22 in row order; Leave out on
  row 2 read Ready 24, Left out 1, All 25, button "Import 24, skip 1"; Undo back to Ready 25, "Import 25 items"; Redo
  and Undo again followed.
- Items, after confirming items_messy.csv (three numbers: file 200; result Imported 155, Not imported 45, Already
  there 0, All 200; Items page "155 items"): the sort menu listed "SKU Asc"; Add sort gave "Name Asc"; changed to
  Category Asc and Unit cost Desc. The field pickers list column names in column order (Category, UoM, Unit cost,
  Qty on hand, Reorder point, First received, Added). URL `sort=category.asc,unitCost.desc`. All 155 rows across 8
  pages follow the sort (0 out of order). Category facet listed components 29, finished-goods 26, packaging 28,
  raw-materials 35, supplies 37; picking supplies then packaging: button "Category supplies packaging", "65 of 155
  items", Filter menu "Category has any of supplies packaging". After a reload, the URL, "Sort 2", the sort menu, the
  facet's choices, the count and the first three rows were the same.

**Step 6 measures**: not run on this pass (scoped to the collections change).

| # | Finding | Steps | Expected | What happened |
| --- | --- | --- | --- | --- |
| 1 | A second file dropped together with a first is discarded without a word (low; may predate this branch, not compared with main) | Upload step, drop items_clean.csv and items_messy.csv at once | The person is told only one file is taken | items_clean.csv read and reviewed; nothing said about items_messy.csv in the following 3 s |
| 2 | Vendor text in the sort and filter menus reads like a developer wrote it (low; unchanged by this branch) | Items, Sort / Filter | Plain words or none | "Modify sorting to organize your rows.", "Modify filters to refine your rows." |

No defect found in the risks named for this change (order, two things taken as one).

**Not tested**: the upload's list of several files (the app allows one file, so it cannot be reached); two files of
the same name and size; the grid's paste, search (Ctrl+F, next/previous) and row deletion (the gallery turns off
paste and search and offers no row delete); the dark theme, a narrow window and the step 6 measures; viewer and second
organization; comparison with main.

## 2026-11-29: failures-said step 3, missing code chunks and a moved file (commit 34ef5f90, branch failures-said/crash-records)

Dev server http://localhost:5174 (started by the main agent), own headless browser (`playwright-qa`), 1440 × 900
unless said, signed in as Dana Whitfield, Admin, Example Works (test). Failures were forced with Playwright routes
that abort the request; nothing stored was edited by hand.

**What I did and read**

| Step | What I did | What I read | Against the expectation |
| --- | --- | --- | --- |
| 1 Items chunk | Fresh load of `/`, route aborting `**/catalog/web/src/ItemsPage.screen.tsx*`, clicked Items | In the page, role alert: "A newer version is out" / "Reload to carry on." / button "Reload". A marker set on `window` was still there 8 s later: the page did not reload by itself. | Pass |
| 1 rest of app | With the alert up, clicked Import, pressed "Use items_messy.csv" | Review opened: "200 rows read · 20 values fixed for you", Needs a decision 24, Cannot import 21, Ready 155, All 200, "Import 155, skip 45" | Pass |
| 1 recover | Clicked Items again (still blocked: same alert), removed the route, pressed Reload | Page reloaded (marker gone), Items: "0 items", "No items yet. Import a file to create them." | Pass |
| 2 reader worker | Fresh load, route aborting `**/reader.worker*`, "Use items_messy.csv" | Alert at 0.5 s, still at 10 s: "A newer version is out" / "Reload to carry on." / Reload. Above it a new card: "items_messy.csv" / "Stopped before it was saved. Continue reads it again from this browser." / "Start again" / filled "Continue". Pressing that Continue: nothing changed, alert stays. Route off, Reload, then Continue on the card: the review opened (200 rows). | Pass, with finding 1 |
| 2 csv reader | Fresh load, route aborting `**/spreadsheet/csv.ts*`, "Use items_messy.csv" | Same alert and the same "Stopped before it was saved" card | Pass, with finding 1 |
| 2 console | Read the console after each | Items: one browser line "Failed to load resource: net::ERR_FAILED" plus one app record "WARN (#56): A screen's code did not load: the page is older than the server ChunkNotLoaded" with cause "TypeError: Failed to fetch dynamically imported module: …/ItemsPage.screen.tsx". Worker: one record per attempt (two: the click and the Continue), "WARN (#55): The reader's code did not load: the page is older than the server", cause "Error: The reader's code did not load"; no browser network line. csv: one record, same title, cause "TypeError: Failed to fetch dynamically imported module: …/spreadsheet/csv.ts". | One record each: pass; worker cause: finding 2 |
| 3 moved file | Try 1: `.scratch/qa/moved-small.csv` (header and 4 rows of the sample) set on the file input while a loop changed its modified time every 10 ms for 20 s. Try 2: chose `moved-try2.csv` while the worker was blocked (card "Stopped before it was saved"), deleted the file from disk, removed the route, pressed Continue on the card without reloading. | Both reached the review: "4 rows read", Ready 4, "Import 4 items". The browser read a copy, not the file on disk. | Not reproduced |
| 4 normal path | No routes, fresh load, "Use items_messy.csv"; then Items, Activity, People | Review as in step 1 (24 + 21 + 155 = 200; 24 + 21 = 45 skipped). Items: "0 items". Activity: "Decisions 0", "Events 4", "Imports 0", four rows "Uploaded a file", e.g. "items_messy.csv: 200 rows staged, nothing imported yet". People: "Example Works (test) · 3 people" (Dana Whitfield (you), Marcus Oyelaran, Priya Raman). | Pass |
| 5 console | Whole session | Besides the forced failures above: `[vite]` debug lines, the React DevTools note and the React Grab banner only. No other error or warning. The normal path logged nothing. | Pass |
| extra | Items blocked at 390 × 844; keyboard | Alert readable, no element past the right edge (`[]`). Reload reached in 4 Tabs from the top, focus ring visible (green outline). The card's borders touch both window edges at 390. | Pass, finding 4 |

Step 6 measures were not run: this pass looked at failure states, not the review screen's layout.

**Findings, most harmful first**

| # | Finding | Steps | Expected | What happened |
| --- | --- | --- | --- | --- |
| 1 | When the reader's code is missing, the page offers two next steps that disagree, and the prominent one is a dead end | Fresh load, abort `**/reader.worker*` (or `**/spreadsheet/csv.ts*`), Import, "Use items_messy.csv" | One message saying what to do: Reload, placed where the upload is | Top of the page: card "Stopped before it was saved. Continue reads it again from this browser." with the filled "Continue" button. The alert "A newer version is out / Reload to carry on." with an outline "Reload" sits at the foot of the page, under the sample links (y ≈ 630 to 735 at 1440 × 900). Pressing the filled Continue repeats the failure: nothing on screen changes and a second log record is written. |
| 2 | The log record for a missing reader worker does not say what failed | As 1 with `**/reader.worker*`, read the console | A cause naming the file or the browser's error, as the csv and Items records do | Cause is "Error: The reader's code did not load", the title again; no URL, no browser error, and the browser printed no network line for the worker either. |
| 3 | The log states a guess as fact | Any of the three forced failures | The record says the code did not load and gives the cause | Each record reads "…did not load: the page is older than the server", though here no new version existed (a network abort). Someone reading the log after a network fault is pointed at deploys. Also printed at console level LOG (text "WARN"), so a warnings-and-errors console filter hides it. |
| 4 | At 390 the alert has no side gutter | Items blocked, 390 × 844 | 16 px gutter (phone.md) | The alert card's left and right borders sit on the window edges (0 and 390). |

**Not tested**: a real moved or changed file (not reproduced in the headless browser: Playwright hands the page a
copy, so changing or deleting the file on disk did not affect the read; the words "The file was not read" / "The file
was moved or changed, choose it again." were not seen on screen); a production build (`bun run preview`) with real
hashed chunks; the reader crashing (as opposed to not loading); the dark theme (emulating a dark colour scheme did not
switch the app's theme; the toggle was not pressed); viewer and second organization; the step 6 measures; Confirm and
the result step. The browser tool wrote its console log to the primary clone's `.scratch/playwright-qa/`
(git-ignored).

## 2026-11-29: failures-said step 3, re-check of findings 1, 3 and 4 (34ef5f90 plus uncommitted edits, hot-reloaded)

Same server, own headless browser, fresh page loads, Dana Whitfield, Admin.

| Finding | What I did | What I read | Result |
| --- | --- | --- | --- |
| 1 | 1440 × 900, aborted `**/reader.worker*`, pressed "Use items_messy.csv" | Under "Import items / .csv or .xlsx", the alert "A newer version is out" / "Reload to carry on." / "Reload" at x 548 to 1148, y 130 to 237. No "Stopped before it was saved" card (count 0). Buttons visible in the page: "Toggle Sidebar", the step markers 1 to 4, the theme toggle (icon), "Reload" (outline), "Choose file" (outline), "Use items_messy.csv" (outline), "Use items_clean.csv" (outline); no filled button. Then removed the block and pressed Reload: the card "items_messy.csv / Stopped before it was saved. Continue reads it again from this browser." with "Start again" and "Continue" came back at the top; Continue opened the review ("200 rows read · 20 values fixed for you", Needs a decision 24, Cannot import 21, Ready 155, All 200). | Pass |
| 3 | Read the console after the worker failure and two Items failures | "WARN (#58): The reader's code did not load ChunkNotLoaded", "WARN (#47): A screen's code did not load ChunkNotLoaded" (twice). "older than" appears 0 times in the log. | Pass |
| 4 | Aborted `**/catalog/web/src/ItemsPage.screen.tsx*`, clicked Items at 390 × 844 and at 1440 × 900 | 390: alert x 16 to 374, 16 px on each side, nothing past the right edge. 1440: alert x 292 to 1404 (36 px from the main area's left edge and from the window's right), y 84 to 191, one line of title, one of sentence, Reload beneath; reads as a quiet card at the top of an empty page. | Pass |

Also seen: while the reader alert shows, the list of earlier saved imports (five, each with "Remove" and "Continue")
is hidden too, though those open from the server without the reader. Finding 2 is unchanged: the worker record's cause
is still "Error: The reader's code did not load".

## 2026-11-29: failures-said step 4, refusal lines and the cause of NotSignedIn (commit 9c6bb03d, branch failures-said/reporting-declared)

Dev server http://localhost:5174, own headless browser (playwright-qa), 1440-wide default window. Server log read from
`.scratch-dev.log`. Each refusal also writes the ordinary `Sent HTTP response` access line every request writes.

- **409**: as Dana (Admin), People, set "Role of Dana Whitfield" to "Editor: can import". Toast: "That did not work /
  Dana Whitfield's role was not changed. Dana Whitfield is the only admin of Example Works (test). Make someone else an
  admin first." The select went back to Admin. Log: `WARN ... Refused POST /api/v1/people/mem_dana/role: LastAdmin`,
  `actor.id: mem_dana`, `actor.role: admin`, `organization.id: org_prairie`, `error.kind: failure`,
  `error.type: @beep/inventory/access/contract/People/People/LastAdmin`. No stack, no reason, no name.
- **403**: Priya (Viewer) sees no write control on People or Import ("Importing needs an editor"), so the request was
  sent by `fetch` from her page: `POST /api/v1/people/mem_marcus/role {"role":"editor"}` (Marcus's current role) gave
  403. Log: `INFO ... Refused POST /api/v1/people/mem_marcus/role: Forbidden`, `actor.id: mem_priya`, `actor.role:
  viewer`, `organization.id: org_prairie`, `error.type: @inventory/kernel/Forbidden`. No stack.
- **"another member"**: switching account in the user menu of a second tab makes the first tab follow at once (storage
  event), so the case is reached only by signing in with `fetch('/api/auth/sign-in/email')` from tab 2. Two tries
  (tab 1 showed Priya, pressed Items; then showed Dana, pressed Activity): the server logged `Refused GET
  /api/v1/items/page: NotSignedIn`, `app.not_signed_in.cause: another member` (and items/facets, imports/changes,
  activity), then the tab reloaded itself to `/` within about 60 ms as the cookie's member. "We could not tell who you
  are" was not seen on screen (a MutationObserver on toasts and alerts caught nothing).
- **"no session"**: `fetch('/api/auth/sign-out')` from tab 2, then Items in tab 1: `app.not_signed_in.cause: no
  session` logged twice; the tab reloaded and development signed in as Dana by itself. No words seen.
- **Upload from a stale page**: tab 1 showed Dana (Admin), the cookie was Priya's; "Use items_clean.csv" sent `POST
  /api/v1/imports/uploads` with no `x-page-member` header; the server judged it as Priya: `Refused POST
  /api/v1/imports/uploads: Forbidden`, `actor.id: mem_priya`. Toast under Dana's name: "The file was not saved / You
  are a viewer in Example Works (test). This needs the editor role: ask an admin there."
- **Sample**: as Dana, "Use items_messy.csv" reached Review: "200 rows read · 20 values fixed for you"; Needs a decision
  24, Cannot import 21, Ready 155, All 200 (24 + 21 + 155 = 200); button "Import 155, skip 45". Items "0 items",
  Activity one line "Uploaded a file ... 200 rows staged, nothing imported yet", People 3 people. No console error or
  warning as Dana. As Priya's page, Items logged `WARN useDataTable: the config has no matching column for "edit"`.

| # | Finding | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | The upload request carries no `x-page-member`, so it is judged as whoever the cookie names | Tab 1 Dana, tab 2 signs in as Priya by fetch, tab 1 presses "Use items_clean.csv" | 401 "another member" | 403 as Priya; with an editor's cookie the file would be saved as that editor from Dana's screen (inferred, not tried) |
| 2 | The new "another member" and "no session" sentences never reach the screen | as above, press Items or Activity | Toast "We could not tell who you are" | Silent reload to `/` as the other member; the press (Items, Activity) is lost |
| 3 | The 403 toast names a viewer while the sidebar shows Dana, Admin | finding 1 | Words that match who the page is for | "You are a viewer in Example Works (test)" under "Dana Whitfield, Admin" |
| 4 | Console warning on Items for a viewer | Items as Priya | No warning | `useDataTable: the config has no matching column for "edit"` |

Not tested: step 6 measurements, dark theme, narrow window, keyboard, Confirm and the result, second organization.
My MutationObserver's `QA-SEEN` console lines were forwarded into `.scratch-dev.log` by Vite; they are mine, not the
app's. Screenshot: `.scratch/shots/failures-said-4-C-review.png` (Review at 1440).

## 2026-11-29: failures-said step 5, the reference of a failure on our side (commit 24c7bd67 plus the reporter's annotation, branch failures-said/defect-reference)

A second dev server on port 5174 from the step's worktree, a fresh local database, as Dana Whitfield (Admin) on
People. Each defect was forced by one uncommitted line, `Effect.die(Invariant.make({ message: "forced…" }))`, removed
after the look; no stored row was changed by hand.

- **A handler that dies, in a toast**: the line stood in `changeRole` (`People.handler.ts`). Set "Role of Priya Raman"
  to "Editor: can import". Toast: "Something went wrong on our side / Priya Raman's role was not changed. It may not
  have gone through. Reload the page to see what is stored before trying again. / Reference
  c43235b474315133f6452e75fc82db77", the reference on a line of its own. The role went back to Viewer. Server log: one
  ERROR line "Invariant: forced for the look" with `reference: c43235b474315133f6452e75fc82db77`, `error.kind: defect`
  and the actor and organization ids.
- **A handler that dies, in an alert**: the same line stood in `addPerson`. "Add a person", typed
  tom@sample-supply.test, pressed Add. Alert in the dialog: "Not added / It may not have gone through. Reload the page
  to see what is stored before trying again. / Reference 3f24c38d1c8764e71689dd5acb529662". Server log: one line with
  `reference: 3f24c38d1c8764e71689dd5acb529662`.
- **A defect in the browser**: the line stood in `sendRoleChange` (`People.screen.tsx`), so no request was sent. Set
  Priya Raman's role to Editor. Toast: the same sentence with "Reference dee7eb64bfae255e2ee2374ce1d3e139". Browser
  console: one line, "ERROR … A defect in the browser … Invariant: forced in the browser for the look", with its stack
  and `{error.kind: defect, error.type: Invariant, reference: dee7eb64bfae255e2ee2374ce1d3e139}`. The first look found
  no id on that line in development (the readable logger prints no trace id); the reporter now annotates it, and the
  second look read the same id in both places.

| # | Finding | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | A write that answers 500 is sent three times, each with its own trace id | the handler look above | One reference to quote | The toast shows the last send's reference; the two before it are in the log under their own ids. The retry is `writeRetry` (`Call.runtime.ts`), older than this step |
| 2 | The dialog's alert keeps its own title, "Not added", so "Something went wrong on our side" is not read there | Add a person with the handler dying | The title a toast shows | "Not added", then the sentence and the reference |
| 3 | Each defect is in the server log twice: the reporter's ERROR line with the reference, and an INFO line from the HTTP layer with the same stack and no reference | any dying handler | One record | Two |

Not seen on screen: a deployed build's console (`quietConsole`, tests only), the lines and the span arriving at
`/api/otlp` with telemetry on, the reference under a failure on Items, Activity, the Import page and the item editor
(the component is the same; only People was forced), the dark theme, a narrow window. Screenshots:
`.scratch/shots/step5-server-defect-toast.png`, `step5-server-defect-alert.png`, `step5-browser-defect-toast.png`.

## 2026-11-29: the upload names its page's member (commit fa149424, branch fix/upload-page-member)

A second dev server on port 5174, a fresh local database. The page was open as Dana Whitfield (Admin) on Import; the
browser's session was then changed to Priya Raman by `fetch('/api/auth/sign-in/email')` from the same page, which the
page does not notice. Pressed "Use items_clean.csv".

- Server log: `Refused POST /api/v1/imports/uploads: NotSignedIn`, `app.not_signed_in.cause: another member`. Before
  this change the same press was judged as Priya: `Forbidden`, `actor.id: mem_priya`, and the toast "You are a viewer"
  under Dana's name.
- On screen: no toast and no alert (a MutationObserver caught none); the page reloaded by itself as Priya Raman, whose
  Import page reads "Importing needs an editor / You are a viewer in Example Works (test), so you can open what is
  here and cannot load a file. An admin changes roles under People." The silent reload is the next change's subject
  (decision "a stale page says so before it reloads").

Not tested: an upload already sending pieces when the session changes, a real second tab, the request sent on
leaving the page (`pagehide`), which still names no member.

## 2026-11-29: a stale page says so before it reloads (branch fix/stale-page-says-so)

A second dev server on port 5174, a fresh local database. The session was changed by `fetch` from the same page, which
the page does not notice until its next request.

- **Somebody else**: the page open as Dana Whitfield (Admin) on Items; signed in as Priya Raman by
  `fetch('/api/auth/sign-in/email')`; pressed Activity. An alert appeared at the top centre of the page: "We could not
  tell who you are / You are signed in as someone else in this browser. Reload to carry on as them." with a "Reload"
  button. Three seconds later the page had not reloaded (a marker on `window` was still there), the sidebar still read
  "Dana Whitfield", and the Activity table showed its loading rows. Pressed Reload: the page loaded again at `/` as
  Priya Raman, no alert.
- **Nobody**: as Priya, `fetch('/api/auth/sign-out')`, pressed Items. Alert: "We could not tell who you are / Reload
  the page. If it happens again, sign in again." with "Reload"; the page stayed, still reading "Priya Raman".

| # | Finding | Steps | Expected | Happened |
| --- | --- | --- | --- | --- |
| 1 | The alert floats over the breadcrumb and part of the page's tabs | first case | Nothing the person needs is covered | The breadcrumb's last word and the Activity tabs' third label are under it until Reload |
| 2 | The page under the alert shows loading rows that never end | first case | Said once | The alert says it; the table keeps its placeholders |

Not tested: a real second tab switching account from the menu (the other tabs hear it at once), the Reload press after
the no-session alert, the dark theme, a narrow window, a screen reader. Screenshot: `.scratch/shots/stale-page-alert.png`.

## 2026-11-30: kept notices moved into the Notices module folder (commit bb853571, branch ui-grammar/step-3-pilot-notices)

Own headless Playwright (`playwright-qa`), dev server on 5174 served from the `ui-grammar` worktree, signed in as Dana
Whitfield, Example Works (test), Admin. Fresh database: the Upload step listed no past import.

What I did, taken up by another tab, at 1440 × 900:

1. Upload: pressed "Use items_messy.csv". Review read "200 rows read · 20 values fixed for you", Needs a decision 24,
   Cannot import 21, Ready 155, All 200, "Import 155, skip 45". Tab A's `inventory:tab` was `ff9b450d-…`.
2. Set the context offline, pressed "Leave out 2" on the Category group "Finished Good (2) → finished-goods". The page
   said "2 decisions are not saved yet" / "The server did not take them. They are kept in this browser and sent with
   your next decision, or now. …" / "Save again"; counts 20 / 21 / 157 / Left out 2 / All 200. localStorage held
   `progress:v1:org_prairie:mem_dana:import%3A<id>%3Awaiting%3Aff9b450d-…`.
3. Closed tab A, set the context online, opened tab B (`153523e1-…`) at the same import's Review. The waiting key was
   gone, `…notices%3Aff9b450d-…` was written, B showed Left out 2, and B showed no alert.
4. Opened a new tab whose init script set `sessionStorage["inventory:tab"]` to A's id before load (by hand, only the
   tab id). Above the Review an alert read: "Your decisions were taken up by another tab" / "Row 148, row 195 of
   items_messy.csv: another tab of yours has your decisions now, and this tab no longer does." / "Dismiss". It sits
   inside `main` at x 280, y 64, 1136 × 72, above the review heading, and the page does not scroll.
5. Reached Dismiss by Tab (the 11th press from the top of the page) and pressed Enter: the alert went and the notices
   key went with it. Reload of that tab (the id kept in sessionStorage): no alert. Tab B: no alert.
6. Repeated 2 to 5 with a second leave-out (rows 135 and 172) at 390 × 844 with the dark theme (the theme button):
   the alert read "Your decisions were taken up by another tab" / "Row 135, row 172 of items_messy.csv: …" /
   "Dismiss", 358 px wide at x 16, nothing past the right edge, light text on the dark card. Dismiss by click, reload:
   gone. Counts after: Needs a decision 18, Cannot import 21, Ready 157, Left out 4, All 200 (adds up).
7. Items: heading "Items", "0 items", "No items yet. Import a file to create them." (no table: nothing imported).
   People: heading "People", "Example Works (test) · 3 people", a table of 3 rows at 1440. No alert, no console error.

The shorter path (an import removed by another tab) did not run: Remove failed on the server, see finding 1.

Step 6 values, Review of items_messy.csv, Needs a decision view, Category group open:

| Measure | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| page does not scroll | true | true |
| filled buttons | ["Use components for the 1 ticked"] | ["Accept for 2"] |
| words / sentences outside the table | 91 / 0 | 16 / 0 |
| data rows wholly in view | 1 | null (no table) |
| table does not scroll sideways | true | true |
| past the right edge | [] | [] |

Console: no error on any page except the expected `net::ERR_INTERNET_DISCONNECTED` on
`/api/v1/imports/<id>/decisions` (three, while offline) and the 500s of finding 1.

| # | Finding | Steps | Expected | What happened, in the page's words |
| --- | --- | --- | --- | --- |
| 1 | Remove of an open import with decisions fails on the server (not this change: no server file in the commit) | Upload step, items_messy.csv with 4 rows left out, Remove, Remove in "Remove items_messy.csv?" | The import goes, the list empties | DELETE `/api/v1/imports/<id>` returns 500 three times; the dev log says `D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT_FOREIGNKEY`. Toast: "Something went wrong on our side" / "items_messy.csv was not removed. It may not have gone through. Reload the page to see what is stored before trying again." / "Reference 43af45fb510bf0037b9b9b37286b4e72". The import is still listed and still returned by GET |
| 2 | Words outside the table above the limit on the Review at 1440 | Open the Review, Needs a decision | at most 40 | 91 (not caused by this change; the notice was dismissed when measured) |
| 3 | Data rows in view at 1440 below 12 | Same | at least 12 | 1: the open group (Category, 3 rows) fills the frame with its rule lines |
| 4 | Focus is lost after Dismiss | Tab to Dismiss, Enter | Focus moves to the next control or the page heading | `document.activeElement` is BODY; the next Tab starts from the top of the page |

Not tested: the "was removed" notice (blocked by finding 1), two notices at once, a second organization or a viewer,
a screen reader, the focus ring's look on Dismiss (only its computed style, outline none with a box-shadow ring), and
the main import end to end through Confirm (this pass was about the notice). Screenshots:
`.scratch/shots/notices-01-taken-up-1440.png`, `.scratch/shots/notices-02-taken-up-dark-390.png`.

## 2026-12-09: ui-sdk migration browser walk and agent test (commit 5ccce7706f, branch ui-sdk-migration/integration)

One headless Chromium browser (`playwright`), run from DankStation against the lightweight local Inventory dev server
(`apps/inventory` Vite + Wrangler on `https://inventory-vite-ui-sdk-integration-5u1gnf.localhost:2443/?agent`, fresh
local database via `bun run db:reset`, signed in as Dana Whitfield, Admin, Example Works (test)). The deployed PR #1518
preview (`https://inventory-website-pr-1518-kss6kd5efoaqlysb.elpresidank.workers.dev`) is behind Cloudflare Access
(`inventory-Access-pr-1518-65uspzfb2wf6k2a5`), which requires a one-time email PIN sent to an address in
`PREVIEW_ACCESS`, so the browser walk ran on the local dev server instead.

**What I did (1440 × 900 and 390 × 844).**

- **Upload**: loaded `/?agent`; tested `.pdf` refusal (`notes.pdf` -> `"notes.pdf" is not a spreadsheet. Choose a .csv
  or .xlsx file.`); tested dropping two `.csv` files (`one.csv` + `two.csv` -> accepted `one.csv` and navigated to
  Match instead of showing the refusal on screen, see finding 1); pressed `Use items_messy.csv`.
- **Match**: opened `match-check.csv` (`?step=match`) and the Match tab of `items_messy.csv`. Column pickers stayed
  disabled because lightweight Vite runs without the Model Worker WebSocket (see not seen on screen).
- **Review**: read counts on `items_messy.csv`: `200 rows read · 20 values fixed automatically`, Needs a decision 24,
  Cannot import 21, Ready 155, All 200 (24 + 21 + 155 = 200), `Import 155, skip 45`, Stock value `$40,259,038.27`.
  Pressed `Leave out 2` -> Needs a decision 20, Cannot import 21, Ready 157, Left out 2 (20 + 21 + 157 + 2 = 200),
  toast `"2 rows left out"` with `"Undo"` button. Pressed `"Undo"` on the toast (and also tested `agent.act` Undo) ->
  restored Needs a decision 24, Cannot import 21, Ready 155. At 390 × 844: opened the mobile sidebar drawer
  (`288 × 844`) and swiped left across it -> drawer closed (`visible: false`).
- **Confirm and Result**: pressed `Import 155, skip 45` -> dialog opened; pressed `Import 155 items` -> Result read
  `Imported 155, Not imported 45, Already there 0, All 200`, `Not imported 45: Needs a decision 24 · Cannot import 21`,
  `Imported 155 + Not imported 45 = 200 rows in items_messy.csv`. `Take back this import` stayed disabled because
  `ImportStatus.watch` requires the Model Worker WebSocket (see not seen on screen).
- **Items**: read 155 stored items (agrees with Result); searched `"Poly"` via `agent.act` ->
  `10 of 155 items, best matches first` (`Poly Cutting Oil`, `Poly Spring`, `Poly Label Roll`, …); cleared search;
  clicked `Name` column header; opened and closed `Edit Brass Washer M6` dialog.
- **Activity**: read `Decisions 20`, `Events 8`, `Imports 1` at 1440 × 900 and 390 × 844.
- **People**: read 3 members (Dana Whitfield, Marcus Oyelaran, Priya Raman), role selects, team and role forms at
  1440 × 900 and 390 × 844.

**Keyboard and focus on overlays.**

- **Menu** (Org switcher on Upload): Enter opened -> focus on `menuitem "Example Works (test)"`; ArrowDown ->
  `menuitem "Sample Supply Co. (test)"`; Escape -> focus returned to `menu-trigger "Example Works (test)..."`.
- **Menu** (Items `Category` column header): Enter opened -> focus on `menuitemcheckbox "Asc"`; ArrowDown -> `"Desc"`;
  Escape -> focus returned to `menu-trigger "Category"`.
- **Popover** (`Why?` on Review): Enter opened -> focus on `popover-content[role=dialog] "Why this change?..."`;
  Escape -> focus returned to `button "Why?"`.
- **Alert dialog** (`Import 155, skip 45` on Review): opened -> focus on `button "Keep reviewing"`; Tab ->
  `button "Import 155 items"`; Escape -> closed (focus landed on `toggle "Needs a decision 24"`).
- **Dialog** (`Edit Brass Washer M6` on Items): Enter opened -> focus on `input[data-slot=input]`; Tab ->
  `select-trigger "components"`; Escape -> focus returned to `button "Edit Brass Washer M6"`.
- **Select** (`Role of Marcus Oyelaran` on People): Enter opened -> focus on `select-item "Editor: can import"`;
  ArrowDown -> `"Admin: can manage people"`; Escape -> focus returned to `select-trigger "Role of Marcus Oyelaran"`.
- **Drawer** (mobile sidebar at 390 × 844): opened (`288 × 844`) and swiped left -> closed.
- **Toast with action** (`Leave out 2` on Review): toast `"2 rows left out"` rendered with `"Undo"` button; pressing
  `"Undo"` reversed the action and restored counts.

**Agent test (`createAgent` via `?agent`).**

Initially caught 3 unnamed entries (`avatar` in `AppSidebar.component.tsx`; `scroll-area` and `toggle` in
`WorkList.component.tsx`). After adding `aria-hidden="true"` to the decorative `Avatar` and `aria-label` to the
Review `ScrollArea` and `ToggleGroup`, every screen returned 0 unnamed visible entries and passed one harmless
`agent.act` step:

| Screen | Visible entries | Unnamed | Harmless `agent.act` |
| --- | --- | --- | --- |
| Upload | 39 | 0 | `Switch to dark theme` -> `ok: true` |
| Match | 25 | 0 | `Switch to dark theme` (pickers disabled without Model Worker) |
| Review | 62 | 0 | `Undo` -> `ok: true` (`Pressed "Undo: 2 rows left out".`) |
| Result | 27 | 0 | `Switch to dark theme` -> `ok: true` |
| Items | 73 | 0 | `Search` `setValue ["Poly"]` -> `ok: true`, `10 of 155 items` |
| Activity | 31 | 0 | `Switch to dark theme` -> `ok: true` |
| People | 35 | 0 | `Switch to dark theme` -> `ok: true` |

**Step 6 values.**

| Measure | Review 1440 | Review 390 | Items 1440 | Items 390 | Activity 1440 | People 1440 |
| --- | --- | --- | --- | --- | --- | --- |
| page does not scroll | true | true | true | true | true | true |
| filled buttons | `["Accept for the 2 ticked"]` | `["Accept for 2"]` | `["Import a file"]` | `["Import a file"]` | `[]` | `["Add a person"]` |
| words / sentences outside table | 87 / 0 | 21 / 0 | 34 / 0 | 331 / 0 | 30 / 0 | 103 / 4 |
| table does not scroll sideways | true | true | true | true | true | true |
| past the right edge | `[]` | `[]` | `[]` | `[]` | `[]` | `[]` |

Console: 0 UI/React errors; 4 expected `400` WebSocket handshake errors on `/api/model/catalog/member` because
lightweight Vite runs without the Model Worker.

**Findings.**

| # | Finding | Steps | Expected | What happened |
| --- | --- | --- | --- | --- |
| 1 | Dropping two files at once takes the first file and leaves Upload | Upload > drop `one.csv` and `two.csv` together on the dropzone | Refusal `Choose one file at a time: "two.csv" was not taken.` shown on Upload | `FileUpload` (`maxFiles={1}`) fired `onAccept([one.csv])`, which immediately staged `one.csv` and navigated to Match |
| 2 | Unnamed controls in `agent.snapshot()` (fixed in this commit) | Load `/?agent` and Review | 0 unnamed entries | Sidebar `Avatar`, Review problems `ScrollArea`, and `ToggleGroup` had no label; fixed in `AppSidebar.component.tsx` and `WorkList.component.tsx` |

**Not seen on screen:** hosted preview behind Cloudflare Access email OTP (`inventory-Access-pr-1518-65uspzfb2wf6k2a5`);
Match column picker interaction ("None" and re-picking) and Result take-back + re-import (both require the Model
Worker WebSocket, not started in lightweight Vite); command palette; tooltip keyboard focus; combobox popup.
Screenshots saved under `.scratch/shots/ui-sdk/` (git-ignored).

## 2026-12-16, kit controls and the Result take-back trigger

From a checkout with `bun install --frozen-lockfile` and Chromium or Chrome installed, run
`bun run beep app journey ui-verification`. Set `CHROME_PATH` if the browser is outside the usual
locations. No server or sign-in is needed. Use `--help` for the command summary.

Each check opens three fresh pages, in order. Read the clean expectation, the deliberate fault and
the restored control. A fault passes only when detected. `FAIL` shows an unexpected observation.
`MISSING` means the fixture or measurement did not run. Read the case, expected and observed values
and elapsed milliseconds. Check the browser path if launch fails. A missing required observation,
an absent SDK label in the clean case, a skipped Tab or a different refusal blocks the merge.
The unmarked comparison must succeed and call its local counter once. No callback touches inventory.
Geometry reports separately and stays advisory even if its measurement is unavailable.

Chromium 159.0.8154.58 took 3.95 seconds across the twelve measured cases, excluding browser startup
and the initial bundle. The unstyled trigger measured 141.19 px. Its center missed only in the 32 px
parent, and the page stayed 390 px wide.

### Styled comparison

Use the [sample journey](../../.agents/skills/verify-import/SKILL.md) on a fresh local stack. I checked
the first import, then used `--repeatable` for a separate reversible copy. Review showed 24 needing a
decision, 21 that could not import and 155 ready. I confirmed 155 items. Result showed 45 not imported,
155 imported, 0 already there and 200 total. I never confirmed take-back.

On Result, focus “Take back this import”, press Shift+Tab to the preceding button and Tab back.
Check focus and capture the viewport. Read the button rectangle and test whether the button contains
`document.elementFromPoint` at its center. Compare document scroll width with viewport width. Repeat
with `clip-path: inset(0 calc(100% - 32px) 0 0)` on the trigger in DevTools, then remove that style and
repeat. The clip changes the visible area without moving the other actions. The six states took 2.87 s
including resize, focus and screenshots, excluding the import.

| Viewport and state | Visible bounds in CSS px (x, y, width, height) | Center | Tab returned | Page width | Screenshot |
| --- | --- | --- | --- | --- | --- |
| 390 × 844 clean | 183.64, 278, 171.22, 36 | hit | yes | 390 | `390-clean.png` |
| 390 × 844 clipped | 183.64, 278, 32, 36 | miss | yes | 390 | `390-clip.png` |
| 390 × 844 restored | 183.64, 278, 171.22, 36 | hit | yes | 390 | `390-restored.png` |
| 1440 × 900 clean | 1122.30, 68, 171.22, 36 | hit | yes | 1440 | `1440-clean.png` |
| 1440 × 900 clipped | 1122.30, 68, 32, 36 | miss | yes | 1440 | `1440-clip.png` |
| 1440 × 900 restored | 1122.30, 68, 171.22, 36 | hit | yes | 1440 | `1440-restored.png` |

The local screenshots are in `.scratch/shots/verify-import/run-NPBmzA/`. The layout rectangle stayed
171.22 × 36 even when only “Ta” was visible. The [phone width check](../standards/phone.md) and Tab
both passed in that state. The phone showed cards and the desktop showed a table. The hit test agreed
with [visual review](../reviewing/screen-review.md) for this severe clip. A smaller clip could leave
the center reachable while hiding part of the label. Keep looking at the screenshots.

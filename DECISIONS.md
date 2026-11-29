# Decisions

> Frozen on 2026-11-29: this log takes no further entry. A new decision is its own file in the folder `decisions/` beside
> this file, named `<date>-<slug>.md`; `bun run beep decisions move` moves an entry a branch added here. The reason is in
> `explorations/merge-conflicts/decisions/2026-11-29-old-logs-frozen.md`.

## What I was asked to build

An operations admin at a warehouse loads inventory items in bulk from a file and must "trust what got in and what
didn't": a messy file in, what is wrong fixed in the app, a clear account of the result.

## Where it stands

- **Works, and I checked it** (in a browser, on a frozen production build): `items_messy.csv` reads as 200 rows:
  155 Ready, 24 Needs a decision, 21 Cannot import, 20 values in 17 rows fixed for you. Confirm stored 155; the
  result said 155 imported, 45 not imported; Items showed 155. With row 91's dimensions fixed in the form: 156, 44,
  156. `items_clean.csv`: 25 Ready, 25 imported, 25 stored; loaded again it adds nothing and says so.
- **Works by test, seen in part:** a second import (155 Already there; rows 148, 195 wait); a take-back naming every
  item removed; the item editor refusing a discontinued yet active item.
- **Fixed after the hour, each seen in a browser:** both answers on a discontinued yet active row (row 45 stored
  active, no date); a model's name shows its source, "Why?" and Reject, and a weak guess waits for a typed name; the
  vendors form opens with what a cut-off cell holds and the question names vendors, not JSON; every view and every
  reason in full on a phone; every confirmed import, a clean file's too, listed on Upload and under Activity, each
  linking to its result; a .txt letter refused with a message; quantities with their unit and default ("0 EA,
  default"); Activity and People on the data table; "Why flagged?"; Items filtered by Active and Lot tracked; a
  take-back restores the items it replaced. Every screen measured at 1440, 820 and 375 px: nothing past the edge. On
  the last version Confirm stored 155, the result said 155 imported and 45 not, Items showed 155.
- **Known wrong or missing:**
  - A model's weak name guess (rated low by the guard) never came up in my runs, so its panel is not seen on screen;
    a test covers the rule.
  - Activity, People and the past-imports list keep their search, sort and filters only until a refresh; Items keeps
    them in the address. On a phone their cards cannot be sorted.
  - "Why flagged?" asks about the rows that the view, the problem kind and the search narrow the table to. There is
    no tick box for picking rows one at a time.
  - On a phone the grey line under the result's heading is cut to one line.
  - On Items, a filter value typed in the Filter menu and followed within a third of a second by a click on another
    page is written into that page's address (`/activity?name=brass`). It was so before the table moved to atoms.
  - A take-back restores at most ten replaces of one item in turn. No test covers two rows of one file replacing the
    same SKU.
  - **A review that saves as you decide, open in two tabs or by two people.** Each of these needs two tabs, two people
    or a lost connection; one person in one tab with a connection meets none of them.
    - A waiting row is held as "decided since by someone else or another tab" when nobody decided it (a column matched
      again took part of it back, or a colleague put the row back), and it holds Import until the person picks.
    - A row she left out, whose save reached the server but whose answer was lost, is sent again by "Save again"
      over a colleague who put the row back meanwhile, without asking: the server keeps no record of a row put back.
    - An accept unticked and ticked again after a colleague matched its column again, while the first save was on
      its way, is dropped without a word; the take-back line names the row.
    - On a line for a decision of this tab the server refused, beside a closed tab's other decision, "Keep this
      tab's" keeps nothing: it drops the closed tab's decision and leaves only Dismiss.
    - A save still on its way when the page is reloaded can land after a newer decision of the same row made on the
      new page, and replace it without a word.
    - Import, while rows wait on lines, first asks "Import 155 items?", and only after that says nothing was imported
      because the rows wait.
    - A decision of hers that a confirm wrote, whose own save is refused after the import was opened again because
      somebody changed the row since, comes back to her to pick only if her screen had already read the reopened
      import when the refusal arrived. If the refusal arrives first, it is dropped without a word.
  - **For whoever changes the code.** `tags:check`, `refs:check` and `try:check` read a file within a budget and
    refuse one past it in words; a file built to kill the parser behind text their scan misreads still kills the
    check, which then fails (`goals/atoms/PLAN.md` and `docs/standards/no-try.md` name the shapes). `try:check`
    misses a `try` in a few doc-comment examples that are not modules by themselves (`docs/standards/no-try.md`
    lists them). No test fails when the guard on browser storage is taken out of the review's kept store or of
    the five places that write who was signed in. The kept form of a held row is a tagged union whose cases are
    still built by hand. Nothing fails when the held-confirm line is removed.
- **Not verified:** how good the model help is on other files, and what it costs; the dark theme on the new screens;
  a restore after several confirms of one import replaced the same item in turn.
- **Where my agent was wrong:** its profile missed rows 92 and 103 ("2024-13-01"), caught by the rules on the real
  file. It counted a stored SKU that could not be read yet as "Already there", caught by the code review. A group
  button named one value for rows that got different ones, caught by the browser pass. All three are fixed.
- **Checks:** `bun run check` before every commit; `bun run check:full` and `bun run build` pass on the last commit.
  In the hour, commit `81daa36` was made while the check failed on unfinished work not in the commit.

## What the data does

`items_messy.csv`: 200 items and one empty row, 16 shuffled columns under other headings, plus "Internal Notes",
no field of an item. Rows count the heading as row 1. Outcomes: **Ready**, **Needs a decision**, **Cannot import**.

| Kind of row | Rows | What the app does | Why |
| --- | --- | --- | --- |
| Form only: spaces, "bx", "$26.41", yes/Y/1, "Jun 19, 2024", "Metal\|metal\| METAL", "Packaging" | 17 | Fixed for you, listed, undoable | "Fix what's safely fixable automatically, and show them what changed" |
| A reading the file supports: "35,82", "1,200", "Component", "Finished Good", a lower-case SKU | 9 | A proposal with evidence | my inference, so it waits |
| Two readings: "03/04/2024", discontinued yet active, lot tracked "maybe", two preferred vendors | 8 | A question, nothing preselected | "Calendar date"; "If set, is_active must be false"; "At most one vendor" |
| The same SKU on two rows | 6 pairs | Side by side: keep one, or type a SKU | "Unique across the file and existing records" |
| Needs a value: empty SKU or name, "ab-12", "Misc", "TBD", a cost below zero, quantity 12.5, "2024-13-01", no height, vendors cut off | 21 | Cannot import until typed, picked or fixed | "required"; "0 or more"; "integer"; "all three measurements together" |
| Empty quantity, active, lot tracked | 36 and more | Ready, the default used | "Defaults to 0", "to true", "to false" |

Nothing is written before Confirm, and the server runs the same review again at Confirm.

## What I chose to build, and why

The item import first, then "Why?" on every proposal, a form for vendors and dimensions, one model feature last.
The starter's example record became the item with its 15 fields; no screen was deleted. In "Who decided", "same"
means I chose and the agent recommended the same.

| Decision | Options (recommended first) | Who decided | Evidence |
| --- | --- | --- | --- |
| The plan | Ambitious, model last; Balanced; Safe | same | the starter already imports a file |
| Sure fixes | Applied, listed, undoable; one click for all; one per kind | same | 17 rows; the brief's words |
| Confidence | High: form only, applied. Medium: proposed with counts. Low: asked | same | 9 Medium rows, e.g. row 55 |
| A stored item that differs on a second import | Ask per row; keep; update | same: "nothing stored changes without them" | "existing records" |
| A date that reads two ways | One proposal per column; ask every row | same | 3 rows; none decides, so each asks |
| The same SKU twice in a file | A question, side by side; two items; neither | same | 6 pairs |
| "Why?" card | Kept, on every proposal, a word and its evidence, with Reject | I chose: "Keep it, style as hover card", "Every proposal", "A word and its evidence", "Reject this proposal" | opens by hover, click, keyboard |
| Model help or the "Why flagged?" panel | Model help; the panel; both | same; the panel was added after the hour | both did not fit in the hour |
| "Internal Notes" | Left out, and said; flag the 20 rows | same | 20 rows; no such field |
| A dimensions cell with no unit | Read as cm, as before; ask cm or in; Cannot import | same (2026-11-23) | 0 of the sample's dimensions cells lack a unit |
| Filters on Items, Activity, People | Items only; all three | same in the hour; all three since | Activity and People moved onto the data table |
| Review's filter and column menus; scrollbars; the problems strip; messages | the table's menus; thin; one line of pills; top centre | Mine, in my words: "canonical filters dropdown form the datatable", "less 'thiccc' ... scroll bars", "scroll more naturally", "blocks page navigation controls" | seen on screen |
| A stored SKU on a row that cannot be read yet | It waits; already there | the agent's default; I was told | rows 148, 195 |
| A stored SKU that reads, on a row where another cell does not | Already there, the stored item not changed; it waits with its proposal offered again | I chose; the agent recommended the same, 2026-11-22 | rows 55, 85, 135, 172, 186, 191, stored after an accepted proposal: the same file again gives Already there 161, Needs a decision 18, Cannot import 21 |
| A stored SKU that reads, with another cell that does not, on a row the person acted on | It waits and shows the cell; already there | I chose; the agent recommended the same, 2026-11-22 | narrows the row above: a typed value, an accepted proposal or Replace on the row stays on screen. It follows the row before that one too: a row the person has work on waits until it reads |
| A two-digit year; a cost below zero; quantity 12.5 | Typed by the person; proposed | the agent's default; I was told | "0 or more", "integer" |
| Discontinued yet active | Both readings; one | the agent's default, both; both are built | rows 45, 164 |
| "2024-13-01" | Cannot import until fixed; import without the date | same | rows 92, 103 |
| Take-back after a replace | Restore, unless changed since; leave it, and say so | the agent's default after the hour: restore, keep and name one changed since | a changed copy of the clean file |
| A rejected proposal | It leaves the row; stays, marked rejected | the agent's default; I was told | Ctrl+Z brings it back |
| Into the last version | A past import found again; the drop indication | Mine, in my words: "Find a past import again, Drop indication on Upload" | both seen on it |
| A cleared Quantity on hand box in the item editor | Refused, a number is asked for; stored as 0; the stored quantity kept | same (2026-11-26) | built, not seen on screen; before, a cleared box stored 0, so an item holding 250 became 0. The import's empty quantity cell stays "Defaults to 0" |
| Who decided a row nobody is recorded for | "Not recorded"; the person who confirmed | same (2026-11-26) | built; 0 rows on a fresh import, only imports stored before authors were kept. Seen on a row edited by hand: Activity, Decisions, row 135 read "Not recorded" |
| A proposal with no confidence recorded | No confidence word, and it is asked, never applied; "low" in both places; stored low and the sentence medium, as it was | same (2026-11-26) | built: the sentence read "Suggestion, medium confidence" while the stored one counted as low. Seen on a row edited by hand: Activity, Decisions, row 172 read "Rule" with no confidence word |
| A fix with no confidence in the review region | The region follows the ruling above (no confidence word, asked, never applied, never accepted for a group); make confidence required; keep the one press | same (2026-11-26) | built (`choicesOf` in `packages/review/src/ReviewDraft.rules.ts`, with its test); not seen on screen: the import always passes a confidence, so no row of the app reaches it |
| How the last acceptance line of the defaults close-out closes ("Not recorded", a suggestion with no confidence) | Seen on rows edited by hand in a throwaway local database; ticked as not reachable; left open | same (2026-11-26) | seen on rows edited by hand: Activity, Decisions, rows 135 and 172 (`goals/defaults-closeout/PLAN.md`) |
| Data saved before a field was kept (a decision with no save date, an old browser draft, a version 1 assistant note) | Still read, each value on its schema; old browser drafts dropped | same (2026-11-26) | 0 rows on a fresh import; eight readers |
| A kind of problem that does not say whether it can be fixed here | It must say: the flag is required; fixable unless it says otherwise | same (2026-11-26) | built; 45 rows of the messy sample carry a problem, and no row's outcome changes |
| Starting values of screens and settings off the import path (a column's width, a blank editor box, an idle upload at 0, `/api/auth`, the slug `organization`, 0 tokens for a reply with no usage) | All kept as they are; tokens "not reported"; one by one | same (2026-11-26) | fourteen rows of the goal's list; nothing stored or shown changes |
| Three behaviours the defaults sweep changed (the refusal log leaves out a header that was not sent; a saved assistant view leaves out a filter value it cannot read; rows from the reader worker are not checked twice) | All three kept; each put back | same (2026-11-26) | the tests pass with them; nothing stored changes |
| A model's name guess the guard rates low | Typed by the person, the guess offered beside the box; one press | the agent's default after the hour | "the app never invents a value" |
| What "Why flagged?" asks about | The rows on screen (view, kind, search); rows ticked one by one | the agent's default after the hour: it needs no new control | the standard's "the answer names them" |
| A .txt file | A table only when most rows have as many cells as the heading; any text with commas | the agent's default after the hour | a letter read as two columns |
| A save failed, rows wait unsaved, and the person reloads | Keep them and send them; warn before leaving only; drop them and say which | same, 2026-11-20 | row 130 left out with the network down: the browser asked before the reload, the row came back "not saved yet", and was sent when the network returned |
| Rows wait unsaved and someone else confirms the import | Name the rows, then drop them; drop them without a word | same, 2026-11-20 | rows 55 and 191 left out and waiting, the import confirmed in another browser: the result says "Row 55: you left out", "Row 191: you left out" |
| An accept waits while its field's column is matched again | Server refuses, screen says so; screen drops it only; as today | same, 2026-11-20 | Unit cost matched again from another screen, then rows 55 and 191 accepted: "2 accepts were taken back", both rows still open |
| Confirm, when someone else decided a row this screen has not shown | Refuse, show, confirm again; their decision stands; your screen wins | same, 2026-11-19 | two tabs on items_clean.csv: row 3 left out in one, "Import 25 items" in the other imports nothing, shows 24 and asks again |
| A cell too long to say back in its row's reason | The reason says its first 80 characters and how long it is; refuse the file; store a longer reason | I chose; the agent recommended the same, 2026-11-23: "Shorten the quote" | no such row in either sample; four cells of 5,000 characters made a reason of 20,215, past the 4,000 a reason stores, and the confirm failed. The row keeps its outcome and every problem is named |
| A SKU on more rows than a sentence can name | The first 10 rows, then "and N more"; every row | I chose; the agent recommended the same, 2026-11-23: "First 10, then N more" | the samples' most is 2 rows; a SKU on thousands of rows named them all in one reason |
| A long value in a proposal's "Why?" | Cut there too, as in a reason; whole | I chose; the agent recommended the same, 2026-11-23: "Shorten there too" | 5,000 tags in one cell made an explanation of 29,045 characters, stored with the change |
| What a server error (5xx) says, for the app's requests and the model's calls | "It may not have gone through. Reload the page to see what is stored before trying again."; the new words for the model's calls only; keep "Nothing was changed. Try again" | I chose; the agent recommended the same, 2026-11-27: "New words, both" | a command can be stored and its answer lost on the way back (a 502 in between), and a second press is a new command; the old sentence said nothing was changed. No stored data changes |
| What a person reads when the day's AI calls are used | "The day's 40 AI calls are used. They come back at midnight UTC."; "They come back tomorrow."; the old "They come back over the next day." | I chose; the agent recommended the same, 2026-11-27: "Midnight UTC" | the count is now by UTC day, so all 40 come back at once at 00:00 UTC; the old words described a rolling day. Not seen on screen |
| What a person reads when a read or a write waited for the count to catch up and ran out of time | Its own words; keep the server-error sentence | I chose; the agent recommended the same, 2026-11-28: "Own words" | built as "This is taking longer than usual. The page has not caught up yet. Reload it in a moment to see what is stored before trying again." The dialog's example ended "Try again in a moment"; the built sentence says to look first, because from a command the call was already stored and a second press is a second call. Not seen on screen. No stored data changes |
| The order a row's typed values are listed in, in the left-over line | The item's field order; alphabetical by key; the order typed, as today | I chose; the agent recommended the same, 2026-11-29: "The item's field order" | "typed Unit cost: 4; typed Name: Tube" reads "typed Name: Tube; typed Unit cost: 4": stored edits get one order so the same edits in any order are one decision. No value changes; a stored row with two or more typed values is rewritten in that order at its next save. Not built yet, not seen on screen |
| What the Result step says while a confirm's items are still being written (and a take-back's removed, restored and kept) | "Writing your items" with no counts until the last item is written, then every number read from what is stored; the stated counts at once; counts that climb | I chose; the agent recommended the same, 2026-11-29: "No counts until written" | the items land one command at a time, and another import can create a row's item in between; the audit line "Created N items" is written then too. Not built yet |
| Whose name is on an Activity line, "imported by" and a confirm, once the record holds only a member's id | Read when the line is written and stored in today's columns; the name in every event; joined when read | I chose; the agent recommended the same, 2026-11-29: "Read at write" | the name as it was at the act, as today; it differs only once a rename exists and when the lines are rebuilt. No table changes. Not built yet |
| What a kept row's rivals say, and what the toast counts | The rival's reason names the kept row and N counts the rivals the rule leaves out; the toast loses its count | I chose; the agent recommended the same, 2026-11-29: "Reason names the kept row", the first option: the toast keeps its count | nothing is written on a rival any more, so its reason is new text; keeping row 4 of three rows with one SKU reads "Row kept, 2 copies left out" and each of the two names row 4. Not built yet |
| A column matched by hand to the column its heading already gave | Nothing recorded; keep the choice and its Activity line | I chose; the agent recommended the same, 2026-11-29: "Nothing recorded" | a pick that changes nothing is no act, as a save that changes nothing; Activity lists only matches that changed something. Not built yet |
| A match that names a column position the file does not have (no screen sends one) | Read as no column wherever the columns are read; the match through a server handler that keeps "... has no column at that position." | I chose; the agent recommended the same, 2026-11-29: "Read as none" | a crafted call writes nothing wrong and the pick on screen stays instant; the sentence is no longer reached. Not built yet |
| How the words for the model's refusals are written | Today's sentences word for word where a refusal maps to one, and one table of drafts for the rest that I read once; the general failure sentence for now; I write them | I chose; the agent recommended the same, 2026-11-29: "One table, read once" | eleven refusals, `NotPermitted` and five more cases have no sentence of their own; none reaches a screen before I have read the table |
| What a row left out by a keep of its rival offers | "see row N" and "Type another SKU", no "Put back"; "Put back" as well; the expander only, as first built | I chose; the agent recommended the same, 2026-11-29: "Type another SKU, see row N" | seen on the sample: row 10 after keeping row 4 offered only its expander. A typed SKU makes it its own row again; the rule, not a press, left it out, so there is nothing to put back. The file's values are untouched |
| What a group in force does when a later match moves a column one of its patches rests on | The parts on the moved field are taken back on each of its rows and named as taken back on every screen, the rest of the group stands; the whole group taken back; the group untouched | I chose; the agent recommended the same, 2026-11-29: "Out of force, named" | a group that set Unit on 12 rows kept "Each" after Unit was matched to another column, with no rule and no word; the "taken back" count after a match now counts those rows |
| What the model does with a text in a command it cannot read (a row's flags, a group's patch or rows, the columns), which no screen sends | Refused at the command: each text field is typed by its one encoder and a text that does not read fails before the rule runs; recorded and read as an act never made; decoded by the server's handler only | I chose; the agent recommended the same, 2026-11-29: "Refuse at the command" | the model took any string and `DraftRows` read one it could not parse as an act not made, so a stored event could hold a text nobody can read |
| Whether a suggestion the AI makes for a row shows live on a colleague's open Review step | Not live: the stream of an import's acts holds only acts with a change number, and a suggestion is read with the review; live, as an entry of that stream | I chose; the agent recommended the same, 2026-11-29: "Not an entry" | a suggestion has no change number, so as an entry it would break "a missing number means a missed change"; a colleague sees it when their screen reads the review again |
| What Redo offers once the undo history comes from the server | The steps undone since my last new decision, read from the server, so the same after a refresh and on another device; no Redo after a refresh; a new decision no longer empties it | I chose; the agent recommended the same, 2026-11-29: "Same rule, from server" | today Redo lives in one browser and a refresh loses it; a redo is the undone step sent again as a new decision, so it never reaches rows another person put back since |
| Whether the server can tell a Redo from a fresh decision that does the same | A Redo names the step it puts back, and the record keeps it; any decision, a Redo too, empties Redo | I chose; the agent recommended the same, 2026-11-29: "Redo names what it redoes" | after undoing two steps and redoing one, the other is still offered, as today; a fresh decision that happens to do the same still empties Redo |
| Whether Redo reaches across a confirm, after the import is reopened | Empty after a confirm, on every device, as today; kept across it | I chose; the agent recommended the same, 2026-11-29: "Empty after a confirm" | today a confirm clears the saved review, so Redo starts empty after a reopen; undo past a standing confirm is unchanged |
| How the seeded organization's catalogue items arrive in the new model | A seed sends each item as a create through the server after the migrations; no seeded items at move 3 | I chose; the agent recommended the same, 2026-11-29: "Seed sends CreateItem" | a row put straight into the item table has no item behind it, so a later import would not find it "Already there"; the other organization stays empty and still proves tenancy |
| Whether accepting the same fixes on a row in another order is still a change | Still a change at move 3: the accepted and reverted fixes keep the order they were pressed in, typed values are sorted; sorted, so another order is no change | I chose; the agent recommended the same, 2026-11-29: "Leave unsorted now" | two people accepting the same fixes in another order both record a change and the row is the later one's |
| What a kept row reads once its rival was given its own SKU, so nothing is left out for it | Ready, like any other row; still "Kept" | I chose; the agent recommended the same, 2026-11-29: "Reads Ready instead" | seen in the review gallery: row 5 kept, a new SKU typed on row 56, row 5 still read "Kept" with no row left out for it. The keep stays the row's decision; only the tag follows what it does now |
| The toast after a keep | "Row kept, 1 other row left out"; keep "copy"; "copy" only when every value matches | I chose; the agent recommended the same, 2026-11-29: "1 other row left out" | all six same-SKU pairs of the sample differ in other values, so "copy" was not true of any. Replaces the count's noun in my answer of the same day on a keep's rivals |
| Whether the Review step's Left out view shows each row's reason | Show it, as All does; leave it under All and in the downloads | I chose; the agent recommended the same, 2026-11-29: "Show the reason" | seen on row 10: "Left out" with no Reason column. Every left-out row has its reason where the person looks |
| A take-back pressed while a confirm's items are still being written | Held and shown, and the person presses again once the items are written; sent by itself then | I chose; the agent recommended the same, 2026-11-29: "The person presses again" | nothing is taken back without a press made on the final counts. Not built yet |
| How many outcomes a row has, in every count and in `CLAUDE.md` | Five: Ready, Needs a decision, Cannot import, Left out and Already there, as the screens count; three, with the screens changed; five on screen and three as the rule | I chose; the agent recommended the same, 2026-11-29: "Five, fix CLAUDE.md" | `CLAUDE.md` named three, which add up to the rows only on a first import with nothing left out; the code's five add up on every import. Its sentence is corrected; no screen, count or stored row changes |
| What a second import compares SKUs by | Case and spaces, as `skuKey` does, punctuation kept; punctuation dropped too; the person asked per pair | I chose; the agent recommended the same, 2026-11-29: "Case and spaces, fix CLAUDE.md" | SHH-9574 and SHH9574 stay two items. Dropping punctuation would merge 0 of the 225 sample rows' keys; `CLAUDE.md` said "case, spaces, punctuation" and is corrected. No stored key changes |

**Reference ledger.** My own app stockroom (MIT): `src/domain/Prep.ts`, functions taken and rewritten (`inspect`,
the guard); `src/domain/ItemImport.ts`, the stored-suggestion shape and its proposal branch; `src/server/Prep.ts`,
the pattern only. Nothing was copied from anyone else's repository.

## How ambitious I was, and where I played safe

The reach is the model help: a model may suggest a name from the description or a category for "Misc", capped at
Medium by rules, never rating itself, accepted like any proposal. With no key the rules answer and say so.

## What I cut, and why

| Cut | Why | What it would take |
| --- | --- | --- |
| Messages inside the table's footer | The footer has no place for one | A status bar per page |
| Picking rows one by one to ask "Why flagged?" | The view, the kind and the search already narrow the rows | A tick column on the review table |
| A model's answer in "Why flagged?" | The rules give every reason already, and work with no key | One model call on the rows asked about, drawn from the day's allowance |

## How I worked with my agent

I decided the rules; the agent profiled the files, proposed each rule with its rows, built it and tested each
version, and I checked on each version's frozen copy. Browser and server run one pure `review`, so the preview and
the confirm cannot disagree.

## To make this production-ready

1. Sign-in hardening: a second factor or passkeys, email verification and reset.
2. Files past a few thousand rows: the review is computed in the browser.
3. A full history of every change to an item, beyond the one copy a replace keeps for its take-back.

## With another hour

Search, sort and filters of Activity and People kept in the address; a tick column for "Why flagged?"; the result's
grey line whole on a phone; a test for two rows of one file replacing the same SKU; the dark theme looked at on the
new screens.

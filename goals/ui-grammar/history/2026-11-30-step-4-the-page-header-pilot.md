---
type: History
title: "Step 4, the pilot's page header: the parts, the one markup change, and what was seen on screen"
description: What step 4's status cell would say beyond its word, the kit's PageHeader as a flat compound with its skeleton beside it, Views in a file of its own, the six callers, what two reviewers found, what was typed and measured on screen, and the loading defects met on the way that are not this step's.
from: goals/ui-grammar
---

# The pilot's page header, 2026-11-30

Step 4's status cell in [PLAN.md](../PLAN.md) was `doing` until Benjamin read its pull request (step 5); he
[said the grammar stands](../../../explorations/module-taxonomy/decisions/2026-11-30-the-ui-grammar-stands-as-the-pilot-shows-it.md) the same day. The branch was built on step 3's before that one merged.

## The parts

```
packages/foundation/ui-system/ui/src/
  PageHeader.component.tsx   PageHeader, PageHeaderContent, PageHeaderTitle, PageHeaderLine,
                             PageHeaderActions, PageHeaderSkeleton
  Views.component.tsx        Views, ViewsSkeleton            (key @inventory/ui/Views)
  Skeletons.component.tsx    lost the two skeletons above; TablePageSkeleton imports them
packages/foundation/ui-system/ui/test/PageHeader.test.ts
```

A call, as People writes it:

```tsx
<PageHeader>
  <PageHeaderContent>
    <PageHeaderTitle>People</PageHeaderTitle>
    <PageHeaderLine>{line}</PageHeaderLine>      or  <PageHeaderLine loading />
  </PageHeaderContent>
  <PageHeaderActions>
    <AddPersonDialog />
  </PageHeaderActions>
</PageHeader>
```

- Every part is a named function whose name starts with the stem, with a `<Component>Props` type and a `data-slot`
  (`page-header`, `page-header-content`, `page-header-title`, `page-header-line`, `page-header-actions`, `views`,
  `views-skeleton`). No part takes `className` or other props: no screen can restyle the house header.
- `PageHeaderLine loading` draws the bar the header drew before in the same 20 px, so the line keeps its height.
  `LineSkeleton` is no longer exported.
- `PageHeaderSkeleton` keeps its props (`title`, `line`, `action`) and is drawn from the header's own parts, so the
  two cannot drift apart. Its action placeholder is a bare bar, not inside `PageHeaderActions`.
- Six callers changed: People, Items, Upload, Match, Result, Activity. Items no longer passes the word "loading" to
  say its line is on its way; it writes the part, as People does.

## What a person sees differently

Compared after taking `data-slot` out, every caller draws the markup it drew before, with one exception, which is
deliberate: the skeleton's title block gains `basis-60`, which the header always had. On a phone the skeleton's
action bar is now under the title, where the real action is.

That change alone moved a jump from one person to another: before, the Items skeleton on a phone matched a viewer
(no action) and missed an editor (82 px against 134); after, the reverse. So the shell (`Workspace.component.tsx`)
now holds a place for a page's action only for the person who gets one: an editor on Items, an admin on People.
People's skeleton never held one before, which was the same jump for an admin.

## What the reviewers found

Two readers: the grammar, and the markup (by rendering the commit before and comparing). One finding held and is
fixed: Items kept the old form's "loading" string. Noted and left, each a ruling for step 5 or step 6:
`PageHeaderContent` is a level the snippet Benjamin was shown did not have; `ViewsSkeleton` has a slot of its own
and `PageHeaderSkeleton` has none; the skeleton's action bar sits outside `PageHeaderActions`; `PageHeaderLine`
allows an empty line. The test's "before" literals were confirmed against a render of the commit before.

## Seen on screen

On `http://localhost:5174`, step 3's head `a8d06644` with this step's changes, in a headless browser, signed in as
Dana Whitfield (admin) of Example Works (test), from a real import of the messy sample:

1. People at 1440: read "People" and "Example Works (test) · 3 people"; "Add a person" on the title's row (both
   at y 68). At 390: "Add a person" under the title (y 134), the title not cut, nothing past the edge.
2. Items before any import: "Items", "0 items", "Import a file", then "No items yet. Import a file to create them."
3. Upload: "Import items", ".csv or .xlsx", no action.
4. Pressed "Use items_messy.csv", then the Match tab: "Match columns", "items_messy.csv · 15 of 15 fields matched",
   "Review 200 rows" on the title's row at 1440 and under it at 390.
5. Pressed "Review 200 rows", then "Import 155, skip 45"; the dialog read "Import 155 items? 45 items won't be
   imported (Needs a decision 24, Cannot import 21)"; pressed "Import 155 items". Result: "Imported
   items_messy.csv"; four actions, only "View items" filled and last; views Not imported 45, Imported 155, Already
   there 0, All 200.
6. Items after the import: "155 items". With the items held on the network, the line was a bar in the same 20 px
   box, the header 82 px before and after, and what sits under the header did not move.
7. With each page's code held: the skeleton's header and the real one have the same box on People and Items at
   1440 and at 390, for Dana (admin: 134 px on a phone, the action's bar under the title at y 134) and, after
   switching to Priya Raman (viewer) in the user menu, for her (82 px, no action and no bar held for one). What
   sits under the header did not move on either page. Activity's was measured at 1440 only: 60 px both.
8. The dark theme at 390 on People: the line at about 7.8 to 1 on the background.
9. By keyboard on People: Tab reaches "Add a person" after the theme switch, Enter opens the dialog, Escape puts
   focus back on the button.
10. One `h1` on every page; no console error or warning.

Nothing was set by hand, and no stored row was edited. The dev database of Example Works (test) now holds that
import of 155 items.

Not seen on screen: the header after "Take back this import", the editor (Marcus), the second organization, a
production build with hashed chunks, a screen reader on the loading line.

## Met on the way, not this step's

Each was there before this step and is left as it was:

- **The table jumps 54 px when its toolbar arrives** on Items and People at 1440: the loading state has no search
  and filter bar. The Items loading table also draws 9 columns against 8 real ones, and scrolls sideways.
- **The Result step's line is cut** to "Dana Whitfield · Nov 30, 2026, 2:14 AM · 20 values fixed for you in ..."
  at 1440, with no way to read the rest: four actions leave the title block 434 px.
- **The Result step's skeleton** has no `h1`, and its header grows from 134 to 222 px at 390 when four actions
  take the place of one bar.
- **The Activity skeleton draws 2 view bars** against 3 real views. Nothing moves.
- With the browser set to prefer dark, the app stays light until "Switch to dark theme" is pressed.

---
type: History
title: "Activity and past imports keep their table preferences in the address"
description: "Step 9, line 2. Separate address keys for Activity lists and the Upload step's list of past imports."
---

# Activity and past imports keep their table preferences in the address

The [People work](2026-12-03-step-9-line-2.md) added the phone Sort menu and kept People's own table in the
address. Activity now keeps its selected list in `view`. Decisions, Events and Imports each have their own
prefix on the existing table query parameters. Upload's past-import list uses `pastImports`. Returning to
another list does not copy the previous list's search, sorting or filters.

In the local app, imported `items_messy.csv` into an empty database. At desktop width, searched Imports for
`messy`, switched to Events and searched for `uploaded`. Reopening that address selected Events and showed
only the upload event. Switching back to Imports at 375 px restored `messy`. Opened Sort, added File ascending
and selected the Imported status. Reopening the address showed Imports selected, `messy` in Search imports,
Sort 1, Status Imported and the file's card. On Upload, searched Imported before for `missing`. Reopening
`/?pastImports.search=missing` still showed no matching rows.

The ListTable tests prove that a fresh registry reads a named table's search and order alone. The session tests
passed after removing the old member-scoped Activity selection, which now comes from the address.

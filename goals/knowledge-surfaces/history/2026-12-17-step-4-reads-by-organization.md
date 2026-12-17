---
type: History
title: Step 4 reads the knowledge rows by organization
description: A review of #2098 found every read decodes all organizations' streams before filtering; step 4, which puts the reads behind routes, gives knowledgeRow an organization column.
---

# Step 4 reads the knowledge rows by organization

CodeRabbit's review of [#2098](https://github.com/beep-effect/inventory-import/pull/2098) found that the row store's
`rows` reads and decodes every stream of a projection in D1, and the queries then keep one organization's. The
organization id sits inside the JSON `state`, so SQL cannot filter on it.

Step 4 adds the routes that first read these rows over HTTP. It also gives `knowledgeRow` its own organization column
and the port's `rows` an organization, so a page decodes one organization's streams only. Until then the rows are
the repository's own work items, a few hundred streams at most.

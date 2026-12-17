---
type: History
title: Step 4 keeps a work item's proposal row under D1's row limit
description: A review of #2098 found a work item's proposals are one JSON row with no cumulative cap, so about 251 notes of 2,000 code points pass D1's 2,000,000-byte row; step 4, which first takes proposals from people, splits or bounds the row before it does.
---

# Step 4 keeps a work item's proposal row under D1's row limit

CodeRabbit's review of [#2098](https://github.com/beep-effect/inventory-import/pull/2098) found that `ProposalRows`
keeps every proposal of one work item in one `knowledgeRow`, as the JSON of its `ReviewStream`. Each note is capped
at 2,000 code points (`Note.value.ts`), but the row is not: about 251 notes at that length pass D1's limit of
2,000,000 bytes for one row, and from then on every write to that work item fails.

Nothing takes proposals from people before step 4: the proposing routes, the CLI and the MCP tools come in steps 4 and 5.
Step 4 therefore stores the review stream so that one work item cannot outgrow a row before it opens the proposing
route. Either one row for each proposal beside the stream's head, or a bound on what one work item keeps. A bound
is a threshold, so it is Benjamin's to set; one row for each proposal needs none.

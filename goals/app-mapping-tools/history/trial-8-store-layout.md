---
type: History
title: Trial 8, the store's layout
description: The same sample of the own app's map written three ways and put to Claude Code nine times; JSON files queried with DuckDB read the fewest tokens with every answer right, so the store keeps its JSON files and map validate rebuilds the tables DuckDB reads.
---

# Trial 8, the store's layout

## Result

**JSON files queried with DuckDB won.** Over three rounds, the agent read a mean of 197,156 input tokens from the
DuckDB layout, against 275,945 from Open Knowledge Format Markdown and 337,202 from the folder with an `index.json`.
It answered every question right in all three DuckDB runs (15 of 15). The Markdown layout won one round on tokens
(233,477 against 239,709), and in that round it led question 2 with the wrong count, so it missed the "every answer
right" bar there.

So the store keeps the JSON files the map commands already write, and `map validate` rebuilds a `tables/` folder of
row files, one JSON array a table, which `map query` loads into DuckDB. `@beep/app-map` takes `@duckdb/node-api`
from the root catalog itself, as `@beep/agent-record` does; it does not import `@beep/duckdb`.

## The sample

All of it is the own app, read from where the earlier walks left it, outside the repository:

- **States.** The explorer walk's graph (16 states, 28 transitions), the one
  [the Claude Code walk](2026-12-05-explorer-walk.md#result) wrote.
- **Components.** The signed-in walk's report from [trial 5](trial-5-fibers.md#the-signed-in-walk): 449 entries,
  67 components.
- **Operations and shapes.** The explorer walk's own HTTP archive, scrubbed by
  `bun run beep map scrub --manifest` (with an empty secret list: that session's secrets are gone, so its by-value
  check had nothing to look for; cookies and authorization headers were dropped as always), then
  `bun run beep map shapes` on the scrubbed bundle: 9 response shapes and an OpenAPI document of 12 operations. The own
  app speaks no GraphQL, so its operations are the OpenAPI document's, not `map operations`' report.

The raw parts (snapshots, screenshots, the archive) stayed in the walks' raw folders; the sample and the three
layouts were written to a trial folder beside them, outside every repository.

## The three layouts

Each carries the same facts, and a `README.md` that says where to start.

| Layout | Files | Bytes | Start |
| --- | --- | --- | --- |
| Open Knowledge Format 0.2 Markdown: one concept a state, component, operation and shape, an `index.md` a folder | 110 | 48,048 | `index.md` |
| JSON files queried with DuckDB: five tables (states, transitions, components, operations, shapes) | 6 | 67,058 | the README's query line |
| A folder with an `index.json` listing every file with the fields that find it, one JSON file an item | 106 | 62,234 | `index.json` |

DuckDB was reached through a throwaway query file in the session's scratch folder (outside the repository, never
committed) that loaded `@duckdb/node-api` from the workspace; the package's own `map query` replaces it.

## The five questions

1. From the `/people` page with nothing open over it, which action opens an alert dialog, and what is that dialog's
   name? (`click button "Remove Marcus Oyelaran"`; "Remove Marcus Oyelaran?")
2. How many distinct states did the walk record on the route `/people`? (8)
3. Which variants (data-variant and data-size) of the `button` component were captured? (six: default/default,
   outline/default, outline/icon, outline/sm, ghost/sm, link/sm)
4. Which fields does each element of the response body of `GET /api/v1/people` have, and which are required?
   (`email`, `joinedAt` as a date-time, `memberId`, `name`, `role`; all five)
5. Which operations under `/api/v1/imports` does the operations list hold, and which `/api/v1/imports` route has a
   captured response shape but no entry in that list? (`changes`, `confirmed`, `open`, `past`, each a GET;
   `GET /api/v1/imports/:id`)

The questions join the parts: 1 and 2 are the graph, 3 the components, 4 the shapes, 5 the operations against the
shapes.

## The runs

Each run was a headless Claude Code 2.1.340 session, started in the layout's folder in the background, one at a time:
`claude -p <the prompt> --model claude-opus-5-5 --settings '{"effortLevel":"medium"}' --output-format stream-json
--verbose`, with no MCP server, the tools Read, Glob, Grep and Bash, and the same prompt for all three. Tokens are the
result event's usage: input, cache writes and cache reads added up, which is every token the model read over the run.
"Grown" is the last turn's context less the first's, the part the store and the agent's own words added.

| Round | Layout | Turns | Tool calls | Input tokens | Grown | Output | Answers right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Markdown | 5 | 4 | 298,666 | 5,766 | 1,064 | 5 |
| 1 | DuckDB | 3 | 2 | **175,374** | 6,234 | 1,182 | 5 |
| 1 | index.json | 6 | 5 | 354,394 | 5,779 | 917 | 5 |
| 2 | Markdown | 4 | 3 | **233,477** | 5,364 | 840 | 4 |
| 2 | DuckDB | 4 | 3 | 239,709 | 7,374 | 726 | 5 |
| 2 | index.json | 6 | 5 | 360,588 | 7,443 | 1,323 | 5 |
| 3 | Markdown | 5 | 4 | 295,693 | 5,576 | 1,063 | 5 |
| 3 | DuckDB | 3 | 2 | **176,386** | 7,243 | 658 | 5 |
| 3 | index.json | 5 | 4 | 296,625 | 6,886 | 1,154 | 5 |

Totals over the three rounds: DuckDB 591,469, Markdown 827,836, `index.json` 1,011,607.

Round 2's Markdown run answered question 2 "2 distinct states ... with nothing open over it" and added that the
total on `/people` "is 8": it answered a narrower question first, so it is counted wrong.

## What the numbers say

The store's own bytes decide little: every layout added 5,000 to 7,500 tokens of context, and DuckDB's added the
most, because one query returned whole rows. What decides is the number of turns, since each turn reads the session's
56,000-token start again. With DuckDB the agent read the README and then put all five questions in one batch of SQL;
with the other two it opened an index, then the files the index named, a turn each. A store an agent questions in one
turn is the cheapest, and a query language is what lets it.

## Not checked

- One sample, one app, one harness and one model. A store many times larger would read differently: the Markdown and
  `index.json` layouts grow with the files opened, DuckDB with the rows returned.
- The sample's operations are the OpenAPI document's; a GraphQL target's `map operations` report was not in it.

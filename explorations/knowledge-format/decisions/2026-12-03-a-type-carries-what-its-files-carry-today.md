---
type: Decision
title: "A type must carry what every file of it carries today, may carry what some carry, and nothing else"
date: 2026-12-03
state: answered
reversal: "Tighten one type by a decision of its own (a required `status` on every standard, a closed list of tags), fixing the files in the same pull request."
---

Question: what must each document type carry when step 4 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) writes its schema?

Answer: as the files are today. A key every file of the type has is required; a key some have is allowed; any other key is refused. `tags` stay free words. Step 4 changes no file beyond the 22 `type:` lines of [the fifteen types](2026-12-03-fifteen-document-types.md). "I chose; the agent recommended the same."

| Type | Must carry | May carry |
| --- | --- | --- |
| Decision | title, date, state | reversal, supersedes |
| History | title, description | date |
| Reference | title, description | tags |
| Research | title, description | tags |
| Plan | title, description | |
| Goal | title, description, status, from | |
| Standard | title, description | tags, status |
| Brief | title, description | |
| Exploration | title, description, status, stage, next | |
| Capture | title, description | |
| Decisions | title, description | |
| Index | title, description | |
| Guide | title, description | tags, status |
| Note | title, description | tags |
| Glossary | title, description | tags |

The keys that other steps add, move or remove join each schema in their own step and are left out of the table: `from`, `about` and `carriedFrom` (step 6), an exploration's `goals` (step 7), `decides` (step 8), the who-chose fields, `confirms` and `superseded_by` ([`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md)). Until its step, a key in use today stays allowed where it is used.

Rationale: the schemas then describe what is there, the check starts clean, and a misspelt or invented key fails from that day. Rejected: also requiring `status` on every `Standard` now (three of 38 have none).

If the step's own count of a type's keys differs from this table, the count is right: the step reports the difference and builds from the files.

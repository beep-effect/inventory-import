---
type: Decision
title: "Move 3, Q2: the browser's calls for Confirm, Take back and Remove"
date: 2026-11-29
state: answered
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Which call does a browser make for Confirm, Take back and Remove? Decision 31's list of what stays HTTP names none of them, and "The contract and the ports" gives each a handler that reads D1 and then sends through the server Api, which a browser never reaches. | Three HTTP endpoints stay on `/api/v1` with new, smaller payloads (`seen`, `shown`, a command id), their handlers reading D1 and then sending the command; the handlers run in the model's Worker, behind the site's forwarding route; the browser sends a command on the member Api and a reaction does the D1 work after | "Three HTTP endpoints" |

I chose; the agent recommended the same. Confirm, Take back and Remove each stay an HTTP endpoint on `/api/v1`, behind
`SameOrigin` and the role check already in front of them. Each takes a smaller payload (`seen`, `shown`, a command id),
reads D1 first (Remove asks whether an item or a replace is in force), and then sends `ConfirmImport`,
`TakeBackImport` or `RemoveImport` through the server Api. Decision 31's list of what stays HTTP gains these three
lines. `RecordSuggestion` stays on the server Api until move 5, sent by the suggest handler. Rejected: the handlers in
the model's Worker, and a member-Api command with a reaction (it adds commands and events the brief does not have).
Asked as Q2 of `research/09-move-3-against-the-code.md`; it unblocks catalog-04, 16, 20, 24, host-18, 19, 21, web-09,
11, 15, 25, 26, 27, 28, tests-19, 22 and 25. Reverse: a new decision by him.

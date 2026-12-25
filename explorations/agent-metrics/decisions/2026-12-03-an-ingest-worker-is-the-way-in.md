---
type: Decision
title: "A writer reaches the bucket through an ingest Worker, with a token of its own"
date: 2026-12-03
state: answered
reversal: "Give each writer a scoped R2 token and retire the Worker; the files in the bucket do not change."
superseded_by:
  - "explorations/agent-metrics/decisions/2026-12-24-a-bucket-for-each-client-with-no-worker#the client stores and the private store"
---

Question: how does a writer (my machine, later a teammate's, or CI) get data into the R2 bucket? The repository is public, so anything given to GitHub Actions lives in a public repository's settings.

Answer: an ingest Worker. A small Cloudflare Worker sits in front of the bucket. Each machine and CI holds its own revocable token; the Worker stamps who sent each file and only ever appends. "I chose; the agent recommended the same."

Rationale: nobody holds bucket keys; enrolling a teammate is issuing a token, which is the "one command" of [me now, team-shaped](2026-12-03-me-now-team-shaped.md); who sent a file is what the Worker saw, not what the sender says; and it is built with the Alchemy stack already here. It settles "how a machine is given its credentials", left open by [the record is files on R2](2026-12-03-the-record-is-files-on-r2.md). It costs one more deployed thing to keep alive. Rejected: scoped R2 tokens (a token can overwrite and delete, and the sender names itself); only my machine writes (outcomes stop when it is off, and a teammate cannot join).

Narrowed the same day: the Worker appends for every writer and deletes only for the erase command, under a token of its own ([kept and erased by command](2026-12-03-kept-and-erased-by-command.md)).

Not settled by this: who reads, and how a reader (the MCP server, the out-of-band agent, a person's DuckDB) is let in.

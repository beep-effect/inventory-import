---
type: Decision
title: "The team's record is open-format files on Cloudflare R2, read by whatever engine"
date: 2026-12-03
state: answered
reversal: "Point the collectors at another object store or a server; the files are Parquet and JSONL and copy as they are."
---

Question: where does the shared record of agent sessions live? One DuckDB file takes one writing process (`fcntl` lock, `src/common/local_file_system.cpp` in the DuckDB checkout), so several machines cannot share one; the team's record must be something else, with DuckDB as an engine that reads it.

Answer: files on Cloudflare R2. Each machine appends open-format files (Parquet, raw JSONL) to a bucket beside the app's Cloudflare stack, and any engine reads them. "I chose; the agent recommended the same."

Rationale: the record is then no tool's private format, which is what "agnostic and decoupled from the specific implementations" asks: DuckDB, Phoenix or a successor is a reader or a view, and replacing one migrates nothing. No server has to stay alive, and a teammate off the tailnet can send. It costs bucket credentials per teammate and a compaction job. Rejected: one service on dankserver (every teammate on the tailnet, one host to fail); a DuckDB on each machine with only summaries shared (no drill-down across the team); waiting for the research.

Not settled by this: whether a table format sits over the files (DuckLake, Iceberg through R2 Data Catalog) or they stay plain partitioned Parquet; how a machine is given its credentials; encryption at rest; retention.

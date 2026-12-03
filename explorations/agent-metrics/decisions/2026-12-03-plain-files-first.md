---
type: Decision
title: "No table format at first: raw files under one prefix, rebuilt tables as partitioned Parquet under another"
date: 2026-12-03
state: answered
reversal: "Register the same Parquet files in DuckLake or an Iceberg catalog; the files do not move."
---

Question: does a table format sit over the Parquet files on R2 from the start? Checked in [report 02](../research/02-the-field.md): DuckLake needs a Postgres catalog once several machines write, and Cloudflare's managed Iceberg catalog does compaction itself but is untested with our files. Our writes are append-only new sessions through [the ingest Worker](2026-12-03-an-ingest-worker-is-the-way-in.md).

Answer: plain files first. Raw files under one prefix, rebuilt tables as date-partitioned Parquet under another, a small manifest per upload. DuckDB reads them with a glob. "I chose; the agent recommended the same."

Rationale: nothing else has to run, and either format can adopt the same files later. It settles the question [the record is files on R2](2026-12-03-the-record-is-files-on-r2.md) left open. It costs transactions and time travel, and compaction is a command we write. Rejected: DuckLake now (a Postgres kept alive as the catalog, the server the R2 decision avoided); Cloudflare's managed Iceberg (a proprietary service whose names are still changing, with DuckDB writing our tables to it untried).

Reopened when: two writers need to change the same table at once, or a reader needs a table as it stood on a past day.

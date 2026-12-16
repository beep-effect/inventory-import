---
type: Decision
title: "Agent memory stays in harness files and is copied into DuckDB for analysis"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Files source, DuckDB copy"
  - "Event log source, DuckDB reads it"
  - "DuckDB is the store"
recommended: "Files source, DuckDB copy"
answer: "Files source, DuckDB copy"
---

# Agent memory stays in harness files and is copied into DuckDB for analysis

I chose; the agent recommended the same.

## Question

Where is an agent's own memory written, and what is DuckDB's part?

I was first asked where the memory lives (in each harness and read here, stored here as a kind, or synced in from
harnesses) and answered outside those options: "We want to collect the data for deeper analysis this is important
for this whole system. Duckdb is useful here." The agent then offered three readings of that, and I chose one.

## Answer

Each agent keeps writing its memory in its own harness's files. A collector copies every version, with the
session that caused it, into DuckDB. The DuckDB store is a copy for analysis that can be rebuilt from the files;
nothing is written to it as the first place.

## Rationale

Collecting this data matters to the whole system: dreaming, the evals and the review measures all read it. My two
beep-effect rulings, as [research 24](../research/24-kinds-lane-opus-local-sources-and-prior-art.md) cites them,
stay as they are: file memory is the memory layer, and no product table backs an agent's memory.

## Rejected options

- **Event log source, DuckDB reads it**: every harness would have to write through this system's commands.
- **DuckDB is the store**: one writer at a time, and agents lose plain files they can search and edit.

## What this changes

The design listed DuckDB among the things left for later
([design 06](../design/06-build-vendor-and-phased-plan.md)). It now has a named job. Which goal builds the
collector is not decided here.

## How to reverse

A new decision that names another source of truth for agent memory.

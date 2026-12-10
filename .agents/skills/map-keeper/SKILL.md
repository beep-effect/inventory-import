---
name: map-keeper
description: Keep a target app's map store whole and question it. Run `bun run beep map validate` after any map command wrote to the target's map folder (it checks every file against its schema, refuses raw captures and secrets, and rebuilds the DuckDB tables and the capture manifest), then answer questions about the map with `bun run beep map query --sql`. Use when a walk, a components run or a shapes run has finished, when asked what a mapped app holds (its states, components, operations, shapes), or before a map's findings are written anywhere. Not for walking an app (use explorer) or for testing this repository's app (use the qa sub-agent).
---

# Map keeper

The map store is the target's map folder (`folders.map` in the target file), outside every repository. The map
commands write its parts; `map validate` keeps them whole and rebuilds the five tables that `map query` reads with
DuckDB, the layout [trial 8](../../../goals/app-mapping-tools/history/trial-8-store-layout.md) chose: an agent that
asks its questions in one batch of SQL reads the fewest tokens.

## 1. What the store holds

| File | Written by | Part |
| --- | --- | --- |
| `states.json`, or a `*.states.json` named with `--graph` | `map state` | the walk's state graph |
| `components-<run>.json`, `tokens-<run>.json` | `map components` | each component, variant and state, with its screenshot's path and hash; the design tokens |
| `shapes.json`, `<Name>.schema.json`, `<Name>.ts`, `openapi.json` | `map shapes` | each body's JSON Schema and Effect Schema module; the OpenAPI document |
| `tables/*.json`, `manifest.json` | `map validate` | the five tables; the path and hash of every raw file the store names |

Nothing else belongs there. Raw captures (HARs, traces, videos, screenshots, clips, session files, browser
profiles) stay in the raw folder (`folders.raw`); the store names them by path and hash only.

## 2. Validate after every write

```sh
bun run beep map validate --target <target.json>
```

It prints a report and fails when the report lists a finding:

| Finding | Means | Do |
| --- | --- | --- |
| `RawFile`, place `Store` | a raw capture sits in the store | move it to the raw folder; never delete a capture someone else made without asking |
| `RawFile`, place `Repository` | the repository tracks a HAR, trace, video, session file or browser profile outside a fixture folder | stop and tell the person: it must leave git's history too, which is theirs to decide |
| `UnknownFile` | a file no map command writes | move notes beside the store, not in it. A graph's `.<graph>.lock` and a write cut off before its rename (`.<name>.writing`, or `.<graph>.<id>.writing`) are no finding: the next write of that part replaces a cut-off one, and a cut-off graph write is looked through for secrets like any part |
| `Undecodable` | a part does not decode with its schema | run the command that writes it again; never edit a part by hand. A state graph is the exception: `map state` refuses a graph that does not decode, so running it again repairs nothing. Put back a copy that decodes, or move the broken graph out of the store (outside every repository, to keep it) and record the walk again from its saved snapshots |
| `SecretValue` | a value of the target's secrets is in a file, plain, URL-encoded or base64 | stop; the file must not leave the machine. The report names the file, the byte and the secret's hash, never the secret |
| `RawReferenceInRepository` | a part names a raw file inside a Git repository | move the raw file out, then write the part again from its new place |

Only a store with no finding gets new tables and a new `manifest.json`; until then `map query` reads the last good
ones. `--repository <folder>` names the repository whose tracked files are checked (by default the current folder's,
so run it from this repository's root).

## 3. Question the map

```sh
bun run beep map query --target <target.json> --sql "<one DuckDB statement>"
```

The statement sees five tables and nothing else; it can read no file and write none.

| Table | Columns |
| --- | --- |
| `states` | `graph`, `id`, `route`, `overlayRole`, `overlayName` (null when nothing is open), `tabs` (list), `links` (list), `seenAt` |
| `transitions` | `graph`, `fromState`, `toState`, `action` |
| `components` | `report`, `component`, `rule`, `variant` (JSON text, keys sorted), `state` (Rest, Hover, Focus), `route`, `fiber`, `shot`, `shotSha256` |
| `operations` | `document`, `method`, `path`, `responses` (list of statuses) |
| `shapes` | `name`, `operation` (`GET /api/v1/people`), `part` (Request, Response), `samples`, `jsonSchema`, `effectSchema`, `schema` (the JSON Schema, as JSON text) |

Ask everything in one statement where you can: a `UNION ALL` of labelled rows, or one query a question joined by
`state`'s id or the operation's text. Trial 8's agent answered five questions in one call.

```sql
select 'people states' q, count(*)::varchar a from states where route = '/people'
union all
select 'button variant', variant from (select distinct variant from components where component = 'button')
union all
select 'shape without operation', s.operation from shapes s
  left join operations o on s.operation = o.method || ' ' || o.path where o.path is null
```

A shape's `operation` names its route as a template (`GET /api/v1/imports/:id`), while an OpenAPI document may
name the same operation by a path it saw (`/api/v1/imports/123`) or a template of its own (`{id}`): the join above
matches literal paths only, so a templated shape it lists may have an operation all the same. Compare the two by
their segments, any `:name`, `{name}` or id-like segment matching any other, before calling a shape unmatched.

`json_extract_string(variant, '$.data-variant')` reads one variant attribute. A shape's root is often an array whose
items name a definition: `json_extract(schema, '$.definitions')` lists the definitions, each with its `properties` and
`required`.

## 4. What may leave the machine

A target's store, its tables and its manifest stay outside every repository. This repository's own app is the one
exception, and only its findings, counts and hashes are written here (a goal's `history/`), never a table or a
screenshot. Run `map validate` last, before writing any finding down: a finding read from a store that fails is not
a finding.

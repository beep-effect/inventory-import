# @beep/duckdb

Read date-partitioned Witness tables with DuckDB.

## Use

```ts
import * as WitnessTables from "@beep/duckdb/WitnessTables"
```

## Boundaries

Query the selected snapshot. The ingest Worker owns the original record.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/WitnessTables.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)

# @beep/agent-record-ingest

Receive coding-agent records in an append-only R2 Worker.

## Use

There is no public API for other packages to import. Run `bun run test` here to exercise the ingest handler.

## Boundaries

This endpoint accepts writes. Read records through the Witness services.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Manifest](package.json)
- [Package conventions](../../../docs/standards/new-packages.md)

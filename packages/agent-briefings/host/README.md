# @inventory/agent-briefings-host

Serve repository-scoped Witness queries and briefings to an MCP client.

## Use

With the workspace binaries on PATH, run `agent-briefings-host --help` to inspect the available options. Configure the MCP client to pass `--repository owner/name` and `--worker` with the record Worker origin.

## Boundaries

Supply the enrolled repository and Worker origin. Standard output carries MCP messages.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/bin.main.ts)
- [Command reference](../../../docs/commands.md)

# @beep/agent-record

Capture coding-agent activity locally and prepare redacted records for ingestion.

## Use

With the workspace binaries on PATH, run `agent-record --help` to inspect the available options.

## Boundaries

Keep raw evidence local and use enrollment settings to choose the destination.

The briefing rebuild stages enrolled Witness partitions and digest-verified redacted segments under
`~/.local/share/agent-record`. After the Worker confirms publication, a single rename switches the
`tables` link to the complete generation. The weekly reader resolves that link once for a replay cut.
A missing segment in that generation stays missing, even if a capture queue holds the same digest.

The [weekly service](./systemd/agent-loop.service) requires Bubblewrap at `/usr/bin/bwrap`. On the
rebuild host, keep the rebuild environment in `~/.config/agent-record/outcomes.env` and the private
download directory under `~/.cache/agent-record`. The service sees only the enrollment in that configuration
directory, an empty private cache and a read-only local record. Keep the loop credential in the separate
mode-0600 `loop.env` read by systemd. The [timer](./systemd/agent-loop.timer) still runs weekly.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/bin.main.ts)
- [Command reference](../../../../docs/commands.md)

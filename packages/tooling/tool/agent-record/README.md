# @beep/agent-record

Capture coding-agent activity locally and prepare redacted records for ingestion.

## Use

With the workspace binaries on PATH, run `agent-record --help` to inspect the available options.

## Boundaries

Keep raw evidence local and use enrollment settings to choose the destination.

Each segment is redacted, compressed with zstd and then named by the hash of what is stored. A plain segment from
before compression still opens as it is. Update the checkout that rebuilds, erases and runs the weekly loop before any
checkout that captures: an older reader takes a compressed segment for damaged text.

The briefing rebuild stages enrolled Witness partitions and digest-verified redacted segments under
`~/.local/share/agent-record`. After the Worker confirms publication, a single rename switches the
`tables` link to the complete generation. The weekly reader resolves that link once for a replay cut.
A missing segment in that generation stays missing, even if a capture queue holds the same digest.

The [weekly service](./systemd/agent-loop.service) requires Bubblewrap at `/usr/bin/bwrap`. On the
rebuild host, keep the rebuild environment in `~/.config/agent-record/outcomes.env` and the private
download directory under `~/.cache/agent-record`. The service sees only the enrollment in that configuration
directory, an empty private cache and a read-only local record. Keep the loop credential in the separate
mode-0600 `loop.env` read by systemd. The [timer](./systemd/agent-loop.timer) still runs weekly.

Before running rework queries, the weekly command counts distinct sessions linked by Git facts to
merges with a single attributable session. If those sessions cannot span fourteen whole days or number
fewer than five, and their keys cover all stored candidates, it stops without a private review.
This count is an upper bound. The final gate still requires five confirmed cases of the same pattern.

The weekly command budgets eight minutes from the start of link discovery for rework reads, with at
most thirty seconds per merge. It counts skipped or timed-out reads as unjudged. Explicit
`replay-candidates` runs retain the full evaluation.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/bin.main.ts)
- [Command reference](../../../../docs/commands.md)

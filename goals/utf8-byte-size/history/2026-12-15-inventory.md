---
type: History
title: Where the repository counts UTF-8 bytes
description: Initial consumer census and feasibility of typed checks at 916e243f80.
---

# Where the repository counts UTF-8 bytes

At `916e243f80`, searching production TypeScript for property reads on `encode(...)` and calls to
`Buffer.byteLength` showed 18 direct measurements. Reviewing variables that hold encoded output found one
more in the pax record writer. JSONL also has its own code-unit scan.

| Area | What the size controls |
| --- | --- |
| Catalog and client | D1 pieces and uploads, LIKE patterns and the request kept alive across navigation |
| Model and inventory CLI | Rehearsal snapshots, storage and logical names, SSO metadata |
| Drivers | GitHub truncation notice and output, email line folding, NLP datasets and stream totals |
| Foundation | MCP field tiers, locale issue budgets, in-memory symlink sizes and JSONL offsets |
| Repository tools | Scrub offsets, two Unix socket guards, generated filenames, dump statements and pax length prefixes |

A digest, signature, archive write or truncation that consumes the bytes needs the encoded buffer.
The text position converter also checks scalar boundaries and rejects lone surrogates. Whole-string
measurement replaces lone surrogates with U+FFFD, so the two operations have different contracts.

## Enforcement investigation

Oxlint 1.95.0 accepts JavaScript plugins, but its custom rule context supplies an empty
`sourceCode.parserServices`. Its built-in typed checks can still run through the typed lint profile.
A probe with the installed TypeScript tooling resolved DOM and Node constructors and aliased Buffer
imports separately from shadowed declarations. A binary Buffer argument selected the same signature
as a string. A check must inspect the argument as well as the declaration.

## Migration proof

The 19 sites and JSONL now share one encoder. Numeric boundaries include PAX record lengths, scrub offsets,
JSONL cursor movement and reported dataset statistics. Budget comparisons use Effect ByteSize. The GitHub
truncator still needs its bytes to find the last complete code point. Tests retain independent byte counts.

Run these from the indicated packages with their locked dependencies installed.

| Package | Command | What it checks |
| --- | --- | --- |
| `@beep/text` | `bun run test Utf8` | Compare both views with Node's byte count over arbitrary UTF-16 and explicit malformed pairs |
| `@beep/jsonl` | `bun run test` | Preserve numeric cursor offsets and line boundaries |
| `@inventory/catalog-host` | `bun run test ItemRows.property` | Preserve order, item caps, oversized singleton behavior and the exact decimal megabyte cut |
| `@inventory/catalog-host` | `bun run test:slow Uploads.slow` | Accept 2,000,000 bytes and refuse the extra byte for both headings and rows |
| `@inventory/catalog-domain` | `bun run test ItemSearch` | Measure LIKE patterns against 50 bytes |
| `@beep/repo-cli` | `bun run test:second Utf8ByteSize` | Detect platform calls and allow unrelated receivers and binary consumers |

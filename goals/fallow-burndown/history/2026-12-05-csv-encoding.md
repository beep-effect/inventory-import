---
type: History
title: CSV byte decoding
description: The revisions, coverage scope and boundary cases for the CSV byte validator.
---

# CSV byte decoding

The [opening scan](2026-12-04-baseline.md) measured `firstInvalidUtf8` at 20 cyclomatic and 29 cognitive.
The CSV reader reports the starting byte of a malformed sequence. With a fixed UTF-8 encoding it refuses
the input at that offset. In automatic mode the same offset explains the fallback to Windows-1252.
A UTF-16 byte-order mark selects that encoding directly.

The change separates the leading byte's width from the ranges allowed for the remaining bytes. The CSV behavior
tests exercise both read modes with overlong encodings, surrogate values, a value above the Unicode maximum,
illegal leading bytes and malformed or missing continuations. A valid input crosses each restricted range at
its endpoints and the decoded cell must match the original text.

The [base run](https://github.com/beep-effect/inventory-import/actions/runs/47502898469) checks out `9e8896cb9`.
The [changed-source run](https://github.com/beep-effect/inventory-import/actions/runs/47503074716) checks out
`e517e3834`. Both request the CSV package tests under Vitest 5.1.2 with its matching V8 provider and an Istanbul
JSON map for the package's source. The Fallow health command reads each map against the source that produced it.

---
type: History
title: Shared formatting for CLI reports
description: Consolidate matching column alignment and resource formatting in check history, check records and leftovers.
---

# CLI report formatting

Fallow identified the same column alignment function in check history and leftovers. A second group covered number,
CPU time and byte-size formatting in check history and check records. The leftovers table used the same byte-size
formatter. All copies were still present on `a439443c1`. [Fallow clone groups](https://github.com/beep-effect/inventory-import/actions/runs/47504523135/artifacts/15926482093)

The three commands now share those formatting functions. The first row supplies the columns, each column uses the
width of its widest cell, and the printed line drops trailing spaces. Each command still calculates elapsed wall time
from its own inputs. The check history, check record and leftovers suites exercise the rendered output.

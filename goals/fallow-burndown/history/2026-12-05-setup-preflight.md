---
type: History
title: Infrastructure setup options, token permissions and vault selection
description: Compare setup validation and the choice of a preview password reference on the simulated workstation.
---

# Setup validation and the preview password reference

The simulated workstation suite measured three further functions above the agreed complexity limits
in the infrastructure setup module. Setup measured 14 cyclomatic and 14 cognitive, preview password
resolution measured 12 and 13, and preview token validation measured 8 and 9.
[Hosted source and coverage](https://github.com/beep-effect/inventory-import/actions/runs/47516695197/artifacts/15931108985)

The setup command validates the requested sizes and stage name before reading the configuration.
An unsized dry run still previews every size. The token step checks the active token, its deploy
permissions and its subdomain in that order. Password resolution selects the vault, checks for a
single item, and writes its reference. It reads the item list again after a successful creation.
A list failure, an ambiguous item or a failed creation still stops setup before writing the reference.

The comparison uses the test-only revision `283d19720` and the refactor with identical simulated
workstation fixtures. A new case names the second of two vaults and checks the exact item-list
command, the single lookup, reuse of the existing item and the reference written to the file.

The hosted comparison passed all 82 simulated workstation tests on each revision. Fallow measured
these functions against each revision's own Istanbul map.

| Function | Cyclomatic before → after | Cognitive before → after | Measured CRAP before → after | Coverage before → after |
| --- | --- | --- | --- | --- |
| `setup` | 14 → 6 | 14 → 6 | 14.0 → 6.0 | 100% → 100% |
| `previewPassword` | 12 → 3 | 13 → 2 | 12.3 → 3.0 | 86.8% → 94.1% |
| `tokenChecked` | 8 → 5 | 9 → 4 | 8.0 → 5.0 | 95.8% → 93.3% |

All extracted functions meet both complexity limits. The separate Cloudflare account selection
change in #1276 covers the remaining over-limit function in the module at this revision.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47517723440/artifacts/15932047283) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47517723440/artifacts/15932012472)

---
type: History
title: "Documentation runners after the site cache change"
description: "Two pushes replayed six site tasks. The serial documentation scans still used most of each runner's memory."
---

# Documentation runners after the site cache change

The site replayed all six cacheable tasks on each push. Turbo also checked the installed patches.
The totals below cover Turbo. The whole site jobs took 93 and 83 seconds including setup.

| Task | [51602431529](https://github.com/beep-effect/inventory-import/actions/runs/51602431529) | [51606107783](https://github.com/beep-effect/inventory-import/actions/runs/51606107783) |
| --- | --- | --- |
| lint | b9f1d6f7a970b04c | e17cb4afcd7c55fe |
| examples:write | fa1458c271e85bd5 | 86db4694155bd7c5 |
| encoded:write | af5a32207dd7d0b5 | 8f0f825dafe32995 |
| test | 3e91fe8d411cde1b | 55611c623a9d4bc5 |
| check | 6dd66dc021c137d6 | e285adc300d8029a |
| build | f09bb92d68f44527 | 134c4d20645f7331 |
| Turbo | 1.380 s | 2.084 s |

On those pushes the documentation laws reached 984 and 959 MiB available even with cache hits.
Companion links alone reached 723 and 934 MiB available. Its isolated jobs took 294 and 248 seconds
including setup, so the larger reading replaces the estimate of 177 seconds. Keep the documentation
width at two. Both serial scans now keep parsed trees from the current and previous eight groups,
promoting trees that stay in use. The site releases its source cache after compilation so each
program can release its trees after the last reader.

[The schema job](https://github.com/beep-effect/inventory-import/actions/runs/51570644248/job/159388768541)
reached 415 MiB available with concurrency ten. Its current cap is three with schema operations
separate. Both pushes replayed the cacheable schema tasks. Keep the existing cold estimates for
schemas, documentation and site until forced jobs show their new peak memory and billed minutes.

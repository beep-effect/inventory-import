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
width at two.

## Source cache experiment

[PR run 51611577400](https://github.com/beep-effect/inventory-import/actions/runs/51611577400)
at `8eef194291` retained two batches of source trees and cleared the site's source cache after
compilation. Job time includes setup. Check time comes from the process recorder.

| Job | Job seconds | Check seconds | Least available | Cache results |
| --- | ---: | ---: | ---: | --- |
| Documentation laws | 373 | 330 | 1.1 GiB | 0 of 243 replayed |
| Companion links | 283 | 234 | 986 MiB | Both tasks bypassed cache |
| Documentation site | 420 | 320 | 943.9 MiB | Five hits, patch installation bypassed, build missed |
| Schema laws | 280 | 235 | 482.4 MiB | 0 of 8 replayed, then schema operations missed separately |

Companion links used 13.3 GiB private at peak against 13.4 and 13.1 GiB before. Its elapsed time
also fell between the two earlier readings. The documentation laws used 13.2 GiB private. Earlier
cold jobs 159388768706 and 159417390540 also replayed none of 243 tasks and used 13.3 and
13.2 GiB private in 369 and 274 seconds of check time. Both earlier jobs failed. The pushes above
replayed package tasks, making their total times poor comparisons for a cold run.

The experiment showed no clear reduction in peak memory beyond ordinary variation. The site build
had less available memory than the earlier 1.2 GiB reading. We removed the experimental caches.
One run cannot establish a change in billed minutes.

[The schema job](https://github.com/beep-effect/inventory-import/actions/runs/51570644248/job/159388768541)
reached 415 MiB available with concurrency ten. Its current cap is three with schema operations
separate. Both pushes replayed the cacheable schema tasks. Keep the existing cold estimates for
schemas, documentation and site until forced jobs show their new peak memory and billed minutes.

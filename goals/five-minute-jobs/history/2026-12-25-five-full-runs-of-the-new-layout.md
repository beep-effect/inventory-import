---
type: History
title: "Five full runs of the new layout"
description: "The slowest jobs over five full runs in one night, and what changed because of them."
---

# Five full runs of the new layout

Seconds from a job's start to its end, on 25 December 2026. Each run did all the work: #2367's merge group (A), two
dispatches of a throwaway branch with this goal's later work (B and C), and the first two runs of #2372 (D and E).

| Job | A | B | C | D | E |
| --- | ---: | ---: | ---: | ---: | ---: |
| The search of the other models and the proofs | 77 | 239 | 178 | cancelled | 501 |
| The documentation laws | 326 | 205 | 271 | 286 | 202 |
| The slowest modeling packages | 259 | 240 | 299 | 281 | 277 |
| The documentation site | 297 | 287 | 198 | 252 | 235 |
| The CLI's tests, the second set | 203 | 290 | 177 | 257 | 220 |
| The app's slow tests, the first set | 204 | 172 | 261 | 178 | 278 |
| Drivers | 196 | 195 | 199 | 249 | 206 |
| The other modeling packages | 184 | 167 | 222 | 190 | 206 |

The documentation laws and site have the work of #2372 from B on, and the site's shared programs from C on.

- **One job was slow every time.** The slowest modeling packages had a median of 277. `@beep/annotation`, whose tests are
  69 seconds of one worker, now runs with the other modeling packages, the lightest of the package jobs. Neither job has
  been timed with the change.
- **The search of the other models grew with the access model**, from C to E. It is told in
  [its own note](2026-12-25-the-access-models-search.md).
- **The rest move with the runner.** The same job took 172 and 278 seconds for the same work, so five runs give no p95.
  The census reads that over at least 20.

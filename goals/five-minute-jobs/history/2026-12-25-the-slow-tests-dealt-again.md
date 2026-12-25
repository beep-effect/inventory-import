---
type: History
title: "The slow tests, dealt again"
description: "Why the app's third set of slow tests went over the limit in the first hours of the measured window, how the files are shared out now, and what the first night took."
---

# The slow tests, dealt again

The measured window began on 25 December at 09:59 UTC. By 15:11 one job had failed it by its own weight: the app's
third set of slow tests took 324 seconds at the 95th percentile in 13 merge groups and 310 in 26 pull requests. Its
median in merge groups was 221 before the window.

Nothing in CI had changed. The app's tests had. `ConfirmRefusedAfterModel` grew from 6 tests to 14 that day, about
twice the time, and it stood in the set that already had the most work. It was also missing from the list of files that
start first, so it began late and ended after the others.

## The app's slow tests

The sum of each file's median time, over the merge groups and pull requests from 13:43 to 14:41 UTC:

| Set | Before, seconds of tests | Now, from the same times |
| --- | ---: | ---: |
| First | 217 | 405 |
| Second | 403 | 403 |
| Third | 655 | 424 |
| Fourth | 384 | 427 |

`ConfirmRefusedAfterModel` and `ConfirmRevision` go to the first set, where two of three workers stood idle for most of
the job. `TakeBackCutOff` goes to the fourth. The list of files that start first is written again from the same runs.

Three workers share each sum, so a set of 405 to 427 seconds should end about when the second does now: 158 to 211
seconds of tests, and about 46 more for the runner's setup.

## Two jobs close to the limit

Neither was over. A new split starts the window again in any case, so both are eased in the same change.

- **The CLI's second set** had a median of 245 seconds, and 279 at most in 10 merge groups. The tests whose names start
  with Pr and Re, 63 seconds of them, run with the first set, whose median was 208.
- **The modeling packages** had a median of 260 seconds in 8 forced runs. `@beep/nlp-processing` and `@beep/mcp-kit` run
  with the other workspaces, whose median was 186.

The jobs of a forced merge group stay 41.

## One slow machine

In run 51779417811 the ledgers with the code's laws took 400 seconds. Each of its laws took about twice as long or more
than in three other runs, whatever it checks, and the job used 1,144 seconds of processor time against 403 to 599 in
five others. The job was also red: `tags:check` refused four lines of the branch. That does not explain the time. The
branch's next run read the same ledgers whole and took 227 seconds, 619 of processor time. So it was the machine, and
the 95th percentile is there to leave one such run out. The laws stay as they are.

## The first night

Run 51772080330, the first scheduled night on this layout: 54 jobs, all green, 273 seconds at most. The longest was the
app's third set, so that one goes down too.

## The new split's first run

Run 51806253116, every job green. The first set took 267 seconds and the fourth 266, both on machines about 30% slower
than the median by the files that did not change set. The second took 209 on an ordinary machine, and the third 159 on
one about 30% faster. Taken together the four are close to even. By the slowest machines seen so far, a set can grow by
about 13% before it reaches 300.

## The window starts again

When `main`'s push run for this change has ended. The sets are fixed lists, so tests added to one file can bring this
back. The census names the job when they do.

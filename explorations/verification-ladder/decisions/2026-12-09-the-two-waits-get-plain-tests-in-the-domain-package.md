---
type: Decision
title: "The two waits get plain tests in the domain package"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Two plain tests in the domain package"
  - "Make the replay a goal"
  - "Both: tests now, replay goal later"
  - "Record the gap only"
recommended: "Two plain tests in the domain package"
answer: "Two plain tests in the domain package"
---

# The two waits get plain tests in the domain package

I chose; the agent recommended the same.

## Question

Hosted CI passed every job with the wait on `ItemRows` deleted from the writer saga and from the take-back walk
saga ([report 02](../research/02-trial-1-a-quint-model-replayed-on-the-writer.md), "The same two breaks, on the
existing tests and Verify"): the catalog domain's tests and Verify's search both miss it, and only trial 1's scratch
replay catches it. How is the gap closed?

## Answer

One plain test for each saga, in the domain package's existing test files: `ItemRows` is held back, and the test
asserts that the import is not marked written, and the walk not recorded, until the rows are there. They go in one
small pull request of their own, and each is seen to fail on hosted CI with its wait deleted before it is called
done. The replay stays a scratch experiment; no goal is seeded for it.

## Rationale

The gap is two waits, and a test that names each one guards it in CI with no JVM and no trace files. The replay as
a goal would guard the same two waits and whatever else its model covers, but its model is checked only by hand,
since CI has no JVM, and its 80 traces are about 37,000 lines to write again after any change to the model. Doing
both would keep a second witness on the same two waits until the model is widened. Recording the gap alone leaves
the waits guarded by a scratch experiment that is meant to end.

## How to reverse

A new decision that seeds a goal for the replay, once its model is widened to a reopen, a second confirm and
restored replacements, or once a JVM is accepted on CI.

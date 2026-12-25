---
type: Decision
title: "The five minutes come from cheaper work first, then splitting, on the free runners"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Cheaper work first, then split, free runners"
  - "Split only, as fast as possible"
  - "Larger paid GitHub runners for the long jobs"
  - "Send the long jobs to the AWS spot pool"
recommended: "Cheaper work first, then split, free runners"
answer: "Cheaper work first, then split, free runners"
decides: goals/five-minute-jobs
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-the-night-on-main-may-hold-about-fifty-jobs#the limit of about 40 jobs, for the scheduled run on main"
  - "explorations/ci-sharding/decisions/2026-12-25-a-merge-group-may-start-forty-one-jobs#the limit of about 40 jobs, for merge groups"
---

# Cheaper work first, then split, on free runners

## Question

Where does the speed come from? A forced merge group does about 140 job-minutes of work on 31 runners. The
organization gets 60 free runners at once and shares them with beep-effect. Six single tasks take 230 to 480 seconds
each by themselves: the site's build, promises, companion links, the shared laws, configs and the documentation
inputs. Moving tasks between jobs cannot shorten those.

## Answer

Benjamin chose "Cheaper work first, then split, free runners"; the agent recommended the same.

The long tasks are rewritten so they stop building the same compiler program again. Setup is cut. What is still over
is split. A run stays at about 40 jobs at most and nothing is bought.

## Options

- **Cheaper work first, then split, free runners.** Slower to build than splitting. It lowers the load.
- **Split only, as fast as possible.** By estimate 50 to 55 jobs a run, near the cap of 60. Two runs at once would
  queue.
- **Larger paid GitHub runners for the long jobs.** Spend on every minute, with little return where a task uses one
  core.
- **Send the long jobs to the AWS spot pool.** Up to 48 more runners and their cost. It shortens no single task.

## Reversing it

A new answered decision that allows spend or more jobs a run.

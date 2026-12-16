---
type: Decision
title: "The packet covers the whole path from a push to certainty, not the classifier alone"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The whole path to certainty"
  - "Selection and root laws only"
  - "The classifier only"
recommended: "The whole path to certainty"
answer: "The whole path to certainty"
---

# The packet covers the whole path to certainty

## Question

Benjamin asked for only the applicable checks to run on a change. Measured on 2026-12-05
([research 02](../research/02-what-this-repository-runs-today.md)), a finer classifier is the smallest saving: the
cost is in runs cancelled by a newer push (57% of pull-request compute), the landing merge checked three times, and
the root laws. What does this packet cover?

## Answer

Benjamin chose "The whole path to certainty"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **The whole path to certainty.** Selection, how a run starts, which run owns full certainty, and the root laws.
  The brief maps to several goals, and each standing decision it crosses is reopened on its own.
- **Selection and root laws only.** Which checks a change runs, with the laws by changed file. Leaves about 34,000
  of the roughly 37,000 job-minutes a day found to another packet.
- **The classifier only.** A finer profile, as beep-effect's verification route. Its own replay skipped work on 2.4%
  of 5,083 heads ([research 01](../research/01-how-beep-effect-selects-checks.md)).

Recommended: the first. The wait for a runner sets time to certainty in both repositories, so a packet that leaves
the pool alone cannot move the number Benjamin named.

## Reversing it

A new answered decision that supersedes this one narrows the packet; goals already graduated keep their scope.

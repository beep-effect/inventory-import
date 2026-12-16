---
type: Decision
title: "The kit's look-alike wrappers keep their verdicts, and five duplicates merge later"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept, merge five later"
  - "Merge the five in #1518"
  - "Merge the look-alikes now"
recommended: "Accept, merge five later"
answer: "Accept, merge five later"
decides: goals/ui-sdk-migration#19
---

# The kit's look-alike wrappers keep their verdicts, and five duplicates merge later

## Question

The migration's pull request fails "Fallow similar code review" on the kit's ui-sdk wrappers, which look alike because
each styles one part the same way. 357 verdicts in `.fallow-similar-code-verdicts.json` call them intended look-alikes,
as earlier batches did for the shadcn kit. Five pairs are real duplicates: `attachRef` in tour and stepper,
`TourArrow` and `PopoverArrow`, `StepperContent` and `TabsPanel`, `StepperPrev` and `StepperNext`, and `browserLint`
and `screenLint`. Accept the verdicts and merge the five later, merge the five in this pull request, or merge the
look-alike wrappers now?

## Answer

Accept, merge five later.

## Rationale

I chose; the agent recommended the same. The verdicts let the job pass now. The five real duplicates are few and
named, and a follow-up pull request after the migration lands merges them and drops their verdicts. Merging every
look-alike wrapper would be a large refactor of the kit inside the migration.

## How to reverse it

A new answered decision in this folder that supersedes this one.

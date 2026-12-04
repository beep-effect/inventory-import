---
type: Goal
title: Effect filters in repository code
description: Audit and migrate collection extraction, ordered parsing and filesystem selection to the Effect filter APIs where they simplify the code.
from: explorations/traits
status: done
---

# Effect filters in repository code

## Objective

Benjamin requested this goal on 2026-12-04 after reviewing six examples from the inventory application and repository CLI. Establish the advisory traits, teach the Effect-first skill and edit hook, then audit the codebase in parallel and migrate the sites where the approved rule applies. The [plan](PLAN.md) records progress.

## Non-goals

Changes to import outcomes, parser precedence, filesystem traversal, public APIs and vendored implementations are outside this goal.

## Constraints

Preserve callbacks' index and evaluation order, success values, typed failures and fallbacks. For file selectors verify the root, directory semantics, hidden paths and inclusion order. The existing union owns dispatch on its tags. The edit hook gives advice and keeps its existing law refusals.

## Acceptance

- [x] The approved traits are registered in the traits standard, linked from the Effect-first skill and recorded in the exploration.
- [x] Hook tests exercise the production edit path, with positive and quiet controls for the three APIs.
- [x] The inventory records revision, coverage, candidate locations, decisions, reasons and deliberate exclusions. Multiple GPT-6.2 Sol high auditors start after the steering changes.
- [x] Each accepted site has a migration and behavioral evidence. A final census reconciles the remaining candidates.
- [x] Focused tests and the repository's changed-file and publication checks have recorded outcomes.

## Decisions

The [approved filter traits](../../explorations/traits/decisions/2026-12-04-effect-filter-idioms.md) govern the audit. Follow the [trait approval decision](../../explorations/traits/decisions/2026-12-03-a-trait-is-saved-by-dialog.md) and the [existing union matcher decision](../../explorations/traits/decisions/2026-12-03-match-with-the-owning-union-approved.md).

---
type: Plan
title: Plan for verifying kit controls and the Result dialog
description: Start with an expected name, add keyboard, refusal and geometry comparisons, then verify CI selection and styled screen behavior.
---

# Plan for verifying kit controls and the Result dialog

Seeded 2026-12-15. Implementation has not started. No design blocker remains.
The [approval](../../explorations/ui-sdk-verification/decisions/2026-12-15-ui-sdk-verification-brief-matches.md)
leaves launch for later. The [specification](SPEC.md) owns acceptance.

| # | Step | Status |
| --- | --- | --- |
| 1 | Add the app journey command and a fresh Chromium fixture with the real kit button and bridge. Prove the expected name and its missing-label comparison without local scratch files. | done |
| 2 | Add the keyboard comparison and actual focus diagnostics. Exercise both clean and skipped focus from the same starting point. | done |
| 3 | Mount ResultTakeBack with synthetic state. Verify refusal and its harmless counterexample, then measure clean and clipped geometry at phone width. | done |
| 4 | Test aggregate verdicts and diagnostics, including missing evidence, unrelated refusals and an advisory-only failure. Prove later cases still run after a failed assertion. | done |
| 5 | Connect the command to the Chrome runner. Exercise narrowed and full CI plans and verify the hosted results on the single implementation pull request. | doing |
| 6 | Compare the styled Result screen at both sizes, restore it and record evidence. Document the command and QA procedure, then check every acceptance item against the delivered change. | doing |

## Evidence

Record each step's results in goal history as work proceeds. The
[exploration trials](../../explorations/ui-sdk-verification/research/02-paired-browser-trials.md)
establish feasibility only. No implementation acceptance item has been verified.

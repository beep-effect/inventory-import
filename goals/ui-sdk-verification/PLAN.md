---
type: Plan
title: Plan for verifying kit controls and the Result dialog
description: Start with an expected name, add keyboard, refusal and geometry comparisons, then verify CI selection and styled screen behavior.
---

# Plan for verifying kit controls and the Result dialog

The [specification](SPEC.md) defines acceptance for the checks delivered in
[PR #2031](https://github.com/beep-effect/inventory-import/pull/2031).

| # | Step | Status |
| --- | --- | --- |
| 1 | Add the app journey command and a fresh Chromium fixture with the real kit button and bridge. Prove the expected name and its missing-label comparison without local scratch files. | done |
| 2 | Add the keyboard comparison and actual focus diagnostics. Exercise both clean and skipped focus from the same starting point. | done |
| 3 | Mount ResultTakeBack with synthetic state. Verify refusal and its harmless counterexample, then measure clean and clipped geometry at phone width. | done |
| 4 | Test aggregate verdicts and diagnostics, including missing evidence, unrelated refusals and an advisory-only failure. Prove later cases still run after a failed assertion. | done |
| 5 | Connect the command to the Chrome runner. Exercise narrowed and full CI plans and verify the hosted results on the single implementation pull request. | done |
| 6 | Compare the styled Result screen at both sizes, restore it and record evidence. Document the command and QA procedure, then check every acceptance item against the delivered change. | done |

## Evidence

The [Chromium results](history/2026-12-16-chromium.md) cover the fresh checkout, deliberate
failures and hosted run. The [QA record](../../docs/qa/QA.md) compares the styled Result screen
before, during and after clipping at both viewport sizes.

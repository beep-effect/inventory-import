---
type: Decision
title: "Explain time to certainty with a workflow and the Beep Effect figures"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, use that framing and link the exact merged PR counts. It makes the experience concrete and checkable."
  - "Yes, use that framing with rounded figures of about 200 and over 1,200 merged PRs. Keep the source links."
  - "Yes, keep the explanation and reviewer guidance but omit the Beep Effect example so the README stays focused on this repository."
recommended: "Yes, use that framing and link the exact merged PR counts. It makes the experience concrete and checkable."
answer: "Yes, use that framing and link the exact merged PR counts. It makes the experience concrete and checkable."
---

# Explain time to certainty with a workflow and the Beep Effect figures

## Question

How should the README explain why agents need strict checks and what Benjamin saw in Beep Effect?

## Answer

Benjamin chose the first option on the agent's recommendation. Write in his voice. Explain how a rule can
repair an import and why a business rule needs a behavioral test. Give reviewers the same
[definition](2026-12-16-time-to-certainty.md) and [onboarding standard](2026-12-16-judge-onboarding-by-a-verified-change.md)
in both agent guides.

## Rationale

GitHub counts [218 pull requests in July](https://github.com/beep-effect/beep-effect/pulls?q=is%3Apr+merged%3A2026-07-01..2026-07-31)
and [1,201 in November](https://github.com/beep-effect/beep-effect/pulls?q=is%3Apr+merged%3A2026-11-01..2026-11-30)
merged across all Beep Effect branches in 2026. The counts measure throughput. Benjamin's experience
with code quality, debt and feature delivery explains why he values faster verification.

- Rounding would lose precision when readers can check both counts.
- Omitting Beep Effect would leave out the experience that led Benjamin to use this measure here.

## Reversing it

Record a new decision if the README should use a different example or measure.

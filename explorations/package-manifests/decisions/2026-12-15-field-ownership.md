---
type: Decision
title: Share predictable manifest rules and preserve package-specific values
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Manage predictable fields with shared rules, preserve package-specific values, and flag ambiguous changes for review"
  - "Generate the whole manifest from a separate typed package definition. Strong control, but authors maintain a new input file"
  - "Automate exports alone and leave the other fields to existing checks. Smallest change, less standardization"
recommended: "Manage predictable fields with shared rules, preserve package-specific values, and flag ambiguous changes for review"
answer: "Manage predictable fields with shared rules, preserve package-specific values, and flag ambiguous changes for review"
---

## Question

How much should maintenance rewrite?

## Answer

Manage predictable fields with shared rules, preserve package-specific values, and flag ambiguous changes for review.

## Rationale

Benjamin chose the recommendation. A second input would duplicate the manifest. Exports alone leave creation and maintenance free to disagree on metadata. Preserve bins, peer metadata, side effects and unknown fields during repair.

## How to reverse

Replace the ownership policy and prove a lossless round trip on existing packages before enabling a different writer.

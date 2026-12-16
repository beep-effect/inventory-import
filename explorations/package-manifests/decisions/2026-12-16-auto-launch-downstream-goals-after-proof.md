---
type: Decision
title: "Auto-launch manifest-enforcement and package-lookup once package-manifests merges its proof"
date: 2026-12-16
state: answered
decides: goals/package-manifests
chose: benjamin
asked: dialog
options:
  - "Auto-launch both goals/manifest-enforcement and goals/package-lookup with /goal as soon as package-manifests merges its proof — their SPECs, PLANs, and all 8 package-manifests decisions are already signed off and their work is independent."
  - "Auto-launch only goals/package-lookup first (independent of full workspace migration), and check with you before starting manifest-enforcement's workspace migrations."
  - "Check with you before launching either downstream goal — lets you review package-manifests' actual parity transcripts before opening more lanes."
recommended: "Auto-launch both goals/manifest-enforcement and goals/package-lookup with /goal as soon as package-manifests merges its proof — their SPECs, PLANs, and all 8 package-manifests decisions are already signed off and their work is independent."
answer: "Auto-launch both goals/manifest-enforcement and goals/package-lookup with /goal as soon as package-manifests merges its proof — their SPECs, PLANs, and all 8 package-manifests decisions are already signed off and their work is independent."
---

## Question

Once [goals/package-manifests](../../../goals/package-manifests/PLAN.md) merges its Step 5 parity and consumer
resolution proof, should the orchestrator automatically launch `/goal` sessions for
[goals/manifest-enforcement](../../../goals/manifest-enforcement/SPEC.md) and
[goals/package-lookup](../../../goals/package-lookup/SPEC.md)?

## Answer

Auto-launch both `goals/manifest-enforcement` and `goals/package-lookup` with `/goal` as soon as
`goals/package-manifests` merges its proof.

## Rationale

Benjamin chose the recommendation (dialog, 2026-12-16). Both downstream SPECs, PLANs, and all eight exploration
decisions are already signed off, and their scopes are independent (workspace manifest migration vs CLI lookup and
evaluation).

## How to reverse

Record a new answered decision holding either downstream goal before `goals/package-manifests` merges its Step 5 proof.

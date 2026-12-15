---
type: Decision
title: "Check Cloudflare plan read-only and seed app-history if Workers Paid is already active"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Check plan, then history"
  - "kit-description only"
  - "History and kit together"
  - "Hold all three"
recommended: "Check plan, then history"
answer: "Check plan, then history"
---

# Check Cloudflare plan read-only and seed app-history if Workers Paid is already active

## Question

With `workflow-table` done and `ui-sdk-migration` merged, 23 active goals remain under the 26-goal cap. Three goals remain in [BRIEF.md](../BRIEF.md): `app-history` (Cloudflare Artifacts), `app-sandbox` (Dynamic Workers), and `kit-description` (React first over `@ui-sdk` components). Because Artifacts and Dynamic Workers require Cloudflare Workers Paid (and enabling a paid plan is a hard stop), how should the remaining `builder-runtime` goals proceed?

## Answer

Check plan, then history. Benjamin chose; the dialog recommended the same. Agents check the target Cloudflare account's plan read-only first: if Workers Paid is already active, seed `app-history` next (keeping [the chosen order](./2026-12-09-the-apps-history-is-built-before-the-sandbox.md): `app-history` -> `app-sandbox` -> `kit-description`); if the account is on Free, stop and ask Benjamin before any billing change.

## Rationale

Reading the Cloudflare plan status first avoids violating the paid-plan hard stop while preserving the already-decided runtime build order once `workflow-table` is complete.

- **Rejected — kit-description only:** Reorders the brief ahead of `app-history` and `app-sandbox` unnecessarily if Workers Paid is already active.
- **Rejected — History and kit together:** Consumes two active goal slots at once before checking billing status.
- **Rejected — Hold all three:** Leaves `builder-runtime` idle even though active goals sit below the cap.

## How to reverse

Record a new decision seeding `kit-description` first or authorizing a billing upgrade if the Cloudflare account is on Free.

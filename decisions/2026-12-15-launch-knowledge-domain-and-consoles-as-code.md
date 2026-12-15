---
type: Decision
title: "Launch knowledge-domain and consoles-as-code Steps 3-5"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Launch both knowledge-domain and consoles-as-code Steps 3-5 -- Disjoint code (net-new packages/knowledge/* vs packages/infra and GitHub/Cloudflare readbacks), zero overlap with active catalog/access/repo-cli PRs, and kit-description (#1928 MQ#1) is closing to free a slot."
  - "Launch knowledge-domain only -- Start the newly graduated federated-knowledge pilot now (6 steps, 54 tests) and hold consoles-as-code Steps 3-5 until #1932 lands and activates staging."
  - "Launch consoles-as-code Steps 3-5 only -- Close the newly unblocked staging/preview console proofs first and keep knowledge-domain waiting until more active goals finish."
  - "Hold both for now -- Wait until main's nightly (#1934 + workflow_dispatch) clears green and the current PR queue drains before launching new lanes."
recommended: "Launch both knowledge-domain and consoles-as-code Steps 3-5 -- Disjoint code (net-new packages/knowledge/* vs packages/infra and GitHub/Cloudflare readbacks), zero overlap with active catalog/access/repo-cli PRs, and kit-description (#1928 MQ#1) is closing to free a slot."
answer: "Launch both knowledge-domain and consoles-as-code Steps 3-5 -- Disjoint code (net-new packages/knowledge/* vs packages/infra and GitHub/Cloudflare readbacks), zero overlap with active catalog/access/repo-cli PRs, and kit-description (#1928 MQ#1) is closing to free a slot."
---

# Launch `knowledge-domain` and `consoles-as-code` Steps 3–5

I chose; the agent recommended the same.

## Question

Two unblocked goals had no active lane: [goals/knowledge-domain](../goals/knowledge-domain/PLAN.md) (graduated earlier on 2026-12-15 with all 12 choices confirmed, net-new `packages/knowledge/contract` and `packages/knowledge/domain`, zero file overlap) and [goals/consoles-as-code](../goals/consoles-as-code/PLAN.md) Steps 3–5 (newly unblocked by isolated staging's verified Paid capacity and PostgreSQL cutover). With `kit-description` closing out, which should start now?

## Answer

Launch both knowledge-domain and consoles-as-code Steps 3-5 -- Disjoint code (net-new packages/knowledge/* vs packages/infra and GitHub/Cloudflare readbacks), zero overlap with active catalog/access/repo-cli PRs, and kit-description (#1928 MQ#1) is closing to free a slot.

## Rationale

`knowledge-domain` builds net-new workspace packages across Steps 1–6 (54 tests) without touching active catalog, access, or `repo-cli` files, while `consoles-as-code` Steps 3–5 verify GitHub/Cloudflare readbacks and preview/staging proofs in `packages/infra` and docs without competing staging deploys or DNS writes.

- **Rejected — Launch `knowledge-domain` only:** Leaves `consoles-as-code` idle even though staging's 1102 blocker cleared and it has no overlap with `knowledge-domain`.
- **Rejected — Launch `consoles-as-code` Steps 3–5 only:** Leaves the newly graduated `federated-knowledge` pilot idle even though a goal slot opened and all 12 choices are confirmed.
- **Rejected — Hold both for now:** Delays two disjoint lanes whose work can progress in CI immediately and merge once the nightly `Fallow similar code review` mend clears.

## How to reverse

Pause either lane on its `PLAN.md` and `refs/beep/orchestrator` register if scope, staging exclusivity, or active-slot bounds change.

---
type: Decision
title: "Credit DeviceGrant.slow.test.ts for expired device-code refusal while CIMD waits"
date: 2026-12-11
state: answered
chose: orchestrator
asked: delegated
options:
  - "Option 1: Credit DeviceGrant.slow.test.ts for expired device-code refusal alongside trial-device's live proof (48786302150), keeping Step 16 doing while CIMD waits per Benjamin's 2026-12-05 decision (decisions/2026-12-05-cimd-waits-for-a-worker-transport.md)."
  - "Option 2: Add an integration-stage-only short device-code TTL override so expired device code is exercised live in trial-device, keeping CIMD deferred."
  - "Option 3: Move CIMD out of goals/better-auth-plugins now and mark Step 16 done once expired device-code proof is recorded."
recommended: "Option 1: Credit DeviceGrant.slow.test.ts for expired device-code refusal alongside trial-device's live proof (48786302150), keeping Step 16 doing while CIMD waits per Benjamin's 2026-12-05 decision (decisions/2026-12-05-cimd-waits-for-a-worker-transport.md)."
answer: "Option 1: Credit DeviceGrant.slow.test.ts for expired device-code refusal alongside trial-device's live proof (48786302150), keeping Step 16 doing while CIMD waits per Benjamin's 2026-12-05 decision (decisions/2026-12-05-cimd-waits-for-a-worker-transport.md)."
decides: goals/better-auth-plugins#16
---

# Credit `DeviceGrant.slow.test.ts` for expired device-code refusal while CIMD waits

**Question.** Step 16 in [PLAN.md](../PLAN.md) (`Device Authorization and CIMD`) already ran live `trial-device` checks for approval, denial, missing-organization refusal, reuse refusal, and revocation on the integration stage ([runs 48741401651 and 48786302150](../history/2026-12-11-integration-trial-mcp-device.md)), while expired device codes (default 30-minute TTL) were tested only in `packages/access/host/test/DeviceGrant.slow.test.ts`, and CIMD waits under a prior 2026-12-05 decision. How should Step 16 treat the expired-code check and CIMD?

**Answer.** Option 1, as recommended, chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** `packages/access/host/test/DeviceGrant.slow.test.ts` proves expired device-code refusal without adding a 30-minute workflow wait or a test-only device TTL divergence on the integration stage. Meanwhile, CIMD continues to wait under [CIMD waits for a Worker transport](../../../decisions/2026-12-05-cimd-waits-for-a-worker-transport.md), so Step 16 remains `doing`.

**Reversal.** A later decision can design the Worker fetch transport for CIMD, add an integration-stage device TTL override, or move CIMD out of `goals/better-auth-plugins`.

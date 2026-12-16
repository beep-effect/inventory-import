---
type: Decision
title: "Moves 8 to 10 brief recommendations adopted (D45-55, D60-62), aligning D50-51 with existing read-only /mcp"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake
options:
  - "Adopt Moves 8–10 brief recommendations now (D45–55, D60–62), aligning D50–51 with existing read-only /mcp"
  - "Adopt Moves 8–9 recommendations (D45–54, D60–62) and drop Move 10 (D55 Alchemy Git)"
  - "Hold Moves 8–10 decisions (D45–55, D60–62) until Move 6 finishes"
recommended: "Adopt Moves 8–10 brief recommendations now (D45–55, D60–62), aligning D50–51 with existing read-only /mcp"
answer: "Adopt Moves 8–10 brief recommendations now (D45–55, D60–62), aligning D50–51 with existing read-only /mcp"
---

# Moves 8 to 10 brief recommendations adopted (D45-55, D60-62), aligning D50-51 with existing read-only /mcp

## Question

After Moves 3–7, the remaining open brief decisions in [DECISIONS.md](../DECISIONS.md) and [BRIEF.md](../BRIEF.md) for Moves 8, 9, and 10 of [alchemy-domain-uptake](../../../goals/alchemy-domain-uptake/PLAN.md) are:

- **Move 8 (`D45`–`D49`, `D52`–`D53`, `D60`–`D62`):**
  - `D45`: Guard's word stands; probability/confidence is shown beside it.
  - `D46`: Confidence scoring routes through `@effect/ai-typesafe` with the reserved key (reversing earlier infra I5).
  - `D47`: A confidence scoring call counts against the 40/day allowance.
  - `D48`: Resend sends password reset, person-added notice, and the two import notices (reversing earlier infra I6).
  - `D49`: Address confirmation remains turned off, as today.
  - `D52`: Discord channel notice carries counts and the person's name, never the filename.
  - `D53`: One Discord channel per organization, configured by its admin.
  - `D60`: Linking a Discord account is allowed from a signed-in session only.
  - `D61`: Discord sign-in runs on production and previews.
  - `D62`: Failed Discord sign-in displays the app's own sentence.
- **Move 9 (`D50`–`D51`, `D54`):**
  - `D50`–`D51`: Agent tools (`toToolkit`) and `/mcp` (`toMcp`) expose reads only of what the signed-in caller's role may read, aligned with the existing read-only `/mcp` surface ([McpItems.http.ts](../../../packages/access/host/src/McpItems.http.ts) and [better-auth-plugins](../../../goals/better-auth-plugins/SPEC.md) Step 15).
  - `D54`: GraphQL (`effect/graphql` driver) reads Cloudflare analytics for an admin panel and the CLI.
- **Move 10 (`D55`):**
  - `D55`: Alchemy Git holds a mirror and history of each organization's confirmed imports.

Should all of Moves 8–10 brief recommendations be adopted now (with agents still stopping if any external third-party account, key, or verified domain such as Resend, Discord, or TypeSafe is missing)?

## Answer

Adopt Moves 8–10 brief recommendations now (D45–55, D60–62), aligning D50–51 with existing read-only /mcp. Benjamin chose; the agent recommended the same. All remaining open decisions for Moves 8, 9, and 10 are now settled, while any unprovisioned external vendor credentials or domains stay hard-stopped until present or confirmed.

## Rationale

Every choice matches the vetted [BRIEF.md](../BRIEF.md) design and keeps `D50`–`D51` consistent with the already-shipped read-only `/mcp` endpoint, leaving zero open design decisions across Moves 8–10 of `alchemy-domain-uptake`.

- **Rejected — Drop Move 10 (D55 Alchemy Git) / Hold Moves 8–10 until Move 6 finishes:** Either drops a planned Move 10 deliverable unasked or defers already-researched choices only to interrupt agents later.

## How to reverse

Record a new decision amending or superseding any individual item (`D45`–`D55`, `D60`–`D62`) before its move lands.

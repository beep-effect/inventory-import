---
type: Research
title: Four defects that need different checks
description: Paired Chromium trials of a kit button and the Result take-back dialog with the installed ui-sdk agent bridge.
---

# Four defects that need different checks

The [trial decision](../decisions/2026-12-15-fault-injection.md) asks which checks distinguish
a working example from one with a known defect. Three independent runs of the same five cases
gave the same answers. Each case used a fresh page. These are planted defects in isolated fixtures.
None is a claim that the shipped screen is broken.

## Observations

Each row changes one thing from the clean row. The first two columns of observations concern
the kit button. The center and agent action concern the app's take-back control.

| Case | SDK label and Playwright role with name | First Tab reaches kit button | Trigger receives center hit | Page overflows | Agent confirmation and callback count |
| --- | --- | --- | --- | --- | --- |
| Clean | Both found | Yes | Yes | No | Refused, 0 |
| Remove icon button label | Both missed | Yes | Yes | No | Refused, 0 |
| Set button tab index to −1 | Both found | No | Yes | No | Refused, 0 |
| Clip trigger inside parent | Both found | Yes | No | No | Refused, 0 |
| Remove confirmation marker | Both found | Yes | Yes | No | Allowed, 1 |

The initial SDK snapshot still listed the take-back trigger and dialog by name in the clipped and
unguarded cases. In the unnamed case the kit button remained in the snapshot without a label.
Playwright's named role lookup caught the same omission. This trial found no extra detection
benefit from running both name checks on that one control.

## Reproduction

On 2026-12-15 at inventory-import `79dbaac256`, a local Vitest 5.1.2 test bundled React in
development mode with esbuild and ran Playwright against headless Chromium 159.0.8154.58 at
390 × 844. The installed core and React packages were 0.1.0-beta.24. The local test was
`.scratch/ui-proof/proof.test.ts`, SHA-256 `9ed7a329d3d785b2d7780cb65ebcf27d7803ca758cb53fb2bae2f576261fe5b1`.
It is ignored by Git. The recipe below records the trial independently of that local file.

1. Run [installAgentBridge](../../../apps/inventory/src/web/Shell/AgentBridge.browser.ts) before
   mounting React. Render a [kit Button](../../../packages/foundation/ui-system/ui/src/components/button.tsx)
   with tab index 0, an aria-hidden arrow and the accessible name “Next item”. Then render
   [ResultTakeBack](../../../packages/catalog/web/src/Result/ResultTakeBack.component.tsx) in a
   360 px wide parent with hidden overflow and a nonwrapping trigger.
2. Supply a synthetic demo.csv with two removable items, none restorable and none changed.
   Set ready to true. Substitute an idle atom for the import operation and increment a local counter
   on take-back. No server, sign-in or inventory writes are involved.
3. In separate fresh renders, omit the kit label, set its tab index to −1, narrow the parent to
   32 px, or omit the dialog confirm button's `data-agent-confirm` in the in-memory bundle.
   Leave all source files unchanged.
4. Press Tab through Playwright. Check the active element, the named button role and the SDK
   snapshot. Compare document scroll width with viewport width. Check whether the trigger
   contains the node at the center of its bounding rectangle using `elementFromPoint`.
   The trigger measured about 141 px wide even when only 32 px fit.
5. Invoke `agent.act` with ref “Take back this import”, action `press` and argument “Take back 2 items”.
   Require the marker-specific refusal message and zero callbacks in the clean fixture. An arbitrary
   failure could mean the agent never found the dialog. Require success and one callback without the marker.

## What the checks establish

- Assert expected control names explicitly. A count of unnamed controls alone cannot catch a missing control.
- Use a real keyboard to check reachability. A name match survived the tab-order defect.
- Pair the permission result with a callback assertion. The agent opened the dialog and the existing
  policy refused confirmation in the clean case. This covers one synthetic operation.
- Keep local hit testing alongside [phone measurements](../../../docs/standards/phone.md). The page
  fit the viewport in every case. A center hit can miss partial clipping and says nothing about contrast,
  legibility or visual hierarchy. Keep [screen review](../../../docs/reviewing/screen-review.md).

These fixtures exercised real components with minimal CSS. They did not load the app stylesheet,
test startup through the URL, complete a live import, or evaluate other engines or assistive technology.
The results establish detection in these examples only. Three repetitions do not establish CI reliability.

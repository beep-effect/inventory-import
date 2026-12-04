---
type: History
title: Where the review selects the old save after UI grammar
description: The browser caller, the press-picture failure path and the order of the save, Result and Activity changes on the December 3 UI release.
---

# Where the review selects the old save

At `8fb558dea`, the catalog web source has one caller of `api.imports.decide`, the save effect in
[ReviewDraft](../../../packages/catalog/web/src/Review/ReviewDraft.atoms.ts). The
[contract](../../../packages/catalog/contract/src/Catalog.contract.ts) sends that call to
`PUT /:id/decisions`. The [handler](../../../packages/catalog/domain/src/Import/Imports.handler.ts) judges
the delta and calls the legacy store's `decide`. That write sends no model act.

[ReviewBody](../../../packages/catalog/web/src/Review/ReviewBody.component.tsx) selects the modeled path when
the current view has a press picture or [modelBackedOf](../../../packages/catalog/web/src/Review/ReviewStep.atoms.ts)
remembers one for the draft. Otherwise it mounts `followDraftOf` and supplies the region's fallback decisions.
The model path mounts `followModelDraftOf`, which keeps the HTTP confirm machinery and omits restoration of the
old row-save queue. Confirm therefore still needs parts of ReviewDraft after row saves leave.

The site's [service wiring](../../../apps/inventory/src/server/App.layer.ts) supplies `ImportCommandsOverCatalog`.
The [press reader](../../../apps/inventory/src/server/Models.service.ts) converts every cause from building a
press picture to an absent picture and logs it. A server with no commands also returns an absent picture.
On a first visit, a storage failure can therefore select the legacy path even for a draft staged through the
model. To check the browser branch, a local Chromium control replaced two otherwise successful press pictures with
null on Dana's first visit. On the messy sample Dana accepted the category for two rows, and the browser sent
the legacy PUT. It returned HTTP 200 and Review showed 156 Ready. The control then restored the real responses
and reloaded. Rubber Storage Bin no longer showed the accepted category on the modeled screen. The experiment
changed the HTTP responses in the browser. It did not induce a D1 failure or exercise a hosted environment.

Use this control for web-19: on first visit an absent press from a failed read must not lead to an acknowledged
site-only edit that disappears on reload. Follow a queued model act across reload and check the row after recovery. Exercise the old browser queue under the
[recorded cutover decision](../../../explorations/alchemy-domain/decisions/2026-11-29-drop-old-browser-draft-entries-at-the-act-queue-cutover.md).
Retire the row-save caller while preserving confirm, then remove the unused endpoint and its tests in catalog-06.
The [earlier two-row control](2026-12-03-old-save-splits-a-modeled-import.md) compares the actual stored row IDs
when both sides report 155. Use it before catalog-19 switches Result and catalog-17 switches Activity.

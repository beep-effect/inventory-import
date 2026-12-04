---
type: History
title: "Review chooses its save on the first read"
description: "How a modeled draft kept an accepted group edit through a missing press picture and a reload."
---

On the main commit from #1022, a new Chromium session lost Dana's accepted category fix on Rubber Storage Bin,
row 135. Two import responses with a valid press picture were delivered with that picture set to null. Review
sent a decision PUT and received HTTP 200. The fix disappeared when the browser reloaded with healthy reads.

The import view now reports whether Review can use the legacy save. The D1 read uses the upload recorded by
the draft projection in the same row as the import. A missing press picture on that draft still routes Review
through the model. A view from an older server that omits the new field also routes through the model.
An unmodeled draft with no picture retains the legacy save. The only production browser call to
`api.imports.decide` is in `ReviewDraft.atoms.ts`. The compatibility endpoint also has direct test callers.

On the repaired branch, the local two-Worker Chromium journey suppressed five press pictures through Dana's first
edit. The browser sent zero decision PUTs. The review showed 156 ready rows after Dana accepted the two category
fixes, and row 135 showed the fix after reload. Marcus then edited that row and Dana undid the group.
Both browsers reloaded and showed his date and the category on row 135, with the category fix removed from Oak
Stool. Chromium reported no page problems. The fault was introduced in HTTP responses. D1 remained healthy.

The endpoint test gives a legacy draft and a modeled draft the same absent picture and checks the eligibility
returned for each. The Review test checks both first-read routes in fresh atom registries. The endpoint itself
still accepts direct compatibility requests. Its retirement gates the Result and Activity cutover under the
[old-save decision](../../../explorations/alchemy-domain/decisions/2026-12-03-the-old-save-stays-until-retired-and-gates-the-result-move.md).

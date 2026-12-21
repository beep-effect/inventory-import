---
type: History
title: "Two reviewers tested six ways a queued decision could be lost"
description: "Live Chromium checks of Step 9 findings 7–11 and 13, including the order of requests, the decisions read back and the limits of the probes."
---

# Two reviewers tested six ways a queued decision could be lost

On December 20, 2026, I repeated the six cases left to a running stack by the
[December 3 audit](2026-12-03-step-9-audit.md) at
[235680fd21](https://github.com/beep-effect/inventory-import/commit/235680fd210f600e13518ecaa84ca3c9059d96bb).
The numbers below refer to [Step 9](../PLAN.md#step-9-known-wrong-or-missing).
Each case used row 2 of a separate two-item CSV. The import IDs below are prefixes.

I used the [two-reviewer journey](../../../apps/inventory/cli/src/commands/Journey/TwoReviewers.command.ts)
as a guide for the local stack and sign-in. I ran `bun run beep infra dev` in this checkout
with fresh local state, then drove Chromium 159.0.8154.107 with Playwright at localhost port 1337.
Dana Whitfield and Marcus Oyelaran had separate browser contexts. The closed tab shared Dana's context.
I stopped the stack after the checks. No shared database was reset.

The stock journey checks group undo. For these cases a temporary probe exposed the page's atom
registry and controlled delivery at the browser's fetch boundary. I used the Review screen and
its `liveReviewPressOf` atom to queue decisions, then read the screen, browser storage and the
review each member received. I sent the rematches and the overtaking rename directly from the
signed-in page to the local model. The permission refusal in finding 10 was injected.
The probe also reported aborted reads during navigation. These checks cover the races in
[DraftModel.test.ts](../../../packages/catalog/web/test/Draft/DraftModel.test.ts), without
claiming that every press came from a pointer or that the whole journey passed.
I removed the probe before committing.

## 7. Neither a put-back nor a rematch required a choice

- On `bfce8806`, Marcus saw Dana's leave-out before either put-back. I delayed Dana's
  put-back until Marcus's reached change 2. Both reviews then showed Marcus's row open at
  change 2, two ready and no pending or held decision. Dana saw “Import 2 items”.
- On `3c856c12`, Dana queued an SKU acceptance together with a rename from Bin to New Bin.
  Marcus moved SKU from column A to G before the request arrived. Dana saw a warning that
  a column had been matched again. Both reviews kept the rename and cleared the acceptance.
  The screen showed OTH-0001 and “Import 2 items”. No queue entry or waiting line remained.

## 8. Save again kept the colleague's put-back

On `e562c6cc`, Dana clicked “Leave out” for Bin. The server returned change 1. I withheld that
reply until Marcus saw the row under “Left out” and clicked “Put back”, then failed delivery.
Dana clicked “Save again”. Both requests carried `686e9efe-f71a-44bb-b433-9a0ce4791a2a`.
Dana's queue cleared. Her review and Marcus's reloaded review both showed the row open by
Marcus at change 2 with two items ready.

## 9. The fresh acceptance survived the rematch

On `756d9f52`, I held the reply to Dana's first SKU acceptance after it reached change 1.
Marcus rematched SKU from A to G. Dana saw “Marcus Oyelaran matched SKU again: 1 accepted
proposal was taken back, on row 2.” I queued the untick and retick against the new matching.
Three commands were pending before I released the reply. The last two used matching 1 and
saw changes 1 and 3 respectively. Both reviews showed Dana's `accepted: ["sku"]` at change 4,
with zero pending commands and no waiting line.

## 10. A second refusal kept both alternatives

On `00972ba1`, Marcus left Bin out before the other Dana tab's “Closed name” reached the server.
The server refused it with `DecidedSince`. As in the model test, I supplied `NotPermitted`
requiring editor for “Local name” and its retry. This tests the browser's response to refusal
without changing anyone's permissions.

After I closed the other tab, “Save again” alone left the two queues separate. Reloading Dana's
page brought both choices together. I clicked “Keep this tab's”. After the second refusal,
one queue still contained `a9a9292c` (NotSaved) and `121ab14e` (Held), the original command ID
prefixes. “Keep this tab's”, “Use the closed tab's” and “Keep theirs” remained available.

## 11. Late delivery could not overwrite a newer edit

On `19861ffc`, I stopped Dana's leave-out before delivery, reloaded and held the restored
request with the same ID, `664fba0a-95ef-426e-a204-5fdf1cc69094`. From the reloaded page
I sent “New page edit” first. Marcus saw the rename at change 1. I released the old request.
Both reviews kept the rename. Dana saw “Yours: left out” with “Use mine” and “Keep theirs”.
Replaying the original request returned `DecidedSince` naming Dana at change 1.

## 13. The refusal was kept before the reopened review arrived

On `442ab49a`, Dana left Bin out, confirmed “Import 1 item” and clicked “Fix 1 not imported”.
At opening 1 I held her queued leave-out while Marcus renamed Bin to “Marcus change”.
I reloaded Dana's page and blocked all four attempts to read `ImportReview`. Before any
returned, browser storage already held `ce9f36b6-0e51-4cca-8e1c-fa5f10715268` as Held with
`DecidedSince` naming Marcus at change 4. After I released the reads, the waiting line showed
“Marcus change” and “Yours: left out”. Dana clicked “Use mine”. Both reviews showed her
leave-out at change 5 with empty queues and no waiting line.

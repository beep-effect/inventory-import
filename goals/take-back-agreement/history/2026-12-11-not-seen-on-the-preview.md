---
type: History
title: "Step 3 on the preview: not seen"
description: "The pull request that built the mend had a preview that nobody could open before it was removed; why, and what stays open."
---

# Step 3 on the preview: not seen

The fix of step 3 is not seen on the preview. It closes so by
[decision](../../../explorations/verification-ladder/decisions/2026-12-11-take-back-agreement-closes-not-seen-on-the-preview.md).

## What happened

- Pull request 1698 (steps 2 to 4) was deployed as its preview `pr-1698` at `b8ea3451c` by CI's Preview job, run
  48682463534, at 00:39 UTC on 2026-12-11.
- It merged through the gate at 00:59 UTC as `f853becd6`; the Deploy workflow's "Remove the preview" job removed
  `pr-1698` at once (run 48686321756). Nobody had opened it.
- A preview asks for an email of the `preview` environment's list and a one-time code sent to that email
  (`docs/operations.md`, "Who may open a preview"). No agent can pass that.
- Staging does not deploy: every run on `main` stops at "Require staging cutover" until the isolated staging account
  is cut over.

## What the change is proven by

- The slow test `TakeBackCutOff.slow.test.ts`, failing on the code before (CI run 48668151513: `items: 155` where
  `0` is expected) and passing after.
- The screen on a fresh Dev stack after a real import and a real cut-off
  ([history](2026-12-10-the-mend-seen-on-screen.md)).
- The `take-back` journey with `--cut-off`, failing on the code before and passing after
  ([history](2026-12-10-the-journey-cuts-it-off.md)).

## Open for Benjamin

- **Does a dropped connection cancel the handler on deployed Workers**, as it does in workerd on the Dev stack? The
  fix does not depend on it: the next read finishes a take-back cut off in either case. The answer says how often a
  person sees the "interrupted and has now finished" notice in production. Left open by
  [decision](../../../explorations/verification-ladder/decisions/2026-12-11-whether-deployed-workers-cancel-a-dropped-handler-stays-open.md).
- **A follow-up he may want:** a Cloudflare Access service-token policy on the previews for agent checks, so the
  `take-back` journey (and any other) can be run against a preview without an email code. Not built; left for him
  by [decision](../../../explorations/verification-ladder/decisions/2026-12-11-an-agent-path-through-preview-access-waits-for-benjamin.md).

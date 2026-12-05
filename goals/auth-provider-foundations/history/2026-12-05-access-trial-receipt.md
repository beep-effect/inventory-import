---
type: History
title: "Prairie removal on the dedicated access stage"
description: "Provider readbacks, live session results and resource disposition for the two-Worker access trial."
---

# Prairie removal on the dedicated access stage

On 2026-12-05 UTC, the public website and private model both refused Dana's existing Prairie session after SCIM deactivation. Her already-open Northline session could still list its imports. The reviewer reopened the same Prairie draft and read Dana's saved decision. The deployed code was `ff6aee8bbcfa41a77d1b07413d5a605767f43d2d`. [Hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/47451930569) · [Preview](https://github.com/beep-effect/inventory-import/actions/runs/47451930499/job/145455638781)

## Deployment

The Cloudflare account matched GitHub's preview environment. Neon returned the free plan for the trial organization. The first Alchemy plan for `auth-access` reported 12 resources to create and 21 binding changes. The first apply succeeded. The second reported no changes and returned the same identifiers.

| Resource | Observed identifier |
| --- | --- |
| Site Worker | `inventory-website-auth-access-ek5ld36w6slqtj62` |
| Private model Worker | `inventory-modelworker-auth-access-3ehnezkhiivmee7f` |
| D1 roster | `e2aa33b6-3f40-417f-9450-545002f31f90` |
| Hyperdrive | `99fc181b5107434a848c427144229213` |
| Neon project | `super-boat-03109126` |
| Parent and trial branches | `br-flat-bread-bbdj87ze` and `br-square-cherry-bbfit78k` |

Provider reads confirmed the site's public route, the model's disabled public route, the service binding between them, and matching D1 and Hyperdrive IDs on both Workers. The uncached connection pointed at the child of the synthetic Neon parent. The fixture command then prepared both synthetic identities. At the deployed commit, the read-only CLI invocation required an explicit `--no-prepare`. After setting the two mode flags to default to false, the documented read-only invocation verified the same live resources. [Operator procedure](2026-12-04-hosted-trial.md)

## Session observations

The operator signed in with separate cookie jars for Dana in Prairie, Dana in Northline, and the Prairie reviewer. The site served its sign-in form in a browser. The measurements below come from live HTTPS calls and the app's WebSocket client. The browser's response to a refusal in the review screen remains unmeasured.

| Operation | Observed result |
| --- | --- |
| Open and save | A three-row CSV became draft `a4589f57-588c-4264-a9af-830bf86472e5`. Dana accepted the unit cost on `row-2`. The save reported revision 1 and the reviewer could read it. |
| Provision and change role | The directory user and group requests each returned 201. Prairie identity and People showed the viewer role. Activity contained one `RoleChanged` attributed to `mem_directory`. The model allowed Dana to read the same draft. |
| Open the live review | Dana's WebSocket delivered the initial open Prairie frame. The client held that subscription across both deactivation requests and the reviewer's subsequent edit. |
| Deactivate and retry | Both PATCH requests returned 200 with `active: false`. The retained Prairie member `mem_dana` recorded removal at `2026-12-05T00:34:48.841Z`. Activity contained exactly one `PersonRemoved` attributed to `mem_directory`. |
| Use the original Prairie session | Reading the draft and submitting Confirm for that same draft both returned 401. The proxied model returned the typed `NotSignedIn` refusal over its HTTP 200 RPC transport. Prairie item and import-batch counts stayed at zero. |
| Change the open draft as the reviewer | The private model accepted the reviewer’s column change, advancing the matching revision from 0 to 1. Dana's subscription ended with `ImportNotFound` before delivering an updated draft frame. |
| Use the existing Northline session | Identity returned 200 for `mem_dana_northline` as editor, and listing open Northline imports returned 200. Asking the private model for Prairie's draft from Northline returned `ImportNotFound` both before and after removal. |
| Verify attribution | The reviewer still read the saved unit-cost decision. A D1 join resolved `row-2` at saved revision 1 to Dana's retained member ID `mem_dana`. Her separate Northline membership had no removal timestamp. |

Each timing below is one client-side elapsed sample. A model call includes RPC transport and decoding. The subscription's total lifetime includes the intervening operator actions.

| Sample | Before removal | After removal |
| --- | --- | --- |
| Prairie draft read | 942 ms, HTTP 200 | 98 ms, HTTP 401 |
| Prairie model read | 388 ms, allowed | 115 ms, refused |
| Northline identity | 191 ms, HTTP 200 | 203 ms, HTTP 200 |
| Prairie Confirm | — | 104 ms, HTTP 401 |
| Open Prairie subscription | First frame at 1,921 ms | Ended at 6,999 ms from opening |

## Cost, teardown and inbox

The Workers Paid billing period was 2026-11-25 through 2026-12-25. The account usage report did not establish the trial's incremental charge. At the 00:36 UTC readback both Workers and the trial stores were present. A teardown dry run for the same stage listed 12 resources to delete and 21 binding changes. The plan included the two Workers, D1, Hyperdrive, the Neon child branch and its dedicated project. Benjamin [approved teardown](../../../explorations/better-auth/decisions/2026-12-04-tear-down-dedicated-access-stage.md) after the receipt was saved. Alchemy reported all 12 resources deleted. At 01:32 UTC on December 5, direct provider reads returned HTTP 404 for both Workers, D1, Hyperdrive, the Neon child and parent branches, and the dedicated Neon project. The preview account and free Neon organization remained readable. Removing the Workers and trial databases retired the stage's SCIM credential and synthetic sign-ins.

The preview account returned zero visible DNS zones and zero email destinations. The access stage had no mail binding. Benjamin [deferred controlled-inbox delivery and redemption](../../../explorations/better-auth/decisions/2026-12-04-defer-inbox-trial-until-sender-ready.md). The browser review after a refusal and the broader adoption decision remain open. [Trial order](../../../explorations/better-auth/decisions/2026-12-04-test-access-before-email.md)

Benjamin confirmed that [only the access stage ran](../../../explorations/better-auth/decisions/2026-12-04-hosted-inbox-unmeasured.md) and that [incremental cost was unmeasured](../../../explorations/better-auth/decisions/2026-12-04-trial-incremental-charge-unmeasured.md). The [second teardown readback](../../../explorations/better-auth/decisions/2026-12-04-only-access-stage-needed-teardown.md) at 03:24 UTC confirmed all seven dedicated resources were still absent. At that check the scoped preview API returned zero visible DNS zones and zero verified destinations.

After reviewing these results, Benjamin chose to [hold broader adoption for the inbox trial](../../../explorations/better-auth/decisions/2026-12-04-hold-adoption-for-inbox.md).

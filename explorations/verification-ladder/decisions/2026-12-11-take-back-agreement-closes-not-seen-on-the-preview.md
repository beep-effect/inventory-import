---
type: Decision
title: "take-back-agreement closes with its fix not seen on the preview"
date: 2026-12-11
state: answered
decides: goals/take-back-agreement#3
chose: orchestrator
asked: delegated
options:
  - "Close now with not seen on the preview"
  - "Redeploy and wait for Benjamin"
  - "Access service token for agents"
recommended: "Close now with not seen on the preview"
answer: "Close now with not seen on the preview"
---

# take-back-agreement closes with its fix not seen on the preview

The orchestrator chose; the agent recommended the same. Benjamin delegated the choice while he is away (to about
2026-12-14).

## Question

Step 3's proof names three places the change is seen: the slow test failing on the code before and passing after, the
screen on a fresh stack, and the pull request's preview. The SPEC's constraint gives the reason for the third:
whether a dropped connection cancels the handler on deployed Workers is not known. The first two are recorded. The
preview of the pull request that built it was deployed and was removed when the pull request merged, before anyone
looked at it. A preview sits behind Cloudflare Access, an email of the preview list and a one-time code sent to it,
which no agent can pass, and staging does not deploy until its cutover. Does the goal close without the preview, wait
for Benjamin to open a redeployed preview, or first give agents a way through Access?

## Answer

The goal closes now. Step 3 is done with its preview look recorded as not seen on the preview, with the reason
above, in the goal's [history](../../../goals/take-back-agreement/history/2026-12-11-not-seen-on-the-preview.md).

## Rationale

The design of step 2 ([decision](../../../decisions/2026-12-10-a-cut-off-take-back-is-finished-and-said.md)) finishes
a cut-off take-back on the next read of the import, and says it. That holds whether or not deployed Workers cancel
the handler when the connection drops: if they cancel it, the next read finishes the take-back; if they do not, the
take-back finishes in its own request. So the open question about deployed Workers decides how often the mend runs,
not whether the person is shown the truth. `CLAUDE.md` allows a change to be closed as not seen where the reason is
written down.

Rejected: redeploy and wait for Benjamin (holds a finished goal open for a check whose answer does not change the
fix); an Access service token for agents (a change to every preview's gate, larger than this goal; kept as a
follow-up in the history).

## How to reverse

A new decision that reopens step 3, for instance once a preview can be reached by an agent or Benjamin has looked;
what the preview shows is then recorded in a new history file of the goal.

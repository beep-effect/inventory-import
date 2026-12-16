---
type: Capture
title: "Product requirements, federated knowledge pilot"
description: "Participants, the T-17 handoff, requirements P-01 to P-09 and measures, copied whole from Benjamin's Downloads/Research on 2026-12-09; only this frontmatter was added."
---

# Product requirements document · Federated knowledge pilot

**Product** `@inventory/knowledge-domain` · **Status** Proposed for exploration · **Audience** Product, engineering, workstream leads and pilot participants

## The decision this pilot should support

A developer can spend an afternoon investigating an issue, record the result privately, and still leave the next person to repeat the investigation. A lead can ask what is blocked and receive three answers from three different dates. The first release should let a contributor share one substantiated finding with a teammate and let a lead see the current, verifiable consequence for their workstream. A successful pilot would justify expanding to another team and one non-engineering source.

The larger product is a network of personal, team and organizational knowledge spaces. People and their agents can contribute. People retain control over what leaves their private space. Each published statement has an owner, a scope, supporting evidence that its audience can inspect, and a history of correction. Markdown, JSON-LD and agent tools are views of the same accepted work. The pilot tests whether these properties improve a real handoff and a real operating decision.

## Who uses it

| Participant | Job to be done | Observable outcome |
|---|---|---|
| Contributor and their agent | Capture a finding while working offline, then offer a useful portion to one team | The contributor sees what would be shared, with whom, and whether the team has accepted it |
| Teammate or delegated coding agent | Reuse a finding inside the repository and check whether it still applies | They can open the team evidence and identify the affected work item, version or interval |
| Authorized team reviewer | Accept a supported proposal, reject one, and correct a prior decision | The review queue shows ownership, disposition and a reason without requiring access to the contributor's private source |
| Workstream lead | Decide which visible blocker to act on today and explain last week's report | The pulse shows a scoped count, effective and knowledge dates, source coverage and a way to inspect its inputs |

## A handoff that exercises the whole product

1. **Capture privately.** A contributor records that work item **T-17** is blocked effective December 1. A private agent session contains the reasoning. The contributor can reopen the note offline after restarting the client. The local view distinguishes a saved draft from a proposal queued for delivery.
2. **Share deliberately.** The contributor prepares a short team-safe statement and selects a ticket comment or other evidence already readable by that team. The preview shows exactly what the reviewer and eventual readers will see. The private session stays in the contributor's space. If no shareable support exists, the contributor can keep the draft or obtain evidence the team may inspect.
3. **Review and use.** On reconnection, `SubmitProposal` delivers one **Pending** proposal. An authorized reviewer can use `AcceptProposal` or `RejectProposal`. Acceptance records the decision and publishes the version together. The teammate's current view then shows **Blocked** and opens the permitted evidence. Their agent can cite that item through its scoped read interface. An explanatory note can preserve a failed approach, the condition under which it failed and the version tested.
4. **Correct the record.** On December 3 the team learns that the blocker actually cleared effective December 2. A reviewer accepts the correction with team-visible support. **Cleared** describes the work item. **Accepted** describes the correction proposal. The earlier acceptance remains in history.
5. **Explain the difference.** Looking at December 2 using information available at the end of December 2 returns **Blocked**. Looking at the same effective date with information available at the end of December 3 returns **Cleared**. With T-17 as the only eligible work item and coverage current, the corresponding blocker counts are one and zero. The lead can open the accepted support for both results. Times in this fixture use UTC and whole-day cutoffs.

## Pilot requirements and acceptance

| ID | Requirement | Evidence for acceptance |
|---|---|---|
| P-01 | Personal capture and authorized offline reading work with the network disconnected. | After a restart, the owner can recover a saved note and a queued submission and inspect eligible cached results. Each shared result displays its last sync. A cloud-only source that was never cached is shown as unavailable offline. |
| P-02 | The contributor controls the sharing boundary. | Team preview and delivered proposal match. Check that the exact released wording and fields are cleared for the target audience and that this audience can inspect supporting evidence. A private source title, excerpt, identifier, URL and attachment are all absent from the team surface. An agent may propose within the contributor's delegated scope. |
| P-03 | Queuing and submission have distinguishable outcomes. | Network loss after submit followed by retry yields one logical **Pending** proposal. An expired grant yields a visible delivery failure. A rejected or failed submission keeps a recoverable private draft. |
| P-04 | A reviewer can adjudicate a proposal and another teammate can use the result. | `AcceptProposal` and `RejectProposal` require reviewer authority. A **Pending** or **Rejected** contradiction leaves the accepted view and lead's number intact. Rejection has a visible reason. Concurrent dispositions produce one result and a clear conflict for the other reviewer. |
| P-05 | Corrections preserve the effective date and the date the organization learned them. | T-17 passes both readings above in the human and agent views. Read-only Markdown and JSON-LD renderings agree on the permitted state, version and evidence at the same checkpoint. Re-reading the historical view reproduces the earlier status for an authorized reader. The current view links the correction and its basis. |
| P-06 | The lead sees an actionable and interpretable pulse. | Count distinct visible work items with an accepted **Blocked** state in the selected workstream. Count each item once despite retries or mentions by multiple agents. Show the visible inventory and coverage interval, including visibly incomplete input. Unknown or stale coverage has its own label. The lead can inspect each counted item. |
| P-07 | Publication withdrawal and reader access changes have distinct effects. | `WithdrawPublication` permanently removes that publication from all ordinary shared reads, including historical queries, links, agent results and counts. Receipt details require an explicitly authorized command or restricted audit path. Removing a reader's team grant ends that reader's team access. If rights to one source change, the same reader may still see a publication only when its wording and fields remain permitted and other authorized evidence supports it. Reconnecting clients apply changes before serving a renewed shared view. |
| P-08 | Everyone can tell who is responsible for information. | A team result identifies its scope, accountable authority, effective date, learned date, permitted evidence and freshness. Show proposer and reviewer identities only where policy allows. When the lead may see the current work-item owner, resolve it from the work tracker and label it as current; otherwise report that the owner is unavailable to this reader. A participant can request a correction. An authorized workstream can see its queue age and unassigned reviews. |
| P-09 | A team can participate without exposing private activity to leadership. | Private drafts, rejected proposals and nonparticipation contribute no work-item counts or individual activity signal to the lead pulse. The pilot permits private-to-team publication only. A future organization release would require its own audience, approved support and accountable decision. |

**Offline access policy is a product decision.** A disconnected recipient may still possess material already delivered. Before admitting sensitive shared sources, the pilot owner and data owner must decide which material may be cached, how long offline access lasts and what happens when the grant cannot be refreshed. The interface must express that policy accurately. Shared material removed on reconnect can still exist in a prior user-controlled export.

## What to measure

The fixture checks above are deterministic acceptance criteria. The following figures are **illustrative pilot targets**, proposed so the team can discuss an appetite and compare outcomes. Pilot measurements will inform any production commitments.

| Product question | Proposed measure, denominator and comparison |
|---|---|
| Does knowledge transfer improve actual work? | Pair 20 representative handoff tasks with the team's present workflow. Compare median time to a correct, evidenced answer and number of correct answers out of **all assigned tasks**. An initial target is 20% less median time with equal or better correctness. Report timeouts separately and keep them in the assigned denominator. Counterbalance order or use comparable task variants to limit learning effects. |
| Does the agent help without importing yesterday's mistake? | Compare memory-off, human-selected evidence, system-retrieved evidence and plausible stale evidence under the same time and token budget. Count tasks rescued and regressed out of all paired tasks. Report answerability, abstentions, evidence support and executable outcomes where available. A sample of 20 is directional, so retain the case-level results. |
| Will teammates maintain it? | Measure proposals reviewed within two working days divided by all proposals old enough for that window. An illustrative target is 80%. Also report outstanding queue age, reviewer minutes per accepted or rejected proposal, and reasons for abandonment. |
| Can a lead trust a zero? | For each sampled workstream/date, reconcile the count against the visible, manually adjudicated work-item inventory. Report exact matches over all sampled snapshots, and mismatches and partial-coverage snapshots separately. The required T-17 fixture and duplicate-delivery cases must pass. A missing connector must produce an incomplete-coverage indicator. |
| Does offline use feel local? | Initial target is p95 under one second for an already-cached scoped work-item lookup. Measure on a named 16 GB RAM laptop with local SSD, 10,000 seeded accepted items, one reader and network disabled. Record CPU, index size, build and sample count. Record cold startup and reconnect lag separately. Remeasure on the slowest device the pilot will actually support. |

The lead's **visible inventory** means work items the caller may know exist. Coverage means the share of *expected, authorized inputs* refreshed within the stated window. Where the denominator itself would disclose restricted work, scope it to visible inputs or return “coverage unknown.” Distinct counts describe recorded work items. They cannot establish team productivity, how many employees are blocked, or the share of all company work affected.

## Rollout and decisions

1. **Local rehearsal.** Use the controlled T-17 fixture with two user identities, a delegated agent and a lead. Exercise the no-network restart, duplicate delivery, rejected proposal, backdated correction and access change. Resolve any disclosure or incorrect current/historical result before using real material.
2. **One workstream.** Invite a small consenting team with a named reviewer and an existing ticket source. Run the pulse alongside its normal status review. Ask participants which action changed after reading an answer, which useful details they withheld, and which review steps cost more time than the handoff saved.
3. **Second workstream and B2B follow-up.** If the paired tasks and lead reconciliation support expansion, test a customer onboarding or support escalation shared across engineering and customer success. Start with a documented ticket or approved excerpt. A restricted customer agreement or mailbox stays in its original scope. Have the customer-data owner approve the permitted summary and the source used to verify it. Confirm a cleared issue changes both teams' visible pulse without exposing other accounts, correspondence or contract terms.

| Decision before expansion | Owner | Why it matters |
|---|---|---|
| Which proposals can each team ratify, who covers the queue and who may withdraw a publication? | Workstream lead and source owner | A reviewer bottleneck gives stale findings the appearance of authority. |
| Which artifacts may move to an organization-wide scope, and who owns their correction? | Publishing team and organizational data owner | Explicit ownership makes cross-team reuse and retraction credible. |
| Which offline retention window and export rules fit each source? | Data owner and security lead | The answer sets the maximum exposure from a disconnected or departing device. |
| What improvement or burden warrants a second team? | Pilot sponsor and participants | Use paired task outcomes, review effort and interviews together. If the utility is weak, improve the workflow before buying more infrastructure. |

Company-wide backfill, a complete CRM model, automated promotion into organizational policy, individual productivity scoring, semantic search tuning, and a fleet of hosted consolidation agents are outside this pilot. Each can be reconsidered against a concrete workstream need. The immediate investment decision is whether one team can reuse what its people learned, correct it when the world changes, and trust what its lead sees.

### Research informing the pilot design

Two coding-agent studies motivated the matched task comparisons and the explicit count of regressions. Both study controlled repository tasks. The team's handoffs, hardware, sources and review behavior require local measurement. [MemDev-Bench](https://arxiv.org/abs/2610.27524) · [VibeMemBench](https://arxiv.org/abs/2609.23570)

The decision to use workstream state and qualitative participant feedback also follows research on the limits of activity measures for developer productivity. [The SPACE of Developer Productivity](https://www.microsoft.com/en-us/research/publication/the-space-of-developer-productivity-theres-more-to-it-than-you-think/)

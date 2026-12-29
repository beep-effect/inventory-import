---
type: Guide
title: Proposing what a goal step waits on
description: When a change in a goal step is worth proposing to the knowledge site, how an agent writes and checks the claim, asks Benjamin for a one-hour grant, sends it and reads the outcome.
---

# Proposing what a goal step waits on

The knowledge site keeps what Benjamin has accepted about goal steps: that a step is Blocked, by what, and when it was
Cleared. An agent proposes; only Benjamin accepts. The goal that
measured a month of real use was dropped on 2026-12-29 ([closing note](../goals/knowledge-app/PLAN.md#closing-note)), so
no month's end is waited for.

## When to consider it

Consider it at one moment: when you change a step's status in a `PLAN.md`, or stop on a step you cannot finish. Ask two
questions.

1. **Did what the step waits on change?** It now waits on something outside your session, or a wait that is published
   has ended.
2. **Can you cite it?** A commit, a pull request, a check run or a plan row on GitHub says so.

Propose when both are yes, at most once for one change.

| What happened | Propose |
| --- | --- |
| The step waits on a pull request, a goal, a step, a decision, a failing check or Benjamin | Blocked, with that reason |
| A published wait on a failing check has ended | Cleared, with the probe below |
| A published wait on a pull request, a goal or a decision has ended | Usually nothing: the site checks these each hour and proposes the clearance itself. Cleared, with the probe below, when Benjamin needs it sooner |
| A published wait on another step or on Benjamin has ended | Nothing. Benjamin clears it; say so in your hand-back |
| The step moved from `todo` to `doing` or `done`, with no wait | Nothing. The plan says it |
| A wait that will end within your own session | Nothing |
| Older steps that nobody proposed | Nothing. There is no backfill |

Do not read the site when a session starts, and never propose on a schedule or from a hook. Each proposal costs
Benjamin an approval and a signature.

## Before you start

The site answers on DankStation only. On another machine, say in your hand-back which step changed and why; do not
tunnel to the site and do not keep a claim to send later.

```bash
export KNOWLEDGE_SITE=https://inventory-knowledge-month-1pky69m.localhost:2443
export KNOWLEDGE_CLIENT=awcgxAqUEwXxVwpaPlKAadPJhGNDQXfM
```

Both are public. The client is "Knowledge month agents".

## 1. Write the claim and check it

```bash
mkdir -p .scratch
bun run beep knowledge example-proposal > .scratch/claim.json
bun run beep knowledge check-proposal --json "$(cat .scratch/claim.json)"
```

The example is the first claim Benjamin accepted, with the cited plan line, a note and a session label added. Change
every field to your own case:

| Field | What it holds |
| --- | --- |
| `item` | The step, `goals/<slug>#<step>` |
| `proposalId` | A new id you choose. Keep it when you send the same claim again |
| `state`, `reason` | `Blocked` or `Cleared`, and what it waits on or waited on |
| `validFrom` | When the state really changed, in UTC, never later than now |
| `support` | At least one pointer that says what you claim. Use full 40-character commits that are on GitHub. The site cannot open a `SessionSegment` |
| `probes` | Checks the site runs before it takes the claim; each must hold. `[]` is allowed for Blocked unless the correction is Refuted |
| `head` | How many claims are published for the step: its `Accepted` entries in `list-my-proposals`, 0 when there are none. That list leaves out clearances the site proposed itself: if the site answers `HeadMoved`, ask Benjamin which revision the step is at |
| `correction` | Left out when `head` is 0. `{"_tag":"Changed"}` when the state changed since, `{"_tag":"Refuted","refutes":<revision>}` when a published claim was wrong |
| `note` | Optional, for Benjamin only |
| `session`, `model` | Your harness, session id and model |

A `GitRange` counts lines from zero and leaves the end out: line 31 of a file is `"start":30,"end":31`.

An agent's `Cleared` keeps the published reason and names the probe that matches it. The month site still runs the older rules. Leave step and Benjamin waits to Benjamin even if the site offers a clearance.

| Published reason | Probe |
| --- | --- |
| `WaitsOnPullRequest` | `{"_tag":"PullRequestState","number":<n>,"is":"Merged"}` |
| `WaitsOnGoal` | `{"_tag":"GoalDone","goal":"<slug>"}` |
| `WaitsOnDecision` | `{"_tag":"DecisionAnswered","decision":"<path without .md>"}` |
| `CheckFailing` | `{"_tag":"CheckConclusion","check":"<name>","commit":"<sha>","is":"Success"}` |

`check-proposal` names every problem it can see and sends nothing. It cannot tell whether the claim is true: open each
pointer yourself and read that it says what you claim.

## 2. Ask for a grant and send it

Run this in the background, because it waits for a person:

```bash
bun run beep knowledge propose --json "$(cat .scratch/claim.json)" --sign-in
```

It prints a link, a code and the scope on standard error. Pass them to Benjamin with your ask tool, with the step and
the claim in one sentence. He opens the link in his own browser on DankStation, signs in there, selects `org_prairie`,
checks that the client is "Knowledge month agents" and that the code and scope match, and approves. The command then
sends the claim by itself.

- **Only Benjamin approves.** Never open the link, sign in on the site or use his session.
- **The grant is never shown.** The command keeps it in memory for that one run, with the one scope the run needs. Do
  not look for it, print it or save it, and do not put one in a file or a shell profile.
- **It lasts an hour and is not renewed.** Each run with `--sign-in` asks again. When Benjamin is away, let the code
  expire and say in your hand-back that the claim was not sent.

A receipt with the proposal's id and digest means the site holds the claim. The next line is the page where Benjamin
accepts or returns it. Give him that link too. He signs with his passkey.

## 3. Read the outcome

Read it when your next step depends on it, not in a loop:

```bash
bun run beep knowledge list-my-proposals --sign-in
```

Find your `proposalId`. The list holds every agent's claims, since they share the client. When `cursor` is not null, pass
it as `--after` for the next page.

| `status` | What it means | What to do |
| --- | --- | --- |
| `Pending` | Benjamin has not ruled | Carry on; do not send it again |
| `Accepted` | It is published | Nothing. The step's next claim has `head` one higher |
| `Rejected` | Returned, with `returnReason` | Read the reason. Propose again only with new evidence or a corrected claim, under a new id |

If a call ends "Sent, but the site's answer could not be read", read this list before you send anything again. What is
published about a step, by anybody, is one read:

```bash
now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
bun run beep knowledge get-work-item --item 'goals/<slug>#<step>' --valid-at "$now" --known-at "$now" --sign-in
```

## When a call is refused

Every refusal prints the site's answer, then what to do. A 401 means that the grant is missing or expired: run the
command again with `--sign-in`. Never drop a probe, change a start time or weaken a claim to get it through.

---
type: Decision
title: "The ingest Worker's daily timer tells Benjamin privately when a machine has gone quiet"
date: 2026-12-03
state: answered
reversal: "Move the check to a scheduled GitHub workflow, or drop the alert and rely on the stamp."
---

Question: who notices when a machine's collector stops? beep-effect's stack stopped for about a month unseen, and a check that runs on the same machine stops with it. The repository is public, so an alert must be private.

Answer: the ingest Worker's own timer. The Worker already sees every upload. On a daily Cloudflare cron it compares each enrolled machine and harness against its last receipt and sends me a private notice when one has gone quiet past a threshold, and says nothing when the machine was simply idle, which the receipt states. No GitHub secret, no extra host. "I chose; the agent recommended the same."

Rationale: the watcher is off the machine and needs no credential in a public repository's Actions. It is what the "silence is not zero" direction of [report 03](../research/03-the-adhd-run.md) asked for: a collector's run writes a receipt (covered, idle, could not parse, or absent), and absence is what the timer looks for. Rejected: a scheduled GitHub workflow (a read credential in a public repository, and a red run is public); the stamp on briefings alone (it relies on someone reading it, which is how a month went by).

Not settled by this: how the notice reaches me, and the threshold.

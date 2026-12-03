---
type: Decision
title: "The notice of a quiet machine reaches Benjamin as an email the Worker sends"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Email"
  - "Push notification"
  - "Private GitHub issue"
recommended: "Email"
answer: "Email"
---

Question: the ingest Worker's daily timer tells me privately when an enrolled machine has gone quiet. How does that notice reach me? [The ingest Worker watches for silence](2026-12-03-the-ingest-worker-watches-for-silence.md) left it open.

Answer: email. The Worker sends one short mail to my verified address through Cloudflare's Email Workers, naming the machine, the harness and its last receipt. "I chose; the agent recommended the same."

Rationale: it needs no new service and no new token, and nothing about it is public. Rejected: a push service (ntfy or Pushover: faster to see, and one more account with a token held as a Worker secret); an issue in a private repository (keeps a history, and needs a GitHub token on the Worker and a repository to hold it).

Not settled by this: whether a teammate's machine notifies them as well as me.

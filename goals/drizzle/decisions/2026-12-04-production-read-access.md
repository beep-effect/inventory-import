---
type: Decision
title: "Production read access: a token in the service account's vault"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Add token to SA vault
  - I send name + refs
  - I run the export myself
  - Skip production for now
recommended: Add token to SA vault
answer: Add token to SA vault
decides: goals/drizzle#11
---

I chose; the agent recommended the same.

I put a read-only D1 token for the production Cloudflare account, and that account's ID, in a vault the 1Password
service account can read. The delegate checks that they are readable without printing them and lists the account's
D1 databases. Then it sends the exact export command, and it runs that one export only after I approve it.
Production is on a different account from staging, and until now the service account had no token for it.

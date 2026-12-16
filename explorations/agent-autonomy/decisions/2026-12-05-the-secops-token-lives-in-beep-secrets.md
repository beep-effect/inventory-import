---
type: Decision
title: "The SecOps service account's token lives in BEEP_SECRETS"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/onepassword-write-route#5
options:
  - "Token goes in BEEP_SECRETS"
  - "Token is on dankserver"
  - "Not made yet"
recommended: "Token goes in BEEP_SECRETS"
answer: "Token goes in BEEP_SECRETS"
---

# The SecOps service account's token lives in BEEP_SECRETS

## Question

Benjamin made the [dedicated SecOps identity](2026-12-04-secops-provisioning-gets-its-own-identity.md): a service
account and its vault. The workstation service account could see neither on 2026-12-05: its ten vaults showed no new
vault, and no SecOps token item was in any vault it reads. Where do the agents get the SecOps identity?

## Answer

I chose to keep the token in BEEP_SECRETS; the agent recommended the same. I save it as an item named
"Service Account Auth Token: SecOps", next to the other service-account tokens. dankserver's three SecOps scripts
read it by reference, and they stay stopped until the item exists.

## How to reverse

Install the token directly on dankserver instead, for example as a systemd credential, so the workstation never
holds it.

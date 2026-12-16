---
type: Decision
title: "Who acts on a directory role change"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Directory connection"
  - "Approving admin"
recommended: "Directory connection"
answer: "Directory connection"
decides: goals/auth-provider-foundations#3
---

# Who acts on a directory role change

An organization’s named directory connection applies a requested role change to an already linked member through Access. Activity identifies the connection as the actor. The connection has no browser login. Benjamin chose this over holding each role change for an organization admin to approve.

The local trial must resolve both the connection and the target member within the organization. The existing People rules, including protection for the last admin, apply. The SCIM request carries no authority to pick the acting member.

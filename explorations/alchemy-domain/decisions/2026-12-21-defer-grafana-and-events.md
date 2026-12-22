---
type: Decision
title: Defer Grafana and 1Password Events until an operator needs them
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake
options:
  - "Defer both clients and check for their introduction"
  - "Require both clients now and define their operator use cases separately"
recommended: "Defer both clients and check for their introduction"
answer: "Defer both clients and check for their introduction"
---

# Defer Grafana and 1Password Events until an operator needs them

## Question

The [brief](../BRIEF.md) names Grafana and 1Password Events in the Distilled clients
row. Neither has an operator command or an installed client. What should
[tests-38](../../../goals/alchemy-domain-uptake/INVENTORY.md#tests-38-a-repository-test-that-lists-each-outside-client-the-brief-names-and-fails-when-one-has-no-importer-and-no-test-of-its-own)
require now?

## Answer

Benjamin deferred both clients. Keep the checks for Resend, Discord, GitHub,
Docker, Cloudflare Analytics and the 1Password deployment provider. The provider
resolves references and does not read Events. The telemetry health probe does
not use a Grafana client.

The clients check must flag either deferred package if added without a caller
and a test. This decision changes only the scope of tests-38.

## Reversal

When an operator needs either client, record the use case and add its caller
and test to the clients check with the dependency.

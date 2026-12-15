---
type: Decision
title: Start with ingestion reads
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Ingestion reads first
  - All documented reads
  - Full SDKs
recommended: Ingestion reads first
answer: Ingestion reads first
---

# Start with ingestion reads

## Question

How much of each provider should the driver expose?

## Answer

Benjamin chose discovery, content, permissions and changes where supported. Expand for a named consumer.

## Rationale

I recommended this scope because unrelated reads add maintenance and writes add authority the reader never needs.
The [QuickBooks precedent](../../../goals/quickbooks-online-driver/SPEC.md) supplies the design pattern.
Its full coverage requirement belongs to accounting.

## How to reverse

Record the consumer, missing operations and new authorization requirements before expanding scope.

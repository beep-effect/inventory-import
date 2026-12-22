---
type: History
title: Checking suggestion replies through the HTTP client
description: The adapter suite and the pass stories exercise canned HTTP completions and provider failures.
---

# Checking suggestion replies through the HTTP client

The [move 5 review](2026-12-15-move-5-close.md) identified gaps in tests-31 and tests-32.
On December 21 the [adapter suite](../../../apps/model/test/Suggester.adapters.test.ts)
and the [pass stories](../../../apps/model/test/SuggestionPass.story.test.ts) passed all 23 tests.
The catalog host and model app also passed their type checks.

## tests-31

The [catalog test layer](../../../packages/catalog/host/src/CatalogTest.test-layer.ts) supplies
a local HTTP response to the OpenRouter client on every attempt. The adapter suite now checks
a valid name and a malformed names array through both the scripted model and the HTTP client.
The valid response names the model. The malformed one produces a retryable `BadAnswer`.
HTTP 500 produces a retryable `Down`. The suite also covers a busy model and a missing key.

## tests-32

The successful stories check the file name and the digest of the questions sent to
`Suggester.suggest`, including the headings and example values. The pass takes one call for
Ana. The real client reads the canned completion. One response suggests nothing. The other
proposes SKU for the sku field. With no scoring key, the second pass reports one column
suggestion. Both stories check the recorded press and the outcome.

The HTTP 500 story checks the failed operation and fallback to rules. The no-key story
takes no allowance and asks no model. These tests use no live provider.

---
type: History
title: Recovering a Review press after an organization switch
description: The page session test keeps the saved command with the member who pressed Review.
---

# Recovering a Review press after an organization switch

- **tests-26**. On December 21 all 45 tests in
  [the page session suite](../../../apps/inventory/test/web/Shell/session.test.ts) passed. During a switch
  from Prairie to Northline the live Review press saves a sent command in the original tab. The original
  import has no recorded act after the refusal. Restoring the saved queue returns exactly one waiting
  entry with the same command. The app type-check and lint of the test file passed. This run used the
  in-memory model and browser storage twin.

The [local stack test](../../../apps/inventory/test/stack/Stack.slow.test.ts) for the Catalog watch
also passed. It checked that the site rechecks the session at expiry and stops the watch after sign-out.
The run selected only that test and skipped the other seven.

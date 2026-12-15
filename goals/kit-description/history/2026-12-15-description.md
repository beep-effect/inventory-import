---
type: History
title: A renderer-independent kit description
description: Step 1 checks the data that a kit hands to a renderer.
---

# A renderer-independent kit description


The standalone [modeling package](../../../packages/foundation/modeling/kit-description/README.md) checks ordered
theme keys, localized phrases, distinct state names and references to accessible names. It has no view dependency.
The kit supplies concrete theme keys and receives localized words from callers, so a renderer need not import
review or catalog code. The December 15 documentation pass for `@inventory/ui` still gates edits in that package.

The package test run passed 21 tests across the identity and component suites. The component suite exercises
round trips, state selection, localized accessible names and refusals, including unexpected markup fields.
Hosted CI owns the type check.

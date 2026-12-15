---
type: History
title: Comparing resolved companion links
description: Step 1 fixtures for direction, location, destination and purpose.
---

# Comparing resolved companion links

The [inventory closeout](../../doc-link-inventory/history/2026-12-15-close.md) clears the prerequisite.
The [comparison](../../../packages/tooling/tool/cli/src/commands/Laws/DocLinks.check.ts) takes
one ordered pair of records. It checks the leading destination of each reference tag and shares
the block parser's purpose test. A repeated destination is a review finding. An absent direction
is a gap even when a different destination resolves or the purpose mentions the right record.

From the repository CLI workspace, `bun run test test/DocLaws.test.ts -t 'companion reference tags'`
passed five [tests](../../../packages/tooling/tool/cli/test/DocLaws.test.ts). They cover both source
locations, wrong and self destinations, duplicate tags, inline and fenced text, an empty purpose
and reciprocal links. The strict link checks still report the empty purpose. Integration with
the two callers follows in step 2.

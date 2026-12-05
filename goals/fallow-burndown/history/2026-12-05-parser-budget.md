---
type: History
title: Complexity of the law parser's budget scan
description: Source revisions, lexical behavior and measured coverage for the scan that bounds a file before parsing it.
---

# The parser budget

The workspace inventory reported 83 cyclomatic and 136 cognitive for `unreadable`. Its estimated CRAP was 106.3. The budget's `enter` measured 10/10 and `isWordChar` measured 9/4. The file was identical in the inventory and at comparison base `5a3658dcf`. [Workspace inventory](https://github.com/beep-effect/inventory-import/actions/runs/47502898469/artifacts/15925966180)

Revision `11bcfc295` gives template text, comments, quoted text, regular expressions, brackets, words and punctuation their own readers. They advance the same offset and update the same bracket and operator counts. The public scanner still reports the source offset and reason when it refuses a file.

The paired hosted run exercises the CLI's fast and slow budget tests at both revisions. Those suites cover the exact bracket and chain limits, refusal locations, line endings, statement heads, template expressions, comments, JSX siblings and regular expressions. Vitest produces a V8 coverage map for the budget source at each revision and Fallow reads that map to calculate CRAP. [Hosted comparison](https://github.com/beep-effect/inventory-import/actions/runs/47506025130)

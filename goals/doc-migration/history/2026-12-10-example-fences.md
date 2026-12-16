---
type: History
title: The last one-line example tags
description: The four remaining @example tags in repo-cli, and gapSentence in cli-help, became run fences.
---

# The last one-line example tags

The four one-line `@example` tags left in `@beep/repo-cli` source each show a result the signature does not, so each
became a titled `ts` fence: `CheckTier.tierTasks`, `SchemaIdiomKind.schemaIdiomKindKey`, `Unread.unreadSentence` and
`TableProblem.tableProblemSentence`. `HelpGap.gapSentence` in `@beep/cli-help` lost `@param` and `@returns`, which
restated the type, and gained a fence for the sentence a missing description becomes. Its category is `formatting`.

Law fixtures in the repository CLI's tests still contain the tag as text the laws read. One experiment under
`scratchpad/` still has a one-line tag. Neither is an export of a package.

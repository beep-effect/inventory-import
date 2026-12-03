---
type: History
title: The access domain adopts its package identity
description: The access domain names its schemas and services through the package composer.
date: 2026-12-03
---

At `16d187f51`, the census counted 28 covered declarations using the old
composer. The source contains 24 covered schemas and four service keys.
The source fix also converted SignUpWords, a private schema outside the
census. The test fix converted the Elsewhere service key in Rules.test.ts.

All existing descriptions carried over. Every declaration kept its name.
A repository search found no test or guide asserting the old identifier root.
Both package type checks, all 79 tests in eight files, package lint and the
identity law passed.

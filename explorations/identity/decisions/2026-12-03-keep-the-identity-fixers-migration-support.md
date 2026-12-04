---
type: Decision
title: Keep migration support in the identity fixer and census
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Keep migration support
  - Retire migration support
recommended: Keep migration support
answer: Keep migration support
---

The fixer must still convert a call of the former API, and the census must
recognize one. Their implementation and fixtures name the methods they read.
Benjamin chose to keep that behavior. The completion check requires zero uses
of the old API in application and package declarations, and the pull request
records the matches in the tool and its fixtures.

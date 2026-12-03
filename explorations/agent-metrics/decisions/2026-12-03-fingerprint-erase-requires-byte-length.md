---
type: Decision
title: Locate a missed secret by its fingerprint and byte length
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Require byte length
  - Match whole tokens
recommended: Require byte length
answer: Require byte length
---

I chose to give the erase command the SHA-256 fingerprint and the original UTF-8 byte length. The agent
recommended the same. The command can then find a value embedded in text, including one split across consecutive
capture segments. I do not supply the secret itself. The result says which evidence could not be scanned.

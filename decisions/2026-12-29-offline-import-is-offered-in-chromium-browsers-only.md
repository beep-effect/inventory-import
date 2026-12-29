---
type: Decision
title: "Offline import is offered in Chromium browsers only"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/offline-import-readiness#8
options:
  - "Chromium browsers only"
  - "Any that passes the check"
  - "Test Safari's engine first"
recommended: "Chromium browsers only"
answer: "Chromium browsers only"
---

# Offline import is offered in Chromium browsers only

**Question.** In which browsers should offline import be offered?

**Answer.** In Chromium browsers only: Chrome, Edge and similar. I chose; the agent recommended the same.

- The automated browser runs use Chromium only, so the offer covers what we have tested.
- In any other browser the person is told that the online import works, and nothing is stored.

**Rejected.** "Any that passes the check" and "Test Safari's engine first".

**Reverse:** a new decision.

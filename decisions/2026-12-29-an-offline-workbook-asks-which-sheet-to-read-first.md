---
type: Decision
title: "An offline workbook with several sheets asks which one to read first"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/offline-import-readiness#5
options:
  - "Ask first"
  - "Read the fullest sheet"
recommended: "Ask first"
answer: "Ask first"
---

# An offline workbook with several sheets asks which one to read first

**Question.** When an Excel file opened offline has several sheets with rows, should the app ask which one to read before it starts?

**Answer.** Ask first. I chose; the agent recommended the same.

- The app lists the sheets with their row counts and marks its own suggestion. The person presses one.
- It costs one press.
- The device holds one offline draft, so asking first avoids losing edits made on the wrong sheet.

**Rejected.** "Read the fullest sheet".

**Reverse:** a new decision.

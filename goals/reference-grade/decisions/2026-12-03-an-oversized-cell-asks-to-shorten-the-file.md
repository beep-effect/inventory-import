---
type: Decision
title: "An oversized upload cell asks the person to shorten the file"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Explain what to shorten (Recommended)"
  - "Keep the current retry message"
recommended: "Explain what to shorten (Recommended)"
answer: "Explain what to shorten (Recommended)"
---

I chose to tell the person what to shorten when a CSV data cell exceeds 32,767 characters. The reader uses the
existing refusal that says the file has cells too long to store and asks the person to shorten the longest
descriptions and choose the file again. The worker posts the refusal before any head or rows are sent.

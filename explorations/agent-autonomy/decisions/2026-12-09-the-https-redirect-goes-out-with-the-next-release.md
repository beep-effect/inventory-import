---
type: Decision
title: The production HTTPS redirect goes out with the next production release
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "With the next release"
  - "Separate apply now"
  - "Not yet"
recommended: "With the next release"
answer: "With the next release"
---

# The production HTTPS redirect goes out with the next production release

## Question

The host-scoped Page Rule that redirects plain HTTP to HTTPS is in code on `main`. It is declared only for
production. When should it be applied?

## Answer

I chose the next production release; the agent recommended the same. It goes out with that release, with
`--include HttpsRedirect`, after the GitHub stack has given the deploy token Page Rules Write. I approve the
`production` environment as usual. No separate apply runs before that.

## How to reverse

Prepare a production apply of only the HttpsRedirect resource, ahead of any release.

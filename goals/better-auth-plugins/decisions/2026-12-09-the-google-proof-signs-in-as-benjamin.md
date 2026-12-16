---
type: Decision
title: "The Google proof signs in with one of Benjamin's own side accounts"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Side account A"
  - "Side account B"
  - "My main account"
  - "Hold the Google proof"
recommended: "Side account A"
answer: "Side account A"
decides: goals/better-auth-plugins#9
---

# The Google proof signs in with one of Benjamin's own side accounts

**Question.** Which Google account signs in to the integration stage for the Google proof?

**Round 1.** The first dialog offered "Dedicated test account", "One of my own accounts" and "Hold the Google proof",
and recommended "Dedicated test account". I answered outside the options: I asked whether an agent could create a test
Google account, since I already have five. An agent cannot, because Google requires phone verification and a CAPTCHA.
So the second round listed my existing accounts.

**Answer.** In round 2 I chose "Side account A"; the agent recommended the same. The offered label named the account's
address; it is replaced here by a stand-in, and the address is held in the AUTH_INTEGRATION_GOOGLE_MEMBER environment
secret. `trial --prepare` seeds that address as a verified member of Prairie with no password, and it is added as a
test user on the consent screen, which stays in Testing. I sign in by hand once. The Google rows are proved once, by
hand, and are not repeatable in CI.

**Not chosen.** "Side account B" and "My main account" were my other accounts. "Hold the Google proof" would leave step
9's Google rows unproved.

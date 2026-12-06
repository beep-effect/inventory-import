---
type: Decision
title: "The 1Password extension spike runs in a hidden throwaway Chrome profile"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-sign-in#3
options:
  - "Hidden throwaway profile"
  - "Use my own Chrome, visibly"
  - "Skip this spike"
recommended: "Hidden throwaway profile"
answer: "Hidden throwaway profile"
---

# The 1Password extension spike runs in a hidden throwaway Chrome profile

## Question

Agent sign-in step 3 tests whether agent-desktop can confirm the 1Password extension's passkey prompt. The agent's
sign-in profile has extensions turned off. How should the spike run?

## Answer

I chose a hidden throwaway profile; the agent recommended the same. A new Chrome profile runs on a hidden display,
gets the 1Password extension from the Chrome Web Store, and agent-desktop drives it through the accessibility bus.
Before asking, the agent checked that agent-desktop can read and click a page in a Chrome on a hidden Xvfb display:
the page's button showed in the tree and an accessibility click changed the page title. If 1Password asks to approve
the browser, the agent asks me first and I click it once.

## How to reverse

Run the spike in Benjamin's everyday Chrome, which shows on his screen, or skip it and record why.

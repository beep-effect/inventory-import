---
type: Decision
title: 'Preventing the clipboard copy meets "clears Klipper afterwards"'
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/blind-secret-capture#4
options:
  - "Prevention counts"
  - "Require removal too"
recommended: "Prevention counts"
answer: "Prevention counts"
---

# Preventing the clipboard copy meets "clears Klipper afterwards"

## Question

The spec says the clipboard fallback clears Klipper afterwards. The copy happens instead on a private display Klipper never watches, so the value never reaches the clipboard history. Does that meet the requirement?

## Answer

I chose that prevention counts; the agent recommended the same. Nothing enters the history, which is stronger than removing it afterwards. The acceptance box is ticked with the witness that found 0 copies before and after.

## How to reverse

Also remove an entry already in the history, through Klipper's popup, which opens on Benjamin's screen and takes focus.

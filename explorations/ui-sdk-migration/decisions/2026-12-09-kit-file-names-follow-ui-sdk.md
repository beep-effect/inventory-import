---
type: Decision
title: "The kit's file and export names follow ui-sdk's"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Follow ui-sdk's names"
  - "Keep today's file names"
recommended: "Follow ui-sdk's names"
answer: "Follow ui-sdk's names"
decides: goals/ui-sdk-migration#1
---

# The kit's file and export names follow ui-sdk's

## Question

Consumers write ui-sdk's shapes. Do the kit's file and export names follow ui-sdk's too (`dropdown-menu` to `menu`, `context-menu` folded into `menu`, `sheet` and `drawer` to `drawer`, `sonner` to `toast`, `radio-group` to `radio`, `input-otp` to `otp-input`)?

## Answer

Follow ui-sdk's names.

## Rationale

I chose; the agent recommended the same. An import path matches the ui-sdk docs page of the same name, so an agent reads the right page. The exports map changes its keys in LZ and consumers update the import paths they already touch. The contract (step 1) lists every rename.

## How to reverse it

A new answered decision in this folder that supersedes this one.

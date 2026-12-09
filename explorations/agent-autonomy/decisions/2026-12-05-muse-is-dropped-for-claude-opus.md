---
type: Decision
title: "Muse is dropped from the publishing harnesses; Claude Opus takes its place"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Interactive app only"
  - "Allow network in config"
  - "No publishing from Muse"
recommended: "Interactive app only"
answer: "no don't use muse use claude opus"
---

# Muse is dropped from the publishing harnesses; Claude Opus takes its place

## Question

Muse's policy allows the guarded feature-branch push, but `muse exec` gives it no network or SSH access and asks
nothing, so the push fails. How does Muse publish?

## Answer

Benjamin first chose the interactive app only, as the agent recommended. When asked for the one hand test that needed,
he answered in his own words: "no don't use muse use claude opus". Muse is not a publishing harness for this
repository and needs no further test. Claude Code on Opus covers that role; its guarded push and protected-case
refusals are in the step-2 runtime receipt.

## How to reverse

Bring Muse back as a publishing harness and run its interactive-app push test.

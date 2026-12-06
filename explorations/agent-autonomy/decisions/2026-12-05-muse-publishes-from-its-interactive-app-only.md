---
type: Decision
title: "Muse publishes only from its interactive app"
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
answer: "Interactive app only"
---

# Muse publishes only from its interactive app

## Question

Muse's policy allows the guarded feature-branch push, but `muse exec` gives it no network or SSH access and asks nothing, so the push fails. How does Muse publish?

## Answer

I chose the interactive app only; the agent recommended the same. Muse publishes only from its interactive app after its own network approval. Benjamin tests that once by hand and the receipt records it. No configuration changes.

## How to reverse

Allow network for the guarded push in Muse's configuration and retest headless, or keep publishing out of Muse sessions.

---
type: Decision
title: "Own the process group at launch"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep #1206 held and add a launch-time group owner"
  - "Land the guarded behavior once its other checks pass"
recommended: "Keep #1206 held and add a launch-time group owner"
answer: "Keep #1206 held and add a launch-time group owner"
decides: goals/check-footprint#2
---

I chose to keep PR #1206 held and establish ownership of the process group when the command starts.
A tool can fork and exit between two guard scans. Its child can still be doing work after the launcher is killed.
By then a numeric group ID alone gives the guard insufficient evidence to signal it safely.

The acceptance test must kill the launcher and verify that a child the guard never observed is cleaned up.

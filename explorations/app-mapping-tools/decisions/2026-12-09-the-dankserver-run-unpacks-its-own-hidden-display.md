---
type: Decision
title: "The dankserver run unpacks its own hidden display"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Unpack Xvfb and xdotool into a user folder"
  - "Install them with sudo"
  - "DankStation, once"
  - "tbk-worker"
recommended: "Unpack Xvfb and xdotool into a user folder"
answer: "Unpack Xvfb and xdotool into a user folder"
decides: goals/app-mapping-tools#16
---

# The dankserver run unpacks its own hidden display

Benjamin delegated the night's decisions to the orchestrator; it chose as the agent recommended. This settles the
setup of [the last components run is on dankserver](2026-12-09-the-last-components-run-is-on-dankserver.md).

## Question

dankserver builds and serves the app, but it has no hidden X display, no `xdotool` and no password-free `sudo`.
`map components` refuses a headed browser off a hidden display, and headless it cannot sign in. How does the run get
a hidden display?

## Answer

`apt download` and `dpkg -x` unpack the `xvfb` and `xdotool` packages into a user folder, with no root and nothing
installed system-wide. Xvfb runs on a free display for this one run and is stopped afterwards; the folder, the
worktree and the ports are left as they were found. The sign-in uses only the app's local development identity,
never a real account. `map components` walks routes, so the review's "Why flagged?" sheet, which has no address, is
reported missed, and the history says so.

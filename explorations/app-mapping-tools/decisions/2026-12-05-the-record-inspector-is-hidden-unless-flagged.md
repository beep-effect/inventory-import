---
type: Decision
title: "The record inspector is hidden unless flagged"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Hidden unless flagged"
  - "Always hidden"
  - "Always on your screen"
recommended: "Hidden unless flagged"
answer: "Hidden unless flagged"
---

# The record inspector is hidden unless flagged

I chose; the agent recommended the same. The eighth review found that `map record` opens Playwright's inspector on my
own screen: the inspector is a second browser Playwright starts with the process's own environment, so the owned
browser's hidden-display launch options never reach it.

- The inspector `map record` opens with `page.pause()` opens on the proven hidden display, the same one the owned
  browser opens on: an Xvfb or Xvnc started for the display `APP_MAP_HIDDEN_DISPLAY` names, never `:0`, `:1` or the
  session's own `DISPLAY`, with no `WAYLAND_DISPLAY`.
- The one exception is a run that asks for my screen with the flag the
  [sign-in decision](2026-12-05-the-sign-in-browser-opens-on-screen-only-by-flag.md) gave `map capture`,
  `--sign-in-on-screen`, which `map record` takes too: then the inspector opens on my own display.
- The owned browser stays on the hidden display, flag or not. A run whose display is not named or not proven hidden is
  refused before anything opens.
- Cases assert on the environment the inspector would get and open no window.

It supersedes none: the sign-in decision covers the owned browser and the sign-in browser, not the inspector.

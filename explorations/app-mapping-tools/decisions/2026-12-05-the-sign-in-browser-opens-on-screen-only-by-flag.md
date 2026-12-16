---
type: Decision
title: "The sign-in browser opens on screen only by flag"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Hidden, sign-in on your screen by flag"
  - "Require the variable"
  - "Allow your own screen"
recommended: "Hidden, sign-in on your screen by flag"
answer: "Hidden, sign-in on your screen by flag"
---

# The sign-in browser opens on screen only by flag

I chose; the agent recommended the same. On the real walk I sign in myself, so the sign-in browser has to reach me.

- Every headed launch of app-map's owned browser opens on the hidden X display `APP_MAP_HIDDEN_DISPLAY` names, with no
  `WAYLAND_DISPLAY`, and is refused before launch when the variable is unset. The refusal names the variable and the
  flag.
- The one exception is `map capture`'s sign-in browser, when the run passes `--sign-in-on-screen`: that browser opens
  on my own display.
- The recording browser, and every other launch, stays on the hidden display even with the flag. A run whose recording
  browser could not open there is refused before the sign-in browser opens.
- The agent display service sets `APP_MAP_HIDDEN_DISPLAY=:97`.
- Cases assert on the launch options and open nothing on the real screen: no variable is refused; the flag puts only
  the sign-in browser on my display; the run is refused before sign-in when the recording browser has no hidden
  display, flag or not.

It supersedes none: the hidden-display rule it narrows was not recorded as a decision.

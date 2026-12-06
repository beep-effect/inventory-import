---
type: History
title: Independent review of the guard after the display check
description: Grok 4.7, a fresh session, reviewed 03ec994c2. The owned browser stays off :0, :1 and the session display. map record still opens the inspector on the person's screen.
---

# Independent review of the guard after the display check

Reviewer: Grok 4.7, a fresh session independent of the implementer and of the earlier reviews. Revision reviewed: `03ec994c2302c4fd40b7e2c0a1ac913584fa599c`, which was `origin/app-mapping-tools/trial-7` at fetch. No browser, dev server, preview, or test was started.

## How it was checked

Read the diff `b6de2b4a..03ec994c2`, the decision of 5 December on the sign-in flag, and the trial record's "seventh review's gap" and "Checks on tbk-worker". Read `HiddenDisplay.schema.ts`, `DisplayServer.service.ts`, `OwnedBrowser.task.ts`, `VerifiedSession.task.ts`, `Record.command.ts`, `Capture.command.ts`, `CaptureSession.task.ts`, `TestConfig.task.ts`, and the `Guard.test.ts` diff. Read the driver's 1.65.1 launch and recorder (the repo pins 1.65.2; that tarball was not in the cache). Resolved `/proc/<pid>/exe` for a symlink and for a renamed copy of a local executable. No request was sent. The window was not seen.

## Gaps

### map record opens the inspector on the person's screen — Gap

`launchDisplay` sends the owned browser to the proven display with `WAYLAND_DISPLAY` removed and `--ozone-platform=x11` (`OwnedBrowser.task.ts:111-117`). `map record` then calls `page.pause()` (`Record.command.ts:118`).

For a headed context the driver enables its debugger at startup. A `pause` on that context pauses it, and the pause opens the recorder. The recorder starts a second browser. That launch copies the owned browser's executable and passes no environment, so the driver uses the process environment: `DISPLAY`, `WAYLAND_DISPLAY` and `XDG_SESSION_TYPE` as the session set them, and no `--ozone-platform`. The re-walk already saw this browser choose the person's screen when `DISPLAY` named a hidden server and `WAYLAND_DISPLAY` was still set.

Reproduction: session `DISPLAY=:0`, `WAYLAND_DISPLAY=wayland-0`, `XDG_SESSION_TYPE=wayland`, `APP_MAP_HIDDEN_DISPLAY=:97` served by `Xvfb :97`. `map record` headed. The owned browser's launch options are `DISPLAY=:97`, no `WAYLAND_DISPLAY`, `--ozone-platform=x11`. The inspector is started later, from the process environment, which those options do not replace. Its window opens on the person's screen.

The same recorder opens during context startup when `PWDEBUG` is set to a value the driver treats as the inspector. That path also forces a headless request headed. `map capture` does not call `pause`, so it hits this only when `PWDEBUG` is set. `map record` hits it on every run.

Severity: blocks step 24.

Fix: the recorder has to be given the hidden launch's environment, because its launch takes none. Before a hidden or headless owned browser is started, and still before `page.pause`, set the process `DISPLAY` to the proven display, remove `WAYLAND_DISPLAY`, and set `XDG_SESSION_TYPE=x11`. Keep the person's environment only for the sign-in browser when `--sign-in-on-screen` is set, and restore it for that launch alone. The owned browser already receives its own env object from `launchDisplay`, so this does not move it.

## Cases

### The seventh review's screen

| Case | Verdict |
| --- | --- |
| `:0`, `:0.0`, `:1`, even when the lock's program is `Xvfb` | Stopped. `proveHidden` refuses numbers 0 and 1 before it reads the process (`OwnedBrowser.task.ts:73`) |
| Session `DISPLAY` `:42`, `:42.0`, `unix:42`, `localhost:42.0`, hidden `:42` | Stopped. The session pattern takes the display number at the end of the value (`OwnedBrowser.task.ts:63`, `:74-76`) |
| `APP_MAP_HIDDEN_DISPLAY` unset, empty, `wayland-0`, `host:0`, `unix:97` | Stopped. The name must be `:n` or `:n.s` (`HiddenDisplay.schema.ts:45`) |
| `:97.0` with `Xvfb` started as `:97` | Opens on display 97, screen 0, the same server |
| Headless, with or without the flag | Stopped. Headless returns first (`OwnedBrowser.task.ts:112`) |
| `--sign-in-on-screen` on the recording browser | Stopped. The second launch is `open(false)` (`VerifiedSession.task.ts:123`). The pre-check uses `onScreen: false` (`VerifiedSession.task.ts:84`) |
| `map record`'s owned browser | Uses `openOwnedBrowser` with `headless: false` and no `onScreen` (`Record.command.ts:83-88`). The owned browser is checked. The inspector is the gap above |
| `map capture` `check-owner` | Headless by default (`Capture.command.ts:62`). No `pause` |

### Attacks on the proof

| Case | Verdict |
| --- | --- |
| A symlink whose name is `Xvfb` and whose target is another program | Stopped. `/proc/<pid>/exe` is the target file. A local symlink of a short-lived executable resolved to the target's path, so the program name is the target's |
| A renamed or copied binary whose path ends in `Xvfb` or `Xvnc` | Passes the name check. Numbers 0 and 1 are still refused, and so is the session's display number. A display the person watches on some other number, served by a renamed binary, would pass. The trial record already states this limit |
| A stale lock, or a socket the lock's pid does not hold | The socket check is `stat` type Socket (`DisplayServer.service.ts:69-70`). It does not require the lock's pid to hold the socket. A lock rewritten to an `Xvfb` pid, with the pathname socket still another server, would pass for a number above 1 that is not the session display. `:0` and `:1` are refused first. Replacing the server after the check and before the browser connects is the same class |
| A command line rewritten to add `:<n>` | The program name comes from the executable link, not the command line (`DisplayServer.service.ts:71-80`). A rewritten command line can only satisfy the "started for this display" check for a process that is already `Xvfb` or `Xvnc` |
| `Xvfb` or `Xvnc` the person is already viewing | Passes when the number is above 1 and is not the session display. A viewer on that server shows the window. The display the session names is refused. The trial record already states the `Xvnc` limit |
| `XAUTHORITY` left in the environment | Passed through. `launchDisplay` removes only `WAYLAND_DISPLAY` and `DISPLAY` (`OwnedBrowser.task.ts:111-117`). The authority file authorizes a display; it does not choose one. A cookie that does not cover the hidden display fails the launch |
| `DISPLAY` or `WAYLAND_DISPLAY` on a child of the owned browser | The owned browser is spawned with the env object from `launchDisplay`. In the 1.65.1 bundle the driver's amend for this browser returns that object unchanged, and the spawn uses it in place of the process environment. A child inherits that environment, which has no `WAYLAND_DISPLAY` |
| `--ozone-platform` on the owned browser | The owned browser's args are `--ozone-platform=x11`, placed after the driver's own switches. Those switches do not set the flag (1.65.1 bundle). No later switch replaces it |
| Another system, with no `/proc` | `readLink` fails, the owner is Absent, the launch is refused (`DisplayServer.service.ts:71-72`) |

### The type-only edits and the write path

| Case | Verdict |
| --- | --- |
| `provideServiceEffect` | Builds `DisplayServer` for `launchSettings` (`OwnedBrowser.task.ts:142-144`). A failure fails the launch. The guard is reached only after that launch |
| `Guard.test.ts` const hoist and `concurrency: 1` | The three `forEach` calls gained `{ concurrency: 1 }`. The expected reasons are the same strings as before |
| A write path reopened | The diff does not touch the guard, the lock, the seal, or the sign-in host rules. `openOwnedBrowser` still seals after launch (`OwnedBrowser.task.ts:301`) |

## Verdict

Step 24 cannot close on `03ec994c2`. The seventh review's hole is closed for the owned browser: `:0`, `:0.0`, `:1`, the session's own display, a server that is not `Xvfb` or `Xvnc`, and a server started for another display are refused before launch, and a name that is not a local display is refused as before. The type-only edits do not change the guard. `map record` still opens the inspector on the person's screen, because that launch never goes through `launchDisplay`.

## Needs Benjamin

Where the inspector opens is not named in the sign-in decision, which covers the owned browser and the sign-in exception. Nothing is written by the choice of screen.

1. Hidden with the owned browser (Recommended). The inspector uses the proven display, with no Wayland display. `map record` puts no window on the person's screen. A person recording looks at that display, as the walk did.
2. On the person's screen. The owned browser stays hidden. The inspector is the window they record in, and `map record` always opens that one window on their screen.
3. A flag, default hidden. `map record` gains a flag. Without it the inspector stays on the hidden display. With it, that window opens on their screen and the owned browser stays hidden.

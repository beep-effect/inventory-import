---
type: History
title: "Step 3, one-time display capture in the agent browser"
description: "Evidence for the blur-first DevTools capture, the vault receipt and a concealed page."
---

# Step 3, one-time display capture in the agent browser

`bun run beep secrets capture-page --page <start of the tab's address> --selector <css> --vault Agent --title <title>`
reads a value a page shows once in the dedicated agent browser. It finds the browser's loopback DevTools port in
the profile's `DevToolsActivePort` and requires exactly one open tab whose address starts with `--page`. One
`Runtime.evaluate` blurs the one element the selector matches, stops selection on it and then reads its field
value or text. The value travels in the DevTools reply to the command alone and is decoded straight into a
redacted value: one line, 5 to 4096 characters.

The command stores the value through the step 1 vault route (`op item create -` with the template on stdin, then
a suppressed `op read`). Only after that write does it replace every copy of the value in the page's text,
attributes and field values with `[stored in 1Password]`. If the write fails, the page keeps the value blurred
for a retry and the command says so. If concealing fails after the write, the command prints the receipt and a
warning to close the tab. Every failure has a fixed message.

`--page` takes an HTTPS origin followed by a path, or a loopback fixture. The command refuses any other address
before contacting the browser.

## Tests

`test/PageCapture.test.ts` drives the real page source over a fake DevTools service and a fake vault. It checks
the order (tab list, read, store, tab list, conceal), the exact four receipt fields and the absence of the planted
canary from stdout, stderr, logs and the failure cause. It also checks that the read expression carries the
selector and never the value, and that the page-side reader blurs before it reads. Further cases cover zero or
two matching tabs, a look-alike origin, a selector that matches no element or several, multiline and short values,
a failed vault write (no conceal) and a failed conceal (receipt and warning), plus five refused page addresses.
Hosted CI runs them. They were not run on this workstation.

## Agent-profile witness

Another session held display `:97`, so the sign-in service could not start. The lane ran the agent profile's
Chrome exactly as that service runs it: the vendor executable, the same profile directory and XDG paths, the
shared `flock` lease and a loopback DevTools port. It ran on a private authenticated Xvfb display (`:131`) instead
of `:97`. A fake `op` came first on `PATH`.

A localhost page showed a synthetic 19-character canary three times: in a `<code id="token">`, a
`<clipboard-copy value>` attribute and an `<input value>`. Before capture, a DevTools screenshot went through
`tesseract`, which found the canary (positive control).

| Run | Exit | Output | Screenshot OCR after | DOM snapshot, accessibility tree and outerHTML after |
| --- | --- | --- | --- | --- |
| capture-page, fake `op` succeeds | 0 | four-field receipt, prefix `CANA`, hash equal to the canary's SHA-256 prefix | 0 hits | 0 hits; 11 mentions of `[stored in 1Password]` across the three captures |
| capture-page, fake `op` fails | 1 | the fixed vault message | 0 hits (element blurred) | value still present, as documented |
| `--selector p` (several matches) | 1 | the fixed unreadable message | not taken | not taken |
| `--page http://localhost:1/` (no tab) | 1 | the fixed unreadable message | not taken | not taken |
| `--page http://example.com/` | 1 | the fixed address message | not taken | not taken |

The fake `op` received the canary once on stdin and nowhere in its arguments. Stdout and stderr held no canary in
any run. The lane closed its tabs, stopped that Chrome and its display, and left the profile lease free.

Not covered: a live provider's one-time page (GitHub's new token page) and the sign-in service on `:97` itself.
The [agent sign-in skill](../../../.agents/skills/agent-sign-in/SKILL.md) now describes the capture.

## Later fix: empty stored values

The fake `op` above read its template from a real pipe, so it could not see a fault in the real one. The vault write
handed `op item create -` the template on a runtime stream, which `op` ignores. `capture-page`, `paste`, `import-qr`
and `mint-github` could therefore store an item with an empty field and still print a receipt. The consoles-as-code lane
found it on a live mint on 2026-12-05 and fixed it in 1fdf659dc, cherry-picked here: the template now reaches `op`
through `sh -c 'cat | exec op "$@"'`, and the read-back compares the stored value with the one written. No live item
was made by the proofs in this note, so none needs repair.

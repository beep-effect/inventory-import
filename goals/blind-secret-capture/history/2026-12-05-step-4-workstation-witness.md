---
type: History
title: "Step 4, workstation Klipper witness"
description: "A synthetic canary pasted through both capture routes never reached the workstation's Klipper."
---

# Step 4, workstation Klipper witness

The [earlier step 4 note](2026-12-05-step-4-qr-and-paste.md) proved the capture routes against a Klipper on a
separate test display. This lane ran them on DankStation against the live Plasma session's Klipper, with a
synthetic canary and a fake `op` first on `PATH`. The fake recorded its arguments and the item template from stdin
and answered with fixed IDs. The lane created no vault item.

A localhost page showed a 31-character canary in a selected field. A driver found the page window and the masked
dialog on the display the command reported, sent Ctrl+C to the page and Ctrl+V and Return to the dialog. It set
`DISPLAY` and `XAUTHORITY` to the private display for every key, so no key reached the desktop.

| Route | Exit | Receipt | Template | Display after |
| --- | --- | --- | --- | --- |
| `beep secrets paste --source http://localhost:<port>/` (disposable profile) | 0 | four fields, length 31, prefix `CANA` | canary once | socket and authority gone |
| `beep secrets paste --reuse-agent-profile --source http://localhost:<port>/` (dedicated profile) | 0 | the same four fields | canary once | socket and authority gone, profile lease free |

Both receipts carried the first eight hex digits of the canary's SHA-256. Both runs called `op item create -` and
then the suppressed `op read` of the returned reference.

The lane counted canary occurrences in the workstation's Klipper before and after each run: in the D-Bus history
(`getClipboardHistoryMenu`), in the current clipboard (`getClipboardContents`) and in the raw bytes of
`~/.local/share/klipper/history3.sqlite*`. It printed counts only, never an entry. Every count was 0 before and
after. The history's byte size did not change during the runs. The lane added, changed and removed no Klipper
entry and did not touch the desktop clipboard.

`beep secrets import-qr` decoded a `qrencode` image of a synthetic `otpauth://totp` URI through the real
`zbarimg`. It printed a four-field receipt for the `otp` field. The template held the URI once and the hash
matched.

## Reading of the clipboard constraint

The specification says the clipboard fallback clears Klipper afterwards. The command meets the acceptance check,
"a pasted test canary is absent from Klipper", by keeping the copy off the desktop clipboard: the copy happens on a
private X server that no Klipper watches, and that server is destroyed before the vault write. Nothing reaches
the desktop history, so nothing needs clearing.

Removing an entry that was already recorded on the desktop is not part of the command. The only per-row removal
found works through the Klipper popup's own button. That popup opens on Benjamin's screen and takes his focus,
which the agent rules forbid. Benjamin is asked to confirm this reading.

Step 4 is done.

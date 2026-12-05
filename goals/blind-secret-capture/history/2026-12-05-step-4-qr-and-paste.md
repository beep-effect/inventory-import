---
type: History
title: "Step 4, local enrollment QR and masked paste"
description: "Synthetic evidence for explicit local capture and the remaining targeted Klipper cleanup gap."
---

# Step 4, local enrollment QR and masked paste

`bun run beep secrets import-qr --image ./enrollment.png --vault Agent --title "Service TOTP"` uses
`zbarimg` to decode a TOTP enrollment URI from the supplied file. It sends the URI to the PATH `op` shim
as an OTP field in a new Login item. The QR receipt describes the full URI. The decoder runs with D-Bus output disabled.

`bun run beep secrets paste --vault Agent --title "Service token"` opens a masked KDE dialog for one
single-line submission of at least five characters and stores it in a new Password item. Both commands send their JSON templates
through stdin, verify the resulting field reference with a suppressed read, and report the existing
four receipt fields.

The focused `SecretCapture.test.ts` run passed 19 cases. The new cases cover both field types, exact
receipts, process arguments, suppressed diagnostics, duplicate seed parameters, multiple QR results,
non-TOTP input, cancellation, and multiline output. A separate end-to-end fixture generated an image with
`qrencode` and imported it through the real CLI and `zbarimg`. On a private Xvfb display, session bus and
temporary home, the real `kdialog` accepted a single Ctrl+V and confirmation. A fake `op` asserted both
stdin templates and both read-back references. Each command printed exactly the expected receipt. The
fixture used synthetic values throughout.

Klipper on the private bus held the planted paste and an unrelated entry before and after submission.
The unrelated entry was preserved. The paste command asks the person to remove the copied entry from Klipper
if it was saved. Targeted removal was not verified. Klipper's public D-Bus interface exposes bulk clear
operations and no per-entry removal method. Step 4 stays in progress.
[Klipper D-Bus interface](https://github.com/KDE/plasma-workspace/blob/master/klipper/klipper.h)

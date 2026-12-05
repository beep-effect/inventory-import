---
type: History
title: "Step 4, local enrollment QR and masked paste"
description: "Synthetic evidence for explicit local capture and the remaining targeted Klipper cleanup gap."
---

# Step 4, local enrollment QR and masked paste

`bun run beep secrets import-qr --image ./enrollment.png --vault Agent --title "Service TOTP"` uses
`zbarimg` to decode a TOTP enrollment URI from the supplied file. It sends the URI to the PATH `op` shim
as an OTP field in a new Login item. The QR receipt describes the full URI. The decoder runs with D-Bus output disabled.

`bun run beep secrets paste --source https://example.com/ --vault Agent --title "Service token"` opens the
source page and a masked KDE dialog on a disposable X display. Use the reported display to copy one new
value in that browser and paste it into the dialog. The command accepts a single line of at least five
characters and stores it in a new Password item. Both commands send their JSON templates through stdin,
verify the field reference with a suppressed read, and report the existing four receipt fields on stdout.

The focused `SecretCapture.test.ts` run passed 21 cases. The new cases cover both field types, exact
receipts, process arguments, suppressed diagnostics, duplicate seed parameters, multiple QR results,
non-TOTP input, cancellation, and multiline output. A separate end-to-end fixture generated an image with
`qrencode` and imported it through the real CLI and `zbarimg`. On a private Xvfb display, session bus and
temporary home, the real `kdialog` accepted a single Ctrl+V and confirmation. A fake `op` asserted both
stdin templates and both read-back references. Each command printed exactly the expected receipt. The
fixture used synthetic values throughout.

The first fixture found that Klipper retained a pasted value when it shared the source display. The current
command allocates its own cookie-authenticated Xvfb server before it opens the source. Chrome and the dialog
use that display and a temporary profile with no access to the source display's session bus. The capture
display is closed before the vault write. The command requires a source URL and provides no shared-display
route.

A second fixture ran real Chrome and `kdialog` in the capture display and real Klipper on a separate test
display with its own session bus. A browser Ctrl+C and dialog Ctrl+V delivered the synthetic value to the
fake vault. On both a successful write and a simulated write failure, the capture display and authority file
were gone, the canary was absent from the separate Klipper history, and that history's prior entry and newer
current selection both survived. A run without a source URL refused before invoking the fake vault.

This proves prevention of new retention for copies made inside the disposable display. It leaves previously
recorded Klipper entries alone. Klipper's public D-Bus interface has no per-entry removal method. Reuse of
the persistent signed-in agent browser and removal of an already recorded entry were outside those runs.
[Klipper D-Bus interface](https://github.com/KDE/plasma-workspace/blob/master/klipper/klipper.h)

## Dedicated profile reuse

`beep secrets paste --reuse-agent-profile` takes the same exclusive lease as the agent Chrome service and
opens an idle profile on a fresh authenticated Xvfb display. Chrome closes normally over an inherited pipe
so it can flush the profile. The command checks that the browser relinquished its profile lock and that the
private display closed before writing to 1Password.

A localhost fixture exercised the real CLI, Chrome and masked KDE dialog with a persistent throwaway
profile and a fake `op`. A sign-in button established the browser session on the first run. The next Chrome
process reached the signed-in page directly. Both runs copied through the page, pasted once into the masked
dialog, and produced the exact expected four-field receipt. Fake `op` checked the stdin value against its
expected hash, verified the field reference and checked that the display authority had already disappeared.
The planted value was absent from stdout and stderr. An independent Xvfb window and its clipboard and
primary selections survived. The default route reached the sign-in page with a disposable profile.

A concurrent capture attempt failed before opening a display. An older service declaration and one with
automatic password-store selection also failed before opening a display. Cancellation and a simulated
vault failure left the display and authority gone. The fixture supplied the service metadata through a
stand-in for `systemctl`. The actual unit passed systemd syntax verification.

The reuse option requires the loaded service to declare the basic password store for a profile already
provisioned with that store. The shipped service selects its store automatically. Existing native keyring
compatibility has no witness. The live service, its profile and the workstation clipboard stayed untouched.

## Targeted history removal fixture

The coordinating agent independently exercised the native Klipper widget in two throwaway processes on
private Xvfb, D-Bus and AT-SPI sessions. A unique public fixture marker resolved to one row in the active
popup. Activating that row's own **Remove from history** button removed the synthetic middle entry.
Missing and ambiguous markers caused no action. The older and newer entries and the current X clipboard
survived saving and restarting Klipper. A separate negative control showed that a blind search followed
by Down and Delete can remove an unrelated row when its target is absent.

That fixture proves per-row removal for an identifiable synthetic entry. Identifying that entry safely
on the workstation and integrating the operation into capture still need proof. Step 4 remains doing.

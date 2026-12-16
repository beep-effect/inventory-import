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

[Benjamin chose to keep the existing profile and its native keyring](../../../explorations/agent-autonomy/decisions/2026-12-05-keep-the-existing-hidden-browser-profile.md).
`beep secrets paste --reuse-agent-profile` starts a dedicated capture service instance on a fresh authenticated
Xvfb display. The service uses the same profile lease and native keyring environment as the sign-in service.
A private pipe carries the one browser shutdown request, and Chrome's reply descriptor goes to `/dev/null`.
The command requires the service's clean-exit marker and closes the display before writing to 1Password.

An isolated user manager ran the sign-in and capture units with real Chrome and `kdialog`, a throwaway
profile, a localhost login, and fake `op`. The sign-in window stayed open when a competing capture was
refused. After normal browser shutdown, capture reopened the signed-in page directly and accepted the
single copy and masked paste. A second capture request was refused while that instance held the lease.
Fake `op` verified the concealed stdin field against its expected hash and asserted that the display authority
was already gone. The CLI returned the exact four receipt fields and omitted the full planted value.

Cancellation and a simulated vault failure released the service, profile lease, X display and authority.
The disposable route reached the sign-in page. An independent fixture X window and its clipboard and
primary selections survived. The fixture also started an unlocked GNOME test keyring. Chrome stalled
during D-Bus startup in that isolated setup, so the passing end-to-end run disabled the browser's buses
in the fixture units only. The repository units keep the native keyring environment.

### Native keyring acceptance

A second fixture discarded its inherited environment. It prepared its own cgroup, HOME, unused profile
path, runtime, unit load path, target, and empty D-Bus activation directory before starting either bus or
the user manager. The session and system buses each listened on a socket under the fixture runtime. The private
session bus had a distinct GNOME Secret Service owner and an unlocked default collection. Chrome ran with
both private buses and its shipped automatic password-store selection.

The sign-in service opened the localhost page and completed sign-in through the browser. After that
browser closed normally, a new capture service PID opened the signed-in page directly. A metadata-only
D-Bus monitor matched the sign-in browser PID to `OpenSession`, `SearchItems`, and `CreateItem`, and the
capture browser PID to `OpenSession`, `SearchItems`, and `GetSecrets`. These calls establish that both
browser processes used the private native keyring. The monitor recorded method headers only.

The new browser's copy button and the masked dialog delivered one synthetic value to fake `op`. The
receipt matched all four fields, and the full planted value stayed out of stdout and stderr. Busy capture,
cancellation, simulated vault failure, and disposable-profile isolation also passed. The fixture cleaned up
its browser instances, displays, buses, runtime and manager. The live KDE profile and GitHub two-factor
authentication remain separate witnesses.

## Targeted history removal fixture

The coordinating agent independently exercised the native Klipper widget in two throwaway processes on
private Xvfb, D-Bus and AT-SPI sessions. A unique public fixture marker resolved to one row in the active
popup. Activating that row's own **Remove from history** button removed the synthetic middle entry.
Missing and ambiguous markers caused no action. The older and newer entries and the current X clipboard
survived saving and restarting Klipper. A separate negative control showed that a blind search followed
by Down and Delete can remove an unrelated row when its target is absent.

That fixture proves per-row removal for an identifiable synthetic entry. Identifying that entry safely
on the workstation and integrating the operation into capture still need proof. Step 4 remains doing.

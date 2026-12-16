---
type: History
title: Step 3 spike, agent-desktop answers the 1Password extension's passkey prompts
description: What the 1Password extension showed in a hidden throwaway Chrome profile on December 5 when agent-desktop saved and then used a test passkey on the webauthn.io demo.
---

## Result

agent-desktop read and answered both 1Password extension prompts in a Chrome that never appeared on Benjamin's
screen. It saved a test passkey for webauthn.io and then signed in with it. The demo answered "You're logged in!".

## How it was run

The decisions for this step: a [hidden throwaway profile](../../../explorations/agent-autonomy/decisions/2026-12-05-the-extension-spike-runs-in-a-hidden-throwaway-profile.md),
the [webauthn.io demo](../../../explorations/agent-autonomy/decisions/2026-12-05-the-passkey-spikes-use-the-webauthn-io-demo.md)
and the [beep-p0-spike3 vault](../../../explorations/agent-autonomy/decisions/2026-12-05-the-spike-passkey-goes-in-beep-p0-spike3.md).

- Display: Xvfb on `:98`, nothing on Benjamin's desktop.
- Chrome: a new, empty profile, started with `env -u WAYLAND_DISPLAY DISPLAY=:98 ACCESSIBILITY_ENABLED=1
  google-chrome --ozone-platform=x11 --force-renderer-accessibility` and a DevTools port on `127.0.0.1`.
  Without `ACCESSIBILITY_ENABLED=1` the hidden Chrome did not show on the accessibility bus.
- The 1Password extension (8.12.48) was installed in that profile and linked to the desktop app. The native messaging
  manifest had to be copied into the profile's `NativeMessagingHosts` folder. BrowserSupport then logged that the
  browser was verified and connected to the desktop app.
- agent-desktop 1.3.1 read the page and the extension's prompts through the accessibility tree and clicked them.
  `type` was refused on the webauthn.io username field (no editable action), so the throwaway username
  `agentspike12051145` was entered over DevTools. No secret was typed by any route.

## What the screens showed

1. Register on webauthn.io: the extension opened an in-page frame named "1Password" with the heading
   "Save passkey?", a vault menu reading "Ben's Vault Employee" and a "Save" button.
2. agent-desktop opened the vault menu and picked `beep-p0-spike3`. The vault `agent-spikes`, made for this spike,
   never appeared in the menu, even after reopening it and reloading the page; Benjamin chose `beep-p0-spike3`
   instead. agent-desktop clicked "Save". The demo showed "Success! Now try to authenticate...".
3. agent-desktop clicked "Authenticate". The extension showed a button "Sign in with webauthn.io —
   agentspike12051145" under "Use passkey". agent-desktop clicked it.
4. The demo went to its profile page: "You're logged in!" and "Credentials for agentspike12051145".

No 1Password unlock or re-authentication prompt appeared; the desktop app was already unlocked.

## Cleanup

The browser was closed over DevTools, Xvfb `:98` was stopped and the throwaway profile folder, which held the linked
extension, was deleted. Benjamin deleted the test passkey item, "webauthn.io", from `beep-p0-spike3` himself the same
day; his screenshot of 1Password showed "Deleted “webauthn.io”" with the vault left holding only `spike3-rotating` and
`spike3-telegram`. That deletion is also the proof that the item had been saved in that vault.

## Not verified

- Whether anything showed on Benjamin's own screen during the run, such as a 1Password desktop notification.
- The route on a real site. It ran on the webauthn.io demo only, not on GitHub or Cloudflare, so the skill does not
  make it a route.

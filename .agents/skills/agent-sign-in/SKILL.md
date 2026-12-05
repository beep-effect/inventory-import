---
name: agent-sign-in
description: Uses the API or CLI first for GitHub and Cloudflare, then the dedicated Chrome profile, run hidden, and 1Password clipboard for browser-only sign-in or GitHub Confirm access.
---

# Agent sign-in

Use the provider API or CLI if it supports the requested operation. For browser-only work, use the dedicated
Chrome profile on DankStation, run on a hidden display. It must never appear on Benjamin's screen or take his
keyboard focus.

| Provider | Login item | Fields |
| --- | --- | --- |
| GitHub (owner, `kriegcloud`) | `op://beep-automation-admin/Github krieg.cloud` | username, password, a passkey; no one-time code |
| Cloudflare | `op://BEEP_SECRETS/Cloudflare Elpresidank` | username (email), password, one-time password |

## Open the agent profile, hidden

Start the workstation service from any shell on DankStation. Repeating the start reuses the same browser.

```sh
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
systemctl --user start inventory-import-agent-chrome.service
agent_profile="$HOME/.local/share/inventory-import-agent-chrome/chrome"
agent_port=$(head -n 1 "$agent_profile/DevToolsActivePort")
export XAUTHORITY="$XDG_RUNTIME_DIR/inventory-import-agent-display/Xauthority"
```

Connect the browser controller to `http://127.0.0.1:$agent_port`. The service starts an authenticated Xvfb
on display 97 and waits for Chrome to publish its debugging port. A display collision or an active owner of the
profile stops startup. Inspect the service status if startup fails. Use this session's page-scoped DevTools input
for focus, clicks, typing and paste. For a paste, send `Input.dispatchKeyEvent` keyDown and keyUp for Ctrl+V with
`commands: ["paste"]` on keyDown. Desktop keyboard and clipboard tools target Benjamin's session.

Set `XAUTHORITY` again in each new shell. Pass `OP_CLIP_DISPLAY=:97` directly to every `op-clip` invocation.
Close the session with `systemctl --user stop inventory-import-agent-chrome.service`. This releases its private
display and debugging port. The dedicated profile persists between visits.

### Install or restore on DankStation

From the repository root, install the two user services and the Chrome flags for this profile. Start the browser on demand.

```sh
skill_dir=.agents/skills/agent-sign-in
profile_config="$HOME/.local/share/inventory-import-agent-chrome/config"
install -d -m 0700 "$profile_config"
install -d "$HOME/.config/systemd/user"
install -m 0644 "$skill_dir"/inventory-import-agent-{display,chrome}.service "$HOME/.config/systemd/user/"
install -m 0600 "$skill_dir/chrome-flags.conf" "$profile_config/chrome-flags.conf"
XDG_RUNTIME_DIR="/run/user/$(id -u)" systemctl --user daemon-reload
```

The packaged Chrome wrapper also reads this profile's `chrome-flags.conf`. It keeps the old direct-launch command
headless in older checkouts. The service uses the vendor executable on its own X server so a page can use that
display's clipboard.

### Reuse the profile for one masked capture

Use `bun run beep secrets paste --reuse-agent-profile --source https://example.com/ --vault Agent --title "Service token"`
when the dedicated profile is idle and was already provisioned with Chrome's basic password store. The loaded
Chrome service must use the shared lease above and explicitly declare `--password-store=basic` in its Chrome
arguments. The shipped sign-in service uses Chrome's automatic storage backend. Use the disposable capture
route for that configuration. Reuse supports a known-compatible profile and makes no change to its password
store. Use the display and authority printed by the command. It opens its own private display and closes that
display and browser before writing to the vault. Without the flag, the command opens a disposable profile.

## Sign in or confirm access

1. Check the page's origin and the account it asks for before you focus a field.
2. Focus the field in the hidden page. With the display environment above, run `OP_CLIP_DISPLAY=:97 OP_CLIP_TIMEOUT=45 op-clip "op://<vault>/<item>/<field>"`. It offers the
   value on that display's clipboard only and withdraws it after the timeout. Wait one to two seconds, then paste
   once. A paste sent at once has landed one character or nothing.
3. Check a username or email field by comparing a hash of its value with a hash of the vault field. Print neither
   value. Never read back a password field's value, its length included. Judge the password by the next screen.
   A form left on "Please fill out this field." means the paste missed: run `op-clip` again and paste again. Prefer
   clicking the form's submit button to pressing Enter.
4. If the provider asks for a second factor and the item has a one-time password, choose the authenticator-app
   option. Focus its field, run `OP_CLIP_DISPLAY=:97 OP_CLIP_TIMEOUT=45 op-clip "op://<vault>/<item>/one-time password?attribute=otp"`, and paste once. Submit promptly. If the code has expired, get a fresh one with the same
   command.
5. Check the requested screen. Record the provider, each screen's title and prompt, what was pasted (by field name,
   never by value) and the resulting screen. Take no screenshot while a secret shows in clear text. If `op-clip`
   reports a 1Password read failure, run `op-doctor` once and follow what it reports.
6. Change no setting. The work ends once access is confirmed or the requested page loads.

## Flows seen (2026-12-05)

Full record: `goals/agent-sign-in/history/2026-12-05-step-2-witness.md`.

- **Cloudflare.** At `dash.cloudflare.com/login` ("Sign in to Cloudflare"), Email and Password were pasted, then
  submitted. The account home loaded ("Default account", "What are we building today?"). No second factor was asked.
- **GitHub.** The profile had no session, so `github.com/settings/admin` redirected to `github.com/login`. Username and
  password were pasted, then submitted. The next page was `github.com/sessions/two-factor/webauthn`, titled
  "Two-factor authentication": "Authenticate using your passkey.", "This browser or device is reporting partial
  passkey support.", "Use passkey" and "More options". "More options" lists GitHub Mobile, Authenticator app, SMS
  Code and 2FA recovery code. The owner item holds none of these, so the flow stops there. "Confirm access" was never
  reached.

## When the browser needs Benjamin

Stop on the screen and ask in any of these cases:

- **The passkey is the only factor the item can answer.** For example, GitHub's "Two-factor authentication" page
  ("Authenticate using your passkey.") when the item has no one-time password.
- **A device approval.** For example, GitHub Mobile, or an email or phone approval.
- **A CAPTCHA, or any check meant for a person.**

Never use a second factor the item does not hold, never attempt the passkey from the hidden profile, and never solve a
CAPTCHA. Ask with the harness's ask tool, or under **Needs Benjamin** in a headless hand-back. Give the screen's exact
title and prompt and the specific action you need. Keep every secret value out of the request. Give him a browser
action, never a script to run.

Keep the browser hidden while waiting for Benjamin. If he explicitly asks to take over visibly, stop the service
first. For that handoff only, use the vendor executable `/opt/google/chrome/google-chrome` with the dedicated
profile and its isolated HOME and XDG directories on his Wayland session. Close it after the handoff and resume
with the service. Hold the same lease by prefixing the launch with
`/usr/bin/flock --nonblock --no-fork "$HOME/.local/share/inventory-import-agent-chrome"`.

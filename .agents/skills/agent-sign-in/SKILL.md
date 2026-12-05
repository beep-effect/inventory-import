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

Pick a free display number and a free loopback port, then start a hidden display and Chrome on it:

```sh
Xvfb :97 -screen 0 1440x900x24 -nolisten tcp &
agent_chrome_root="$HOME/.local/share/inventory-import-agent-chrome"
env -u WAYLAND_DISPLAY DISPLAY=:97 HOME="$agent_chrome_root" XDG_CONFIG_HOME="$agent_chrome_root/config" \
  XDG_CACHE_HOME="$agent_chrome_root/cache" XDG_DATA_HOME="$agent_chrome_root/data" \
  XDG_STATE_HOME="$agent_chrome_root/state" google-chrome-stable --ozone-platform=x11 \
  --user-data-dir="$agent_chrome_root/chrome" --profile-directory=Default \
  --remote-debugging-port=9347 --remote-debugging-address=127.0.0.1 \
  --no-first-run --no-default-browser-check --disable-sync --disable-extensions about:blank &
```

Keep `XDG_RUNTIME_DIR` and `DBUS_SESSION_BUS_ADDRESS` from the local user session. The profile path is
`$HOME/.local/share/inventory-import-agent-chrome/chrome/Default`. Use the same profile on every visit, so that the
providers recognize the browser. The session lives in that directory and survives a restart.

Drive the page over the DevTools protocol on that loopback port. Never use the desktop's accessibility tree, a
synthetic desktop key or a window activation. Use `Runtime.evaluate` to read the page's text and to focus a field
with `element.focus()`, and `Page.captureScreenshot` to see the page. To paste, send `Input.dispatchKeyEvent` keyDown
then keyUp with `{modifiers: 2, key: "v", code: "KeyV", windowsVirtualKeyCode: 86, commands: ["paste"]}`. It pastes the
hidden display's clipboard into the focused field.

When you are done, close Chrome, then Xvfb.

## Sign in or confirm access

1. Check the page's origin and the account it asks for before you focus a field.
2. Focus the field. Run `OP_CLIP_DISPLAY=:97 OP_CLIP_TIMEOUT=45 op-clip "op://<vault>/<item>/<field>"`. It offers the
   value on that display's clipboard only and withdraws it after the timeout. Wait one to two seconds, then paste
   once. A paste sent at once has landed one character or nothing.
3. Check a username or email field by comparing a hash of its value with a hash of the vault field. Print neither
   value. Never read back a password field's value, its length included. Judge the password by the next screen.
   A form left on "Please fill out this field." means the paste missed: run `op-clip` again and paste again. Prefer
   clicking the form's submit button to pressing Enter.
4. If the provider asks for a second factor and the item has a one-time password, choose the authenticator-app
   option. Focus its field, run `OP_CLIP_DISPLAY=:97 OP_CLIP_TIMEOUT=45 op-clip "op://<vault>/<item>/one-time
   password?attribute=otp"`, and paste once. Submit promptly. If the code has expired, get a fresh one with the same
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

To hand over, quit the hidden Chrome. Only after Benjamin agrees, open the same profile visibly on his desktop for him
to act. That is the same launch without `env -u WAYLAND_DISPLAY DISPLAY=:97` and without the debugging flags, with
`--ozone-platform=wayland`. When he is done, quit it and go back to the hidden launch. The session he left in the
profile carries over.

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
install -m 0644 "$skill_dir"/inventory-import-agent-{display,chrome,capture@}.service "$HOME/.config/systemd/user/"
install -m 0600 "$skill_dir/chrome-flags.conf" "$profile_config/chrome-flags.conf"
XDG_RUNTIME_DIR="/run/user/$(id -u)" systemctl --user daemon-reload
```

The packaged Chrome wrapper also reads this profile's `chrome-flags.conf`. It keeps the old direct-launch command
headless in older checkouts. The service uses the vendor executable on its own X server so a page can use that
display's clipboard.

### App-map browsers on this display

`bun run beep map capture` and `bun run beep map record` open a headed browser only on the hidden X display that
`APP_MAP_HIDDEN_DISPLAY` names, and refuse to launch without it. Start the display service and run them with
`APP_MAP_HIDDEN_DISPLAY=:97`. Only `map capture --sign-in-on-screen` puts its sign-in browser on the person's own
screen, for Benjamin to sign in himself; the recording browser stays hidden.

### Reuse the profile for one masked capture

Use `bun run beep secrets paste --reuse-agent-profile --source https://example.com/ --vault Agent --title "Service token"`
when the source needs the existing signed-in profile. Install and reload the user services above first. The
capture instance takes the same exclusive profile lease as the sign-in service and inherits the user manager's
native keyring environment. If the profile is already in use, the capture exits and leaves its owner running.
Use the display and authority printed by the command and initiate the copy on the source page. The masked
dialog uses that display without a desktop session bus. The command confirms that the capture browser and
display have closed before writing to the vault. Without the flag, it opens a disposable profile.

### Capture a value a page shows once

When a page shows a new token or key once, take no screenshot, snapshot or page-text read after the form that
reveals it. Pick a CSS selector for the element from the page's structure (ids, classes and tag names, never its
text), and run, while the sign-in service runs:

```sh
bun run beep secrets capture-page --page https://github.com/settings/tokens --selector "#new-oauth-token" --vault Agent --title "GitHub token"
```

`--page` is the start of the one open tab's address. The command blurs the element, reads it over DevTools into
the command alone, stores it in 1Password, replaces every copy in the page with `[stored in 1Password]` and prints
the four-field receipt. If the vault write fails, the value stays on the page, blurred: run the command again and
take no snapshot until it succeeds.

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
- **GitHub sign-in.** The profile had no session, so `github.com/settings/admin` redirected to `github.com/login`.
  Username and password were pasted, then submitted. The next page was `github.com/sessions/two-factor/webauthn`,
  titled "Two-factor authentication": "Authenticate using your passkey.", "This browser or device is reporting partial
  passkey support.", "Use passkey" and "More options". "More options" lists GitHub Mobile, Authenticator app, SMS
  Code and 2FA recovery code. The owner item holds none of these, so sign-in needs Benjamin: with his yes, GitHub
  Mobile was chosen, he entered the number from the page in the app, and Account settings loaded as `kriegcloud`.
  The session then stays in the profile.
- **GitHub Confirm access.** Once signed in, GitHub asks for sudo mode on sensitive pages, such as
  `github.com/settings/personal-access-tokens/new`, about two hours after the last authentication. Within those two
  hours it does not ask: at 13:22 UTC the Webhooks settings and the token forms opened directly. At 15:27 UTC the
  Webhooks settings still opened directly, but the token form returned "Confirm access" ("Signed in as @kriegcloud")
  with Use passkey ("Webauthn isn't supported" in this browser), Use GitHub Mobile, Use your authenticator app and
  Use your password. Follow "Confirm GitHub access" below. Do not choose GitHub Mobile, which sends Benjamin a request.

## Confirm GitHub access

The profile must already be signed in. If the page is `github.com/login` or "Two-factor authentication", that is
sign-in, not sudo mode: see above.

1. Check that the page is titled "Confirm access" and reads "Signed in as @kriegcloud".
2. Click **Use your password**, a button in the page. This shows the `sudo_password` field. Focus that field in the
   page.
3. Run `OP_CLIP_DISPLAY=:97 OP_CLIP_TIMEOUT=45 op-clip "op://beep-automation-admin/Github krieg.cloud/password"`,
   wait one to two seconds, paste once and click **Confirm**.
4. GitHub returns the page that asked, here "New fine-grained personal access token". Record its title. Fill and
   submit nothing on it unless the task asks for that.
5. Clear the hidden display's clipboard (`DISPLAY=:97 xclip -selection clipboard -i </dev/null`), close the tabs
   you opened and stop the service.

If "Use your password" is missing, stop and ask Benjamin. Name the options the page shows.

## Use an agent-owned passkey

This route is for a passkey the agent registered itself, whose key it holds in 1Password. It never applies to
Benjamin's own passkeys, such as the one on the GitHub owner item. Proven on the webauthn.io demo on 2026-12-05:
`goals/agent-sign-in/history/2026-12-05-step-4-virtual-authenticator.md`. Adding a passkey to a real account adds a
credential to it: ask Benjamin first.

1. On the hidden page's DevTools session, send `WebAuthn.enable`, then `WebAuthn.addVirtualAuthenticator` with
   `protocol: "ctap2"`, `transport: "internal"` and `hasResidentKey`, `hasUserVerification`, `isUserVerified` and
   `automaticPresenceSimulation` all true. The authenticator lives only as long as that DevTools session.
2. **To register,** use the site's own button, then read the credential with `WebAuthn.getCredentials`. Send it to
   1Password at once as an item JSON template on stdin, with the fields `username`, `credentialId`, `rpId`,
   `userHandle`, `signCount` and a concealed `privateKey`. `op` reads a template only from a real pipe: run it as
   `cat | op item create --vault <vault> -` (or `cat | op item edit <id> --vault <vault>`) behind a shell, never with
   a runtime's socket as its stdin, and never put the key in an argument or a file. Print no field but the count of
   credentials.
3. **To sign in,** read each field with `op read "op://<vault>/<item>/<field>"` into the client's memory and load it
   with `WebAuthn.addCredential` (`isResidentCredential: true`), then use the site's own sign-in button.
4. After each use, read `signCount` from `WebAuthn.getCredentials` and write it back to the item
   (`op item edit <item> signCount=<n>`; the count is not secret). A site may refuse a counter that does not grow.
5. Close the DevTools session or remove the authenticator when done.

## When the browser needs Benjamin

Stop on the screen and ask in any of these cases:

- **The passkey is the only factor the item can answer.** For example, GitHub's "Two-factor authentication" page
  ("Authenticate using your passkey.") when the item has no one-time password.
- **A device approval.** For example, GitHub Mobile, or an email or phone approval.
- **A CAPTCHA, or any check meant for a person.**

Never use a second factor the item does not hold, never attempt Benjamin's passkey from the hidden profile (only an
agent-owned one, as above), and never solve a CAPTCHA. Ask with the harness's ask tool, or under **Needs Benjamin** in a headless hand-back. Give the screen's exact
title and prompt and the specific action you need. Keep every secret value out of the request. Give him a browser
action, never a script to run.

Keep the browser hidden while waiting for Benjamin. If he explicitly asks to take over visibly, stop the service
first. For that handoff only, use the vendor executable `/opt/google/chrome/google-chrome` with the dedicated
profile and its isolated HOME and XDG directories on his Wayland session. Close it after the handoff and resume
with the service. Hold the same lease by prefixing the launch with
`/usr/bin/flock --nonblock --no-fork "$HOME/.local/share/inventory-import-agent-chrome"`.

---
name: agent-sign-in
description: Uses the API or CLI first for GitHub and Cloudflare, then the dedicated Chrome profile and 1Password clipboard for browser-only sign-in or GitHub Confirm access.
---

# Agent sign-in

Use the provider API or CLI if it supports the requested operation. For browser-only work, use the dedicated
Chrome profile on DankStation. For the first GitHub owner sign-in, wait for Benjamin to confirm that he moved
the login item into an agent-readable vault. He owns the move.

## Open the agent profile

Run this in the local Plasma session. From a shell outside the desktop session, get the current
`XDG_RUNTIME_DIR`, `DBUS_SESSION_BUS_ADDRESS` and `WAYLAND_DISPLAY` from the local user session first.

```sh
agent_chrome_root="$HOME/.local/share/inventory-import-agent-chrome"
env HOME="$agent_chrome_root" XDG_CONFIG_HOME="$agent_chrome_root/config" \
  XDG_CACHE_HOME="$agent_chrome_root/cache" XDG_DATA_HOME="$agent_chrome_root/data" \
  XDG_STATE_HOME="$agent_chrome_root/state" google-chrome-stable --ozone-platform=wayland \
  --user-data-dir="$agent_chrome_root/chrome" --profile-directory=Default \
  --force-renderer-accessibility --no-first-run --no-default-browser-check \
  --disable-sync --disable-extensions about:blank
```

In that window, `chrome://version` should report
`/home/elpresidank/.local/share/inventory-import-agent-chrome/chrome/Default` as the profile path.
Use this same profile on later visits so that the providers can recognize the browser. Keep its session
data in this directory. Use a browser control surface that can target this window and issue a paste on
the local Plasma clipboard.
The launch disables extensions for sign-in, including those Chrome provisions automatically on this workstation.

## Sign in or confirm access

1. Verify the provider's origin and the intended account before focusing the password field.
2. Run `OP_CLIP_TIMEOUT=45 op-clip "op://<vault>/<item>/<password-field>"` with the authorized reference.
   Paste once with Ctrl+V within 45 seconds and submit the form. Keep the clipboard contents and filled field
   values out of snapshots, logs, screenshots and receipts.
3. If the provider asks for a second factor, select the authenticator app or one-time-code option when offered.
   Focus that field, run `OP_CLIP_TIMEOUT=45 op-clip "op://<vault>/<item>/one-time password?attribute=otp"`,
   and paste once with Ctrl+V. Submit promptly. If the provider says the code expired, obtain a fresh code
   with the same command.
4. Verify the requested screen in the same window. Record the provider, the prompt you observed and the
   resulting screen. If `op-clip` reports a 1Password read failure, run `op-doctor` once and follow its
   sanitized diagnostics.

## When the browser needs Benjamin

If a passkey has no password or one-time-code alternative, the browser requires device approval, or a CAPTCHA
blocks progress, stop on that screen. Give its exact title or visible prompt and use the harness's ask tool to
request the specific action. Keep all secret values out of the request. Resume in the same profile after the
user returns control. Give Benjamin the browser action in the ask tool, never a script to run.

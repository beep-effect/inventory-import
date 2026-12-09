---
type: History
title: Step 4, a Chrome virtual authenticator passkey with its key in 1Password
description: On December 5 a hidden throwaway Chrome registered a passkey on the webauthn.io demo with a DevTools virtual authenticator, its private key went straight into 1Password, and a second fresh profile signed in with only that key.
---

# Step 4: a virtual authenticator passkey with its key in 1Password

## Result

It worked, end to end, with nothing on Benjamin's screen. A passkey made by Chrome's DevTools virtual authenticator
was registered on the webauthn.io demo, its private key went from Chrome into 1Password over a pipe without being
printed, the profile was deleted, and a second, fresh profile signed in with a new virtual authenticator that held
nothing but the key read back from 1Password. A third fresh profile without the key failed the same sign-in. The
skill gains this as a route for agent-owned passkeys.

## How it was run

The decisions for this step: the [webauthn.io demo](../../../explorations/agent-autonomy/decisions/2026-12-05-the-passkey-spikes-use-the-webauthn-io-demo.md)
and the [beep-dev-secrets vault](../../../explorations/agent-autonomy/decisions/2026-12-05-the-virtual-passkey-key-goes-in-beep-dev-secrets.md).

- Display: Xvfb on `:98`. Chrome 158 with a new, empty profile per run, started with `env -u WAYLAND_DISPLAY
  DISPLAY=:98 google-chrome-stable --ozone-platform=x11 --no-first-run` and a DevTools port on `127.0.0.1`.
- A throwaway DevTools client in the session's scratchpad (never committed) sent, on the page's session:
  `WebAuthn.enable`, then `WebAuthn.addVirtualAuthenticator` with `protocol: "ctap2"`, `transport: "internal"`,
  `hasResidentKey`, `hasUserVerification`, `isUserVerified` and `automaticPresenceSimulation` all true.
- The username went into `#input-email` and the page's own Register or Authenticate button was clicked. No
  username or key was typed by a desktop route.

## What happened

1. **Register, profile A.** The fresh authenticator held 0 credentials. After "Register" for `agentvauth12051500`,
   the page read "Success! Now try to authenticate..." and `WebAuthn.getCredentials` returned one resident
   credential for `rpId` `webauthn.io` with `signCount` 1 and a 64-character private key (PKCS#8, base64), whose
   value was never printed.
2. **Store.** The credential went into `op://beep-dev-secrets/spike-webauthn-io-passkey` as `username`,
   `credentialId`, `rpId`, `userHandle`, `signCount` (text) and `privateKey` (concealed), sent as an item JSON
   template on stdin. `op item get` then listed `privateKey` as `CONCEALED`.
3. **Profile A deleted.** Chrome was stopped and the profile folder removed.
4. **Sign in, profile B.** A new profile and a new virtual authenticator. Each field was read with `op read` into
   the client's memory and loaded with `WebAuthn.addCredential`. The authenticator then held 1 credential. After
   "Authenticate" for the same username, the page read "You're logged in!".
5. **Control, profile C.** A new profile and a new, empty authenticator. "Authenticate" for the same username
   ended on "The operation either timed out or was not allowed." So the sign-in in step 4 came from the key in
   1Password and nothing else.

## Two things that went wrong on the way

- **`op` takes a template from stdin only when stdin is a real pipe.** The client's first two writes spawned `op`
  with a Bun "pipe", which is a socket: `op item create` without the trailing `-` refused for want of
  `--category`, then made an empty item titled "Untitled Login" when given the flag, and `op item edit` ignored the
  template. `--template /dev/stdin` failed with "no such device or address". Spawning `bash -c 'cat | op item edit
  <id> ...'` gave `op` a real pipe and the template applied. The empty item was renamed into the spike item rather
  than left behind, since deleting an item is Benjamin's.
- **Each failed store lost a registration.** The virtual authenticator lives only as long as the DevTools session
  that made it. Three throwaway demo accounts (`agentvauth12051400`, `agentvauth12051430`, `agentvauth12051445`)
  were registered on webauthn.io and their keys discarded with the session. They hold nothing.

## Cleanup

All three Chrome profiles were deleted and Xvfb `:98` was stopped. The item `spike-webauthn-io-passkey` stays in
`beep-dev-secrets`; deleting it is Benjamin's.

## Not verified

- **A second sign-in with the same stored key.** The stored `signCount` is 1 and the sign-in raised the
  authenticator's count to 2, which was not written back. A site that rejects a counter that does not grow would
  refuse the next sign-in from the same stored value. The skill's route writes the count back after each use; that
  write-back was not run.
- **A real site.** It ran on the webauthn.io demo only. Registering a passkey on a real account adds a credential to
  that account, which is a separate decision.
- **The agent profile service.** The spike used throwaway profiles on `:98`, not `inventory-import-agent-chrome`.

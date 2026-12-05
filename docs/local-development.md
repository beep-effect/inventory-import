---
type: Guide
title: Local development in a worktree
description: Start Inventory or Taxonomy on the checkout’s named HTTPS origin and configure workstation trust.
---

# Local development in a worktree

Run `bun run dev` at the repository root for Inventory’s Alchemy site and model Workers. Run `bun run --cwd apps/taxonomy dev` for Taxonomy. Open the HTTPS URL Portless prints. The app name, checkout folder and its path fingerprint identify the route, including at a detached HEAD. Root `bun run start` serves the Inventory build. Taxonomy’s `preview` serves its build. Inventory’s package-local `dev` serves the lighter Vite version.

Install Portless 0.15.8 on PATH with its supported Node runtime, plus curl and flock. The first launch starts a loopback HTTPS proxy on unprivileged port 2443 in `~/.local/state/inventory-portless`. It generates its own CA and checks the connection using curl’s normal trust settings. On CachyOS install that **public** certificate as a distinct anchor from an interactive terminal:

```sh
~/.local/bin/yubi-sudo -- install -m 0644 ~/.local/state/inventory-portless/ca.pem /etc/ca-certificates/trust-source/anchors/inventory-local-portless.crt
~/.local/bin/yubi-sudo -- update-ca-trust
```

Restart the dev command after trust is ready. Use `PORTLESS_STATE_DIR="$HOME/.local/state/inventory-portless" portless list` to find routes. Ctrl-C releases the foreground app and its route. Leave the shared listener running for other checkouts. The default Portless state directory and routes for other projects are separate. To select another unprivileged listener port on a new installation, set `INVENTORY_PROXY_PORT` consistently across checkouts.

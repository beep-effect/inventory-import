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

## Private telemetry

Run `bun run beep app telemetry up` in the checkout. It starts the LGTM container, waits for both Grafana and OTLP/HTTP, then prints Grafana's HTTPS origin and the Docker-assigned native loopback endpoints. An active Inventory dev stack restarts its two Workers with that collector. Starting Inventory later reads the same binding. Open the printed Grafana address to [follow an import](observability-queries.md). The command prints the checkout-specific command for reading container logs.

Run `bun run beep app telemetry down` to release the route, remove the collector binding and discard that checkout's telemetry data. Inventory keeps its own database. Rerun `up` to finish an interrupted start or `down` to clean up. A lock serializes these operations within the checkout. Existing standalone development stacks have their own lifecycle.

When adding a Docker service, put its containers, network and any named volumes under the checkout's Compose project. Let Compose name the resources and Docker choose published loopback ports. Read native endpoints with `docker compose -p <project> -f <file> port <service> <container-port>`. Reserve a checkout-specific Portless alias for HTTP services that people open. Define the service's data lifetime and remove only resources the checkout owns.

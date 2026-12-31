---
type: Guide
title: Local development in a worktree
description: Start Inventory or Taxonomy on the checkout's HTTPS origin and configure workstation trust.
---

# Local development in a worktree

## One-time workstation setup

Run `bun install --frozen-lockfile` at the repository root to get the workspace's pinned Portless binary. Put curl,
flock, and Node.js v24 or later on `PATH` for the dev commands. The repository's Node 22 pin covers the rest of the
toolchain. If mise selects Node 22 in the checkout, use `mise exec node@24 -- bun run dev` for that invocation.

Run `bun run dev` to create the repository's proxy and public CA. The proxy listens on loopback port `2443` and
stores its state in `~/.local/state/inventory-portless`. The first launch stops at certificate verification until
curl trusts the new CA. On CachyOS, install the public certificate from an interactive terminal.

```sh
~/.local/bin/yubi-sudo -- install -m 0644 ~/.local/state/inventory-portless/ca.pem /etc/ca-certificates/trust-source/anchors/inventory-local-portless.crt
~/.local/bin/yubi-sudo -- update-ca-trust
```

Restart the dev command and check that the browser opens the printed URL without a certificate warning. If the
browser uses its own trust store, import the same public CA there.

## Find and open an app

Run these commands from the checkout root and open the HTTPS URL Portless prints once the app is ready.

| Command | App |
| --- | --- |
| `bun run dev` | Inventory's Alchemy site and model Workers |
| `bun run --cwd apps/inventory dev` | Lightweight Inventory with the Vite site Worker |
| `bun run start` | Build and serve the Inventory preview |
| `bun run --cwd apps/taxonomy dev` | Generate the Taxonomy index and run the browser with live updates |
| `bun run --cwd apps/taxonomy build` then `bun run --cwd apps/taxonomy preview` | Build and serve the Taxonomy preview |

The service name, checkout folder and a fingerprint of its path identify the host. Switching branches or detaching
HEAD keeps that URL. Two checkouts share the browser-facing proxy port and have distinct hosts and upstream ports.
List the current routes with the workspace Portless binary.

```sh
PORTLESS_STATE_DIR="$HOME/.local/state/inventory-portless" ./node_modules/.bin/portless list
```

A response from `/api/v1/system/status` on the Inventory URL, including a 401 before sign-in, confirms the site is listening.
Ctrl-C stops the foreground app and releases its route. Leave the proxy running for the other checkouts.

`INVENTORY_PROXY_PORT` picks the shared HTTPS listener port. Set it consistently before first starting the proxy
if the default port is in use. The proxy reports a listener conflict so the existing service can stay up.
Use `PORTLESS_APP_PORT` only to pin the app's upstream loopback port. The HTTPS URL keeps the shared proxy port.
Inventory's lightweight dev command and Taxonomy's dev and preview commands also accept Vite arguments. For
example, `bun run --cwd apps/inventory dev --port 5174 --strictPort` pins the upstream port. Use either `--port`
or `PORTLESS_APP_PORT` for that invocation. Vite binds to `127.0.0.1` and reports a conflict if the app port is in use.

For a direct local Inventory preview after building, run `bun run beep app build preview`. It serves the build on
the port in `PORT`, which defaults to `4173`. For a lightweight Inventory server using a localhost certificate,
run `bun run --cwd apps/inventory dev:https -- --port 5174`. It uses mkcert or the PEM file paths in
`DEV_HTTPS_CERT` and `DEV_HTTPS_KEY`.

## People and organizations

A change on People is recorded in the model, and the model takes one only for an organization an operator has founded.
The lightweight app founds nothing, so its People list can only be read. Teams and Roles still change there.
`bun run dev` and `bun run start` found what their database stores each time they start, with the seeded account
`priya@example-works.test` as the operator. The two seeded organizations keep all their people. An organization a
person opened before this founding existed starts with its longest-standing admin, and the console names everyone who
has to be added again. It also names each organization it leaves as it is, with the reason. A later start founds only
what is new.

A new account belongs to no organization until an admin adds the person on People or an organization is founded for
them. Found one from `apps/inventory` while the app runs, with the address the person signs in with.

```sh
bun cli/src/bin.main.ts admin found-organization --url <the printed HTTPS URL> --name Harbor --founder hal@example.test
```

On this machine the command signs in as the local operator and needs no token. If `apps/inventory/.dev.vars` sets
`AUTH_OPERATOR_EMAILS`, keep `priya@example-works.test` in the list or neither the start nor this command can found.

The lightweight app has no operator, so nobody can be added there and a new account keeps waiting. To add a person or
found an organization, use `bun run dev`.

## Private telemetry

Run `bun run beep app telemetry up` in the checkout. It starts the LGTM container and waits for Grafana and
OTLP/HTTP to answer. It prints the Grafana HTTPS URL, the Docker-assigned loopback endpoints for OTLP/HTTP and
OTLP/gRPC, and the Compose log command. The root Inventory dev stack restarts its two Workers with that collector
if they are running. The next `bun run dev` also reads the binding. [Follow an import in Grafana](observability-queries.md)

Run `bun run beep app telemetry status` to check this checkout without changing the stack. It asks Docker
whether the container is running, then checks Grafana and the collector on their published loopback ports.
Each service has five seconds to answer. The command reports the first failed check.

Run `bun run beep app telemetry down` to release the route, remove the binding and discard the checkout's telemetry
data. Inventory keeps its database. Rerun `up` to finish an interrupted start or `down` to clean up. A lock
serializes these operations within the checkout. Use these commands when a running Inventory stack exports to the
collector. They let the Workers release the old endpoint before Docker can reassign its port. If the container was
removed directly through Docker, rerun `up` to rediscover its ports.

## Inventory feed for the offline rehearsal

The offline rehearsal can keep a copy of the organization's stored items in the browser. The copy reaches it through
PostgreSQL and Electric, which run in Docker on loopback ports under this checkout's own Compose project. Any
production build serves it where the server's setting `INVENTORY_FEED` is set, and none of it where it is not.

1. Run `bun run beep app feed up`. It makes the passwords on the first start, waits until both services answer and
   writes the site's settings to `apps/inventory/.wrangler/private-feed/worker.json`. It prints no secret.
2. Run `bun run beep app feed site` in a second terminal. It builds the rehearsal, serves it with those settings on a
   free `http://127.0.0.1` port and prints the address. The site has the two seeded organizations and no items. Ctrl-C
   stops it and discards its database.
3. Run `bun run beep app feed relay --origin <the printed address>` after each change that should reach the browser.
   One run copies every organization's changes once. Until you run it, the change stays in D1.
4. Run `bun run beep app feed down` to stop both services and delete the copy and its secrets. D1 keeps the inventory.

After `feed down` and `feed up` the secrets and ports are new. Restart a rehearsal that is still running. It keeps the
old settings, so it goes on offering the feed on its Prepare screen, and it refuses the relay. If `feed up` cannot
bring the copy's tables up to date, run `feed down`, then `feed up`.

`bun run beep app feed status` says whether the feed answers. Electric's place in PostgreSQL's log is limited to
256 MB. If Electric stays stopped for longer than that allows, readers fetch their copy again.

## Add another Docker service

Put the service's containers, network and any named volumes under the checkout's Compose project. Let Compose name
the resources and Docker choose published loopback ports. Read native endpoints with
`docker compose -p <project> -f <file> port <service> <container-port>`. Reserve a checkout-specific Portless alias
for HTTP services people open. Record when the service discards its data and remove only resources the checkout
owns.

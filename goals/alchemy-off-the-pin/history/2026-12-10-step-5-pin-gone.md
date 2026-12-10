---
type: History
title: Step 5 drops the Alchemy pin
description: vendor/alchemy, sources.json and the pin commands are gone. The ceiling command reads the installed npm release.
---

# Step 5 drops the Alchemy pin

`vendor/alchemy` and `sources.json` are gone. `alchemy:check`, `alchemy:repin`, `beep vendor alchemy check` and `beep vendor alchemy repin` are gone with the modules that ran them. `beep vendor alchemy ceiling` reads the release installed in the root's `node_modules` and takes no `--installed` flag.

`version-sync` no longer reads a pin file. Every `@alchemy.run/*` dependency follows the `alchemy` version the package.json files state. A leftover `sources.json` is ignored. `pako` left with the deflate the re-pin used.

Turbo inputs that named `vendor/alchemy/*.tgz` or `sources.json` are gone. A proof's hash takes the Alchemy release from the lockfile, which already records the versions it resolves. The patches' tests take `bun.lock` for that same release.

`docs/patches.md` says the Alchemy patches apply to the npm release, registered as `<name>@<version>`. The commands page is regenerated from the commands.

The ceiling was not run here, and neither was `bun run check:full`. Hosted CI is that check.

# Distilled Resend for the authentication trial

Inventory's Alchemy commit `480c28e` points to Distilled commit `70dd6f7cbbe3a529e3029da1e5160b2e74e41c82` in `submodules/distilled`. The Alchemy registry serves Resend 1.0.0-rc.23 under that Distilled revision. The trial Website Worker uses its generated `createEmail` operation. [Alchemy's pinned submodules](https://github.com/alchemy-run/alchemy/tree/480c28e/submodules) · [Resend source at that revision](https://github.com/alchemy-run/distilled/tree/70dd6f7cbbe3a529e3029da1e5160b2e74e41c82/packages/resend)

| Archive | SHA-256 |
| --- | --- |
| [Registry build](https://pkg.alchemy.run/@distilled.cloud/resend/-/67e36fac3a911106adc7e0d9a1e55ae7986eeabbf8c8cf54d46d739b0511f90f.tgz) | `67e36fac3a911106adc7e0d9a1e55ae7986eeabbf8c8cf54d46d739b0511f90f` |
| [File used by Bun](resend-70dd6f7.tgz) | `ac3dd25f19e079d18f24844f01cc3258756305bcb66acdc1b1bb78657f41dee5` |

The single changed archive member is `package/package.json`. Its `@distilled.cloud/core` dependency points to the repository's `1.0.0-rc.23-480c28e` pin. The original core build and the committed Alchemy core build have identical TypeScript source and declarations. The override in the root package manifest and the integrity entry in `bun.lock` resolve the Worker dependency from the checked-in archive.

When moving the Alchemy pin, read its new `submodules/distilled` commit, fetch the Resend build for that commit, verify the registry digest and compare its core sources and declarations with the new Alchemy core. Update the archive, its core dependency, the manifests, the lock and the digests above together.

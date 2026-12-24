# The scratchpad

A place to try an idea against the repository's own packages. Every package is importable by its name; an idea gets
a folder of its own under `experiments/`, from a template whose test already passes, with a `test/` folder for its
tests. `bun run check` and CI cover formatting, TypeScript with the shared Effect profile, lint, and the applicable
repository laws. To run the compiler and Effect checks on their own, use `bun run beep scratch check`.

```sh
bun run beep scratch new my-idea --template probe
bun run beep scratch test my-idea
```

How to use it, what is enforced inside it and how an experiment ends: [docs/scratchpad.md](../docs/scratchpad.md).
What the ended ones taught: [LOG.md](LOG.md).

## Ontology provider builds

The ontology experiment imports DataZone glossary resources and Spanner DDL and DML operations
absent from the npm release of the providers at 2.0.0-beta.88. The original pull request downloads
expired. AWS now resolves from the root [Alchemy pin](../vendor/alchemy/README.md). The scratchpad
installs only the GCP archive from its own `vendor/` directory. GCP still depends on the Distilled
AWS client and signer. The AWS client also uses the Distilled S3 client.

The GCP archive retains the installed Apache-2.0 license, README, source and compiled library from
[Alchemy commit f57a919](https://github.com/alchemy-run/alchemy/tree/f57a9198a1821fbcd70e72e7d57cd55e1f58e253/packages).
The recovered source directory matched that commit byte for byte. In the package manifest,
temporary sibling URLs became npm versions 2.0.0-beta.88 for Alchemy and 1.0.0-rc.23 for Distilled.
The `overrides` in `package.json` then move Distilled to the version the application's Alchemy pin
carries, because the type check refuses two versions of one package. When a repin moves Distilled, set
the same version there and run `bun install` in this directory.
The lockfile records the resolved packages. The archive uses sorted paths, numeric owner and group
zero, the Unix epoch for modification times and gzip without a timestamp.

When the published GCP provider supports the imports, replace its file dependency with an exact npm
version and refresh the scratchpad lockfile. Run `bun run beep scratch check` and
`bun run beep scratch test` from the repository root before removing the superseded GCP archive.

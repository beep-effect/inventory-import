# The Alchemy packages, pinned to one commit and kept as files

`@alchemy.run/domain`'s `Decision`, `Relation`, invariants, transitions and `Verify` exist only on the library's
`main`. Its registry, `https://pkg.alchemy.run`, serves a build of every commit of `main` and deletes it a week after
`main` has moved on. So the build this repository uses is kept here, and an install needs that registry for nothing.

`packages/infra` uses `alchemy`, `@alchemy.run/cloudflare`, `@alchemy.run/github` and `@alchemy.run/1password`. The model of the review in
`packages/catalog/domain`, and the test in `packages/catalog/web` that holds it against the review region, use
`@alchemy.run/domain`, which is the reason for the pin. `@alchemy.run/ontology` (classes and properties over a Domain
model) came from the library's pull request #3873, whose head was the pin until it merged into `main` on 2026-12-13
([the decision](../../explorations/ideal-architecture/decisions/2026-12-09-the-alchemy-pin-moves-to-pull-request-3873.md));
the pin is back on `main` since.
All of them come from the same commit because one `node_modules` holds one `alchemy`.

The history mirror needs `@alchemy.run/git`. Its public exports include the S3 store, so TypeScript needs the AWS
peer even for local storage. AWS in turn requires Kubernetes, the Anthropic client and the Lambda declarations
(`@types/aws-lambda` from npm). The Worker build rejects the three provider runtimes in any emitted chunk.
The [scratchpad](../../scratchpad/README.md) keeps its own install outside the root workspaces.

## What is here

<!-- pin:start (written by `beep vendor alchemy repin` from sources.json; do not edit by hand) -->
The commit is `9e728c6` of the library's `main`, pinned on 2026-12-28: 30 packages, 76.4 MB as files.

| Package | Version | Licence | Size | Sibling addresses replaced |
| --- | --- | --- | ---: | ---: |
| `@alchemy.run/1password` | 2.0.0-beta.88 | Apache-2.0 | 22.9 kB | 1 |
| `@alchemy.run/acme` | 2.0.0-beta.88 | Apache-2.0 | 61.2 kB | 2 |
| `@alchemy.run/aws` | 2.0.0-beta.88 | Apache-2.0 | 13.0 MB | 9 |
| `@alchemy.run/better-auth` | 2.0.0-beta.88 | Apache-2.0 | 67.7 kB | 8 |
| `@alchemy.run/cloudflare` | 2.0.0-beta.88 | Apache-2.0 | 4.0 MB | 11 |
| `@alchemy.run/cloudflare-runtime` | 2.0.0-beta.88 | Apache-2.0 | 1.8 MB | 2 |
| `@alchemy.run/docker` | 2.0.0-beta.88 | Apache-2.0 | 341.5 kB | 1 |
| `@alchemy.run/domain` | 2.0.0-beta.88 | Apache-2.0 | 1.8 MB | 9 |
| `@alchemy.run/git` | 2.0.0-beta.88 | Apache-2.0 | 777.7 kB | 3 |
| `@alchemy.run/github` | 2.0.0-beta.88 | Apache-2.0 | 285.1 kB | 3 |
| `@alchemy.run/kubernetes` | 2.0.0-beta.88 | Apache-2.0 | 185.9 kB | 2 |
| `@alchemy.run/neon` | 2.0.0-beta.88 | Apache-2.0 | 345.9 kB | 6 |
| `@alchemy.run/node-utils` | 2.0.0-beta.88 | Apache-2.0 | 86.7 kB | 0 |
| `@alchemy.run/ontology` | 2.0.0-beta.88 | Apache-2.0 | 242.5 kB | 5 |
| `@alchemy.run/sql` | 2.0.0-beta.88 | Apache-2.0 | 136.6 kB | 1 |
| `@alchemy.run/stripe` | 2.0.0-beta.88 | Apache-2.0 | 524.9 kB | 4 |
| `@alchemy.run/symbolic` | 2.0.0-beta.88 | Apache-2.0 | 16.1 MB | 5 |
| `@distilled.cloud/acme` | 1.0.0-rc.24 | Apache-2.0 | 56.5 kB | 1 |
| `@distilled.cloud/anthropic` | 1.0.0-rc.24 | Apache-2.0 | 1.1 MB | 1 |
| `@distilled.cloud/aws` | 1.0.0-rc.24 | Apache-2.0 | 21.0 MB | 2 |
| `@distilled.cloud/aws4signer` | 1.0.0-rc.24 | Apache-2.0 | 49.2 kB | 1 |
| `@distilled.cloud/cloudflare` | 1.0.0-rc.24 | Apache-2.0 | 6.0 MB | 2 |
| `@distilled.cloud/core` | 1.0.0-rc.24 | Apache-2.0 | 465.7 kB | 0 |
| `@distilled.cloud/github` | 1.0.0-rc.24 | Apache-2.0 | 2.5 MB | 1 |
| `@distilled.cloud/iceberg` | 1.0.0-rc.24 | Apache-2.0 | 101.6 kB | 1 |
| `@distilled.cloud/neon` | 1.0.0-rc.24 | Apache-2.0 | 281.4 kB | 1 |
| `@distilled.cloud/s3` | 1.0.0-rc.24 | Apache-2.0 | 491.6 kB | 3 |
| `@distilled.cloud/stripe` | 1.0.0-rc.24 | Apache-2.0 | 2.5 MB | 1 |
| `@distilled.cloud/upload` | 1.0.0-rc.24 | Apache-2.0 | 8.1 kB | 0 |
| `alchemy` | 2.0.0-beta.88 | Apache-2.0 | 2.1 MB | 2 |
<!-- pin:end -->

`sources.json` lists every file: its package, its licence, the address the registry served it from (the address
names the SHA-256 of those bytes) and the SHA-256 of the file kept here. The packages of `@distilled.cloud/*` are
there because the others name them by that registry's addresses. Every other dependency of theirs comes from npm as
usual. Each file carries its own `LICENSE`, and `NOTICE` and `THIRD_PARTY_LICENSES.md` where its package has them.

## The one change made to a package that names a sibling

A preview build names its sibling packages by address:

```json
"alchemy": "https://pkg.alchemy.run/alchemy/-/37771eb2…9c45.tgz"
```

bun fetches such an address before it applies an override, so with those addresses left in, an install reaches the
registry whatever the root `package.json` says. In each file's `package.json`, and nowhere else, every such address is
replaced by `<that package's version>-<commit>` (`2.0.0-beta.87-734c27a` on the day this was written), and one key,
`"//"`, says that this was done. Those are versions no registry has. The root `package.json` redirects each name to
its file here (`overrides`), so a dependency that is not redirected fails the install instead of fetching another
build. Every other byte of every package is the registry's. A package that names no sibling is the registry's own
file, byte for byte: the table shows 0 for it, and in `sources.json` its SHA-256 equals the one in its address.

## How it is wired

- The root `package.json` has one `overrides` line per package, `file:vendor/alchemy/<file>`.
- One line under `overrides` is not a package kept here: `@distilled.cloud/gcp>@distilled.cloud/core`. `@distilled.cloud/gcp`
  comes from npm (`packages/drivers/google-workspace` uses it) and was built against npm's `@distilled.cloud/core` 1.0.0-rc.24.
  The core kept here has the same version but later code, whose `encodeLabel` answers an Effect, so the two do not work
  together. The line gives gcp the core it was built with. It goes when npm has a gcp built against the core of the pin.
- A workspace that uses one asks for `<version>-<commit>` (`packages/infra`), and so does the root for one it uses itself.
- `bun.lock` names each one that is installed by its file here, with the hash of its bytes.

## Moving the pin

```bash
bun run alchemy:repin -- <commit>
```

`<commit>` is a commit of the library, at least its first seven characters, or the word `main` for the head of its
`main`. A pull request is named as the registry names it: `pr:3873` for its head, `pr:3873:62821d8` for one of its
commits; `sources.json` then records the pull request, and the part of this page the command writes names it. The
registry builds commits of `main` and of pull requests. The command (`beep vendor alchemy repin`) needs git, bun and
the network.
It first prints the address that compares the pinned commit with the new one, then does all of this, stopping at the
first step that fails:

1. Downloads that commit's builds, checks each against the hash in its address, rewrites the addresses, replaces the
   files and `sources.json`, and says which packages are new or gone since the last pin. A registry answer of 500,
   502, 503 or 504, or none at all, is asked again, three tries in all; one that stays, or any other refusal, stops
   the move with the package, the address and the answer.
2. Rewrites the `overrides` in the root `package.json` and the version the root and each workspace ask for.
3. Carries the repository's patches to these packages to the new files (below), or stops on the first that does not
   apply and names it.
4. Runs `bun install`.
5. Writes each file's hash into `bun.lock`. bun does not do this by itself for a local file whose bytes changed, and
   an install with `--frozen-lockfile` (CI, a deploy) then refuses the lockfile.
6. Rewrites the table above.
7. Checks that the files, `sources.json`, the overrides, the workspaces, `bun.lock` and this page agree, that
   `bun.lock` names nothing by `pkg.alchemy.run`, and that no patch is registered for a file that is not pinned.
8. Installs a copy of the working tree with an empty cache through a proxy that refuses `pkg.alchemy.run`, and fails
   if the install asked for it, changed `bun.lock`, left a pinned package out, installed another version of one, or
   installed a rewritten package without this commit's notice. It reads each package where it sits at the top of
   `node_modules`; that each comes from its file here is the lockfile's, which names each by its file and hash, is
   installed frozen and must come out unchanged.
9. Checks that every patch is installed (`bun run beep patches check`) and that each one's test still fails with
   that patch alone left out (`bun run beep patches prove`).
10. Runs `bun run check:full -- --force`: every type-check, test and proof again, nothing replayed from the cache.
    The library's `main` breaks code between releases, so a failure here is the library's change to read and answer
    in the code, never a reason to keep the old result.

The move starts only when the files it rewrites (the root `package.json`, `bun.lock`, the workspaces' manifests, the
patches, this folder) are as committed, and names the ones that are not: the way back after step 10 is `git
checkout`, which would take an uncommitted change to one of them with the pin.

A step from 1 to 9 that fails puts every file it changed back as it was and runs `bun install` again, so the old pin
stands. Step 10 failing leaves the pin moved, and prints the one line that goes back instead. Adding
`--no-full-check` to the command leaves step 10 out. Adding `--no-local-proof` leaves steps 9 and 10 out, for CI to
run them on the pull request while local checks are off: `patches:prove` and the full check are its laws
([the decision](../../explorations/ideal-architecture/decisions/2026-12-09-a-repin-proves-on-ci-while-local-checks-are-off.md)).

It commits nothing. What is left by hand: read the difference and what the library changed, fix what step 10 found,
and commit. A move that passed ends with the same line that goes back after step 10 fails, for a move you leave
instead (a rehearsal, or a build you do not want yet): it puts the files back as committed, removes the new files from
this folder and runs `bun install`.

## Patches to these packages

A defect of the library that the repository meets is fixed by a patch, not by a change to a file here: the files stay
the registry's bytes, and the patch is text that bun applies at every install (`packages/patches`,
[docs/patches.md](../../docs/patches.md)). A patch names the file it was made for, and a file's name carries its
commit, so a move of the pin would leave every patch behind: bun warns once about a patch whose package has another
file, and installs the package unpatched. Step 3 is what prevents that. A patch that applies to the new file is
carried to it. One that does not, or one whose test passes on the new build without it (step 9: the library fixed the
defect), stops the move by name. Then, on the old pin, re-make the patch for the new code or drop it, and move the pin
again.

Steps 7 and 8 alone, on what is here now (`beep vendor alchemy check [--install]`):

```bash
bun run alchemy:check
```

```bash
bun run alchemy:check -- --install
```

### A counterexample lost at `06c177d`

The [last passing run at `6f7c0aa`](https://github.com/beep-effect/inventory-import/actions/runs/51513985500)
found both violations for `row-same`. At `06c177d` the [same trial on main](https://github.com/beep-effect/inventory-import/actions/runs/51536573192/job/159275181723)
left both rules undecided. Both pins used Z3 5.3.3, 40 million work units per question and, with patch 12,
a 15 minute timeout. The newer solver splits a question into independent parts and renames inputs. That can
change which values Z3 tries for the decimal text of the matching number in `RowState.onItsMatching`.

Offer [patch 15](../../packages/patches/alchemy-symbolic/15-retry-the-whole-question.patch) upstream.
If a search that checks a function against its implementation stays undecided, ask the original question
once with all its inputs together. Keep the same limits, checks against the real function and replay of
the command. On a repin, check that `row-same` still violates both `AnActThatChangesNothingLeavesTheImport`
and `AnActThatChangesNothingLeavesTheRow` before retiring the patch.

## The way out

The pin is here because the blocks the code imports from `@alchemy.run/domain` were on the library's `main` and in no
release. The day npm's newest release of each package holds every block the code imports, the pin can give way to
npm's releases. One command says whether that day has come (`beep vendor alchemy ceiling`):

```bash
bun run beep vendor alchemy ceiling
```

It reads every block of Alchemy the code imports: each name imported from a module of `alchemy` or `@alchemy.run/*`,
each name read off a namespace import (`Domain.Decision`, and `Domain.Decision.make` where `Decision` is a module),
and each module imported for nothing more. It reads them from every TypeScript file git lists but `vendor/`,
`scratchpad/` and the patches' tests, which read what their patch adds (whether a patch still applies to a release is
step 2 below). It then reads the release npm tags `latest` of each package, checks its tarball against the hash npm
states, and reads its declarations with TypeScript's checker. Each block the release does not hold is printed as
`  not held: …` with the first file that imports it, and the command fails; otherwise one sentence says every block is
held and the way out is open. `--installed` reads the packages installed in `node_modules` instead, with no network:
the code type-checks against them, so they hold every block, and a gap there is the command's own mistake.

A name held is not a behaviour kept: the command opens the way, and the work below walks it. No goal here does that
work: Benjamin removed the one that would have
([decision](../../explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed.md)), and the pin
stays. The steps are kept as the recipe for whoever moves the code off the pin, in order:

1. Each workspace asks for the release by its npm version, and the root's `overrides` lines for the packages kept here
   go. A package of `@distilled.cloud/*` goes with them: the releases name their siblings by version, not by address.
2. Each patch in `packages/patches` is registered for the release (`<name>@<version>` in the root's
   `patchedDependencies`), re-made where it no longer applies, or dropped where its test passes without it on the
   release (`bun run beep patches check`, `bun run beep patches prove`).
3. `bun install` writes `bun.lock` from npm, and nothing in it names `vendor/alchemy`.
4. `bun run check:full -- --force`: every type-check, test and proof again, nothing replayed. A failure is the
   library's change between `main` and the release, read and answered in the code.
5. This folder, `sources.json`, `alchemy:check`, `alchemy:repin` and their commands (`beep vendor alchemy`) go, and
   [docs/patches.md](../../docs/patches.md) says the patches apply to npm's releases.

From then on a new release is taken as any dependency is, and `alchemy:repin` has nothing left to move.

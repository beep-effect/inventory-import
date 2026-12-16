import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"

import type { GitInvocation } from "@beep/git/GitCommand"
import { GitCommand, GitConfigScope, LogOptions } from "@beep/git/GitCommand"

interface ExpectedInvocation {
  readonly invocation: GitInvocation
  readonly args: ReadonlyArray<string>
  readonly redacted: ReadonlyArray<string>
  readonly message?: string | undefined
}

const assertGitInvocation = (expected: ExpectedInvocation): void => {
  const command = expected.invocation.command
  assertTrue(ChildProcess.isStandardCommand(command))
  assert.strictEqual(command.command, "git")
  assert.deepStrictEqual(command.args, expected.args, expected.message)
  assert.deepStrictEqual(expected.invocation.redactedArgs, expected.redacted, expected.message)
  assert.isUndefined(
    command.options.env,
    "a pure constructor carries no env: the Git service applies it at its single spawn choke point"
  )
  assert.strictEqual(command.options.extendEnv, true)
  assert.isUndefined(
    command.options.cwd,
    "a pure constructor carries no cwd: the Git service applies it at its single spawn choke point"
  )
}

const assertGitCommand = (expected: Omit<ExpectedInvocation, "redacted">): void =>
  assertGitInvocation({ ...expected, redacted: expected.args })

type StdinOption = ChildProcess.StandardCommand["options"]["stdin"]

const isStdinStream = (stdin: StdinOption): stdin is Stream.Stream<Uint8Array, PlatformError.PlatformError> =>
  Stream.isStream(stdin)

describe("GitCommand", () => {
  it("show builds `git show <ref>:<path>`", () => {
    assertGitCommand({ invocation: GitCommand.show("HEAD", "package.json"), args: ["show", "HEAD:package.json"] })
  })

  it("lsTree builds `git ls-tree -r -z <ref>`", () => {
    assertGitCommand({ invocation: GitCommand.lsTree("HEAD"), args: ["ls-tree", "-r", "-z", "HEAD"] })
  })

  it("refExists builds `git cat-file -e <ref>`", () => {
    assertGitCommand({ invocation: GitCommand.refExists("HEAD"), args: ["cat-file", "-e", "HEAD"] })
  })

  it("mergeBase builds `git merge-base <a> <b>`", () => {
    assertGitCommand({ invocation: GitCommand.mergeBase("main", "feat/git"), args: ["merge-base", "main", "feat/git"] })
  })

  it("isAncestor builds `git merge-base --is-ancestor <ancestor> <descendant>`", () => {
    assertGitCommand({
      invocation: GitCommand.isAncestor("main", "feat/git"),
      args: ["merge-base", "--is-ancestor", "main", "feat/git"]
    })
    assert.deepStrictEqual(pipe("main", GitCommand.isAncestor("feat/git")).command.args, [
      "merge-base",
      "--is-ancestor",
      "main",
      "feat/git"
    ])
  })

  it("changedFiles builds `git diff --name-only -z --no-relative <base>...<head>`", () => {
    assertGitCommand({
      invocation: GitCommand.changedFiles("main", { head: "feat/git" }),
      args: ["diff", "--name-only", "-z", "--no-relative", "main...feat/git"],
      message: "--no-relative is explicit so an inherited diff.relative=true cannot make the output cwd-relative"
    })
  })

  it("changedFiles with relative passes --relative before the range", () => {
    assertGitCommand({
      invocation: GitCommand.changedFiles("main", { head: "feat/git", relative: true }),
      args: ["diff", "--name-only", "-z", "--relative", "main...feat/git"]
    })
  })

  it("unstagedChanges builds `git diff --name-only -z`, with an explicit --no-relative/--relative", () => {
    assertGitCommand({ invocation: GitCommand.unstagedChanges(), args: ["diff", "--name-only", "-z", "--no-relative"] })
    assertGitCommand({
      invocation: GitCommand.unstagedChanges({ relative: true }),
      args: ["diff", "--name-only", "-z", "--relative"]
    })
  })

  it("stagedChanges builds `git diff --name-only -z --cached`, with an explicit --no-relative/--relative", () => {
    assertGitCommand({
      invocation: GitCommand.stagedChanges(),
      args: ["diff", "--name-only", "-z", "--no-relative", "--cached"]
    })
    assertGitCommand({
      invocation: GitCommand.stagedChanges({ relative: true }),
      args: ["diff", "--name-only", "-z", "--relative", "--cached"]
    })
  })

  it("untrackedFiles builds `git ls-files --others --exclude-standard -z`, adding --full-name when NOT relative", () => {
    assertGitCommand({
      invocation: GitCommand.untrackedFiles(),
      args: ["ls-files", "--others", "--exclude-standard", "-z", "--full-name"],
      message: "the repo-root-relative default carries --full-name, matching the un-relative diffs"
    })
    assertGitCommand({
      invocation: GitCommand.untrackedFiles({ relative: true }),
      args: ["ls-files", "--others", "--exclude-standard", "-z"],
      message: "the cwd-relative form omits --full-name, matching the --relative diffs"
    })
  })

  it("revParse builds `git rev-parse --verify <ref>`", () => {
    assertGitCommand({ invocation: GitCommand.revParse("HEAD"), args: ["rev-parse", "--verify", "HEAD"] })
  })

  it("revParse with any option adds --end-of-options, and renders --quiet and the ^{commit} peel", () => {
    assertGitCommand({
      invocation: GitCommand.revParse("v1", { quiet: true }),
      args: ["rev-parse", "--verify", "--quiet", "--end-of-options", "v1"]
    })
    assertGitCommand({
      invocation: GitCommand.revParse("v1", { peel: "commit" }),
      args: ["rev-parse", "--verify", "--end-of-options", "v1^{commit}"]
    })
    assertGitCommand({
      invocation: GitCommand.revParse("v1", { peel: "commit", quiet: true }),
      args: ["rev-parse", "--verify", "--quiet", "--end-of-options", "v1^{commit}"]
    })
    assertGitCommand({
      invocation: pipe("v1", GitCommand.revParse({ quiet: true })),
      args: ["rev-parse", "--verify", "--quiet", "--end-of-options", "v1"]
    })
  })

  it("checkout without options is unchanged", () => {
    assertGitCommand({ invocation: GitCommand.checkout("main"), args: ["checkout", "main"] })
  })

  it("checkout --detach places the flag before the ref", () => {
    assertGitCommand({
      invocation: GitCommand.checkout("FETCH_HEAD", { detach: true }),
      args: ["checkout", "--detach", "FETCH_HEAD"]
    })
  })

  it("fetch builds remote-then-ref, with optional depth and tag keyword", () => {
    assertGitCommand({ invocation: GitCommand.fetch("origin", { ref: "main" }), args: ["fetch", "origin", "main"] })
    assertGitCommand({
      invocation: GitCommand.fetch("origin", { ref: "v1.0.0", depth: 1, tag: true }),
      args: ["fetch", "--depth", "1", "origin", "tag", "v1.0.0"]
    })
  })

  it("fetch places --prune after --depth/--unshallow and before the remote", () => {
    assertGitCommand({
      invocation: GitCommand.fetch("origin", { ref: "main", tag: false, unshallow: false, prune: true }),
      args: ["fetch", "--prune", "origin", "main"]
    })
    assertGitCommand({
      invocation: GitCommand.fetch("origin", { ref: "v1", depth: 1, tag: true, unshallow: false, prune: true }),
      args: ["fetch", "--depth", "1", "--prune", "origin", "tag", "v1"]
    })
  })

  it("fetch passes a full refspec through verbatim and places --unshallow before the remote", () => {
    assertGitCommand({
      invocation: GitCommand.fetch("origin", { ref: "+refs/heads/b:refs/remotes/origin/b" }),
      args: ["fetch", "origin", "+refs/heads/b:refs/remotes/origin/b"],
      message: "the refspec is never transformed: under a single-branch clone it alone creates the remote-tracking ref"
    })
    assertGitCommand({
      invocation: GitCommand.fetch("origin", { ref: "main", tag: false, unshallow: true }),
      args: ["fetch", "--unshallow", "origin", "main"]
    })
  })

  it("submoduleUpdate composes --init, --depth and a -- pathspec", () => {
    assertGitCommand({ invocation: GitCommand.submoduleUpdate(), args: ["submodule", "update"] })
    assertGitCommand({
      invocation: GitCommand.submoduleUpdate({ init: true, depth: 1, paths: [".repos/effect"] }),
      args: ["submodule", "update", "--init", "--depth", "1", "--", ".repos/effect"]
    })
  })

  it("submoduleUpdate emits the full flag family in a pinned order, --no-fetch only on fetch: false", () => {
    assertGitCommand({
      invocation: GitCommand.submoduleUpdate({ init: false, paths: [], checkout: true }),
      args: ["submodule", "update", "--checkout"],
      message: "--checkout is the documented override for submodule.<name>.update=none"
    })
    assertGitCommand({
      invocation: GitCommand.submoduleUpdate({ init: false, paths: [], fetch: false }),
      args: ["submodule", "update", "--no-fetch"]
    })
    assertGitCommand({
      invocation: GitCommand.submoduleUpdate({
        init: true,
        depth: 1,
        paths: [".repos/effect"],
        checkout: true,
        remote: true,
        fetch: false,
        recursive: true,
        force: true
      }),
      args: [
        "submodule",
        "update",
        "--init",
        "--checkout",
        "--remote",
        "--no-fetch",
        "--recursive",
        "--force",
        "--depth",
        "1",
        "--",
        ".repos/effect"
      ]
    })
  })

  it("submoduleAdd puts url and path behind a literal --", () => {
    assertGitCommand({
      invocation: GitCommand.submoduleAdd("https://example.com/r.git", { path: ".repos/r", depth: 1 }),
      args: ["submodule", "add", "--depth", "1", "--", "https://example.com/r.git", ".repos/r"]
    })
  })

  it("sparseCheckoutSet passes the cone flag explicitly in both branches", () => {
    assertGitCommand({
      invocation: GitCommand.sparseCheckoutSet(["src", "docs"], false),
      args: ["sparse-checkout", "set", "--no-cone", "src", "docs"]
    })
    assertGitCommand({
      invocation: GitCommand.sparseCheckoutSet(["src"], true),
      args: ["sparse-checkout", "set", "--cone", "src"]
    })
  })

  it("configSet writes a key, optionally into an explicit file — and masks the value in redactedArgs", () => {
    assertGitInvocation({
      invocation: GitCommand.configSet("user.name", { value: "Test" }),
      args: ["config", "user.name", "Test"],
      redacted: ["config", "user.name", "<redacted>"],
      message:
        "the raw argv carries the value git needs; the redacted argv masks it wholesale, as a config value can be a secret"
    })
    assertGitInvocation({
      invocation: GitCommand.configSet("submodule.a.shallow", { value: "true", file: ".gitmodules" }),
      args: ["config", "-f", ".gitmodules", "submodule.a.shallow", "true"],
      redacted: ["config", "-f", ".gitmodules", "submodule.a.shallow", "<redacted>"]
    })
  })

  it("add stages paths behind a literal --", () => {
    assertGitCommand({
      invocation: GitCommand.add([".gitmodules", ".repos/r"]),
      args: ["add", "--", ".gitmodules", ".repos/r"]
    })
  })

  it("setCwd returns a NEW command and leaves the original untouched", () => {
    const original = GitCommand.show("HEAD", "package.json").command
    const withCwd = ChildProcess.setCwd(original, "/repo")

    assert.notStrictEqual(withCwd, original)
    if (ChildProcess.isStandardCommand(original)) {
      assert.isUndefined(original.options.cwd)
    }
    if (ChildProcess.isStandardCommand(withCwd)) {
      assert.strictEqual(withCwd.options.cwd, "/repo")
    }
  })

  it("nameStatus builds the working-tree-vs-ref form when head is omitted", () => {
    assertGitCommand({
      invocation: GitCommand.nameStatus("abc123"),
      args: ["diff", "--name-status", "-z", "--no-relative", "abc123"]
    })
  })

  it("nameStatus builds the base...head form when head is present, honoring relative", () => {
    assertGitCommand({
      invocation: GitCommand.nameStatus("main", { head: "feat/x", relative: true }),
      args: ["diff", "--name-status", "-z", "--relative", "main...feat/x"]
    })
  })

  it("nameStatus renders --find-renames=<n>% and --diff-filter before the range and the pathspec after --", () => {
    assertGitCommand({
      invocation: GitCommand.nameStatus("main", {
        head: "HEAD",
        relative: false,
        findRenames: 50,
        diffFilter: "ACMR",
        pathspec: ["src"]
      }),
      args: [
        "diff",
        "--name-status",
        "-z",
        "--no-relative",
        "--find-renames=50%",
        "--diff-filter=ACMR",
        "main...HEAD",
        "--",
        "src"
      ]
    })
    assertGitCommand({
      invocation: GitCommand.nameStatus("HEAD", { relative: false, pathspec: [] }),
      args: ["diff", "--name-status", "-z", "--no-relative", "HEAD"]
    })
    assertGitCommand({
      invocation: GitCommand.nameStatus("HEAD", { relative: false, diffFilter: "d" }),
      args: ["diff", "--name-status", "-z", "--no-relative", "--diff-filter=d", "HEAD"]
    })
  })

  it("lsTree without a pathspec is unchanged", () => {
    assertGitCommand({ invocation: GitCommand.lsTree("HEAD"), args: ["ls-tree", "-r", "-z", "HEAD"] })
  })

  it("lsTree appends the pathspec behind a literal --", () => {
    assertGitCommand({
      invocation: GitCommand.lsTree("HEAD", { pathspec: [".changeset", "docs"] }),
      args: ["ls-tree", "-r", "-z", "HEAD", "--", ".changeset", "docs"]
    })
  })

  it("defaultBranch probes the remote's symbolic HEAD quietly", () => {
    assertGitCommand({
      invocation: GitCommand.defaultBranch(),
      args: ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]
    })
    assertGitCommand({
      invocation: GitCommand.defaultBranch("upstream"),
      args: ["symbolic-ref", "--quiet", "--short", "refs/remotes/upstream/HEAD"]
    })
  })

  it("currentBranch builds `git rev-parse --abbrev-ref HEAD`", () => {
    assertGitCommand({ invocation: GitCommand.currentBranch(), args: ["rev-parse", "--abbrev-ref", "HEAD"] })
  })

  it("repoRoot builds `git rev-parse --show-toplevel`", () => {
    assertGitCommand({ invocation: GitCommand.repoRoot(), args: ["rev-parse", "--show-toplevel"] })
  })

  it("commonDir builds `git rev-parse --path-format=absolute --git-common-dir`", () => {
    assertGitCommand({
      invocation: GitCommand.commonDir(),
      args: ["rev-parse", "--path-format=absolute", "--git-common-dir"]
    })
  })

  it("commitInfo builds a NUL-separated single-commit log format", () => {
    assertGitCommand({
      invocation: GitCommand.commitInfo(),
      args: ["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", "HEAD"]
    })
    assertGitCommand({
      invocation: GitCommand.commitInfo("v1.0.0"),
      args: ["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", "v1.0.0"]
    })
  })

  it("log builds the -z record format with --name-only and no pathspec by default", () => {
    assertGitCommand({
      invocation: GitCommand.log(),
      args: ["log", "--no-show-signature", "-z", "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s", "--name-only"]
    })
  })

  it("log NUL-frames headers while passing record-separator bytes through in pathspecs", () => {
    assertGitCommand({
      invocation: GitCommand.log(LogOptions.make({ paths: ["left\x1eright.txt"] })),
      args: [
        "log",
        "--no-show-signature",
        "-z",
        "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
        "--name-only",
        "--",
        "left\x1eright.txt"
      ]
    })
  })

  it("log puts every flag before the `--` pathspec separator", () => {
    assertGitCommand({
      invocation: GitCommand.log(
        LogOptions.make({ paths: ["src/Git.ts"], follow: true, limit: 5, firstParentDiffMerges: true })
      ),
      args: [
        "log",
        "--no-show-signature",
        "-z",
        "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
        "--name-only",
        "--follow",
        "--diff-merges=first-parent",
        "--max-count=5",
        "--",
        "src/Git.ts"
      ],
      message: "git reads everything after -- as a path, so a flag emitted late would be spawned as a filename"
    })
  })

  it("log emits --max-count=0 for limit 0 rather than dropping it", () => {
    assertGitCommand({
      invocation: GitCommand.log(LogOptions.make({ paths: [], follow: false, limit: 0 })),
      args: [
        "log",
        "--no-show-signature",
        "-z",
        "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
        "--name-only",
        "--max-count=0"
      ],
      message: "0 is falsy: a truthiness test would ask for the whole history when the caller asked for none of it"
    })
  })

  it("configGet builds `git config --get <key>`", () => {
    assertGitCommand({
      invocation: GitCommand.configGet("user.signingkey"),
      args: ["config", "--get", "user.signingkey"]
    })
  })

  it("remoteUrl --push rides between the subcommand and the remote", () => {
    assertGitCommand({
      invocation: GitCommand.remoteUrl({ remote: "upstream", push: true }),
      args: ["remote", "get-url", "--push", "upstream"]
    })
    assertGitCommand({
      invocation: GitCommand.remoteUrl({ remote: "origin", push: false }),
      args: ["remote", "get-url", "origin"]
    })
  })

  it("remoteUrl builds `git remote get-url <remote>`", () => {
    assertGitCommand({ invocation: GitCommand.remoteUrl(), args: ["remote", "get-url", "origin"] })
  })

  it("status builds `git status --porcelain -z`", () => {
    assertGitCommand({ invocation: GitCommand.status(), args: ["status", "--porcelain", "-z"] })
  })

  describe("dirty-axis options (G7)", () => {
    it("changedFiles renders --no-renames and --diff-filter before the range and the pathspec after --", () => {
      assertGitCommand({
        invocation: GitCommand.changedFiles("main", {
          head: "HEAD",
          relative: false,
          noRenames: true,
          diffFilter: "ACMR",
          pathspec: ["src"]
        }),
        args: [
          "diff",
          "--name-only",
          "-z",
          "--no-relative",
          "--no-renames",
          "--diff-filter=ACMR",
          "main...HEAD",
          "--",
          "src"
        ]
      })
    })

    it("changedFiles renders --ignore-submodules after the selection flags and before the range", () => {
      assertGitCommand({
        invocation: GitCommand.changedFiles("main", {
          head: "HEAD",
          relative: false,
          noRenames: true,
          ignoreSubmodules: "none",
          twoDot: true
        }),
        args: ["diff", "--name-only", "-z", "--no-relative", "--no-renames", "--ignore-submodules=none", "main", "HEAD"]
      })
    })

    it("changedFiles twoDot emits the plain `<base> <head>` pair as two argv entries", () => {
      assertGitCommand({
        invocation: GitCommand.changedFiles("main", { head: "HEAD", relative: true, twoDot: true }),
        args: ["diff", "--name-only", "-z", "--relative", "main", "HEAD"]
      })
    })

    it("changedFiles with an empty options object is the unchanged range form", () => {
      assertGitCommand({
        invocation: GitCommand.changedFiles("main", { head: "HEAD", relative: false }),
        args: ["diff", "--name-only", "-z", "--no-relative", "main...HEAD"]
      })
    })

    it("unstagedChanges places the flags, then the optional head, then the pathspec", () => {
      assertGitCommand({
        invocation: GitCommand.unstagedChanges({
          relative: false,
          diffFilter: "ACMR",
          noRenames: true,
          head: "HEAD",
          pathspec: ["a", "b"]
        }),
        args: [
          "diff",
          "--name-only",
          "-z",
          "--no-relative",
          "--no-renames",
          "--diff-filter=ACMR",
          "HEAD",
          "--",
          "a",
          "b"
        ]
      })
      assertGitCommand({
        invocation: GitCommand.unstagedChanges({ relative: true, pathspec: [] }),
        args: ["diff", "--name-only", "-z", "--relative"]
      })
    })

    it("stagedChanges keeps --cached in place and appends the new flags after it", () => {
      assertGitCommand({
        invocation: GitCommand.stagedChanges({ relative: false, noRenames: true, diffFilter: "A", head: "main" }),
        args: ["diff", "--name-only", "-z", "--no-relative", "--cached", "--no-renames", "--diff-filter=A", "main"]
      })
    })

    it("untrackedFiles appends the pathspec behind -- after --full-name", () => {
      assertGitCommand({
        invocation: GitCommand.untrackedFiles({ relative: false, pathspec: ["packages", "docs"] }),
        args: ["ls-files", "--others", "--exclude-standard", "-z", "--full-name", "--", "packages", "docs"]
      })
      assertGitCommand({
        invocation: GitCommand.untrackedFiles({ relative: true, pathspec: ["pkg"] }),
        args: ["ls-files", "--others", "--exclude-standard", "-z", "--", "pkg"]
      })
    })

    it("status renders --no-optional-locks BEFORE the subcommand and the rest after --porcelain -z", () => {
      assertGitCommand({
        invocation: GitCommand.status({
          noOptionalLocks: true,
          untrackedFiles: "all",
          ignoreSubmodules: "none",
          noRenames: true,
          pathspec: ["packages"]
        }),
        args: [
          "--no-optional-locks",
          "status",
          "--porcelain",
          "-z",
          "--untracked-files=all",
          "--ignore-submodules=none",
          "--no-renames",
          "--",
          "packages"
        ]
      })
      assertGitCommand({
        invocation: GitCommand.status({ untrackedFiles: "no" }),
        args: ["status", "--porcelain", "-z", "--untracked-files=no"]
      })
      assertGitCommand({ invocation: GitCommand.status({}), args: ["status", "--porcelain", "-z"] })
    })

    it("nameStatus twoDot emits `<base> <head>` and leaves the working-tree form alone", () => {
      assertGitCommand({
        invocation: GitCommand.nameStatus("main", { head: "HEAD", relative: false, twoDot: true, pathspec: ["src"] }),
        args: ["diff", "--name-status", "-z", "--no-relative", "main", "HEAD", "--", "src"]
      })
      assertGitCommand({
        invocation: GitCommand.nameStatus("HEAD", { relative: false, twoDot: true }),
        args: ["diff", "--name-status", "-z", "--no-relative", "HEAD"]
      })
    })
  })

  describe("log name-status (G8)", () => {
    it("swaps --name-only for --name-status and renders the diff options after it", () => {
      assertGitCommand({
        invocation: GitCommand.log(
          LogOptions.make({
            paths: [],
            follow: false,
            firstParentDiffMerges: false,
            nameStatus: true,
            diffFilter: "DR",
            findRenames: 50
          })
        ),
        args: [
          "log",
          "--no-show-signature",
          "-z",
          "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
          "--name-status",
          "--diff-filter=DR",
          "--find-renames=50%"
        ]
      })
    })

    it("quotePath false prepends the GLOBAL -c core.quotePath=false before the subcommand", () => {
      assertGitCommand({
        invocation: GitCommand.log(
          LogOptions.make({
            paths: ["docs"],
            follow: false,
            limit: 2,
            firstParentDiffMerges: false,
            quotePath: false,
            nameStatus: true
          })
        ),
        args: [
          "-c",
          "core.quotePath=false",
          "log",
          "--no-show-signature",
          "-z",
          "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
          "--name-status",
          "--max-count=2",
          "--",
          "docs"
        ]
      })
    })

    it("noRenames renders --no-renames after the filter and noWalk renders --no-walk=unsorted before the revisions", () => {
      assertGitCommand({
        invocation: GitCommand.log(
          LogOptions.make({
            paths: [],
            follow: false,
            firstParentDiffMerges: false,
            diffFilter: "D",
            noRenames: true
          })
        ),
        args: [
          "log",
          "--no-show-signature",
          "-z",
          "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
          "--name-only",
          "--diff-filter=D",
          "--no-renames"
        ]
      })
      assertGitCommand({
        invocation: GitCommand.log(
          LogOptions.make({
            paths: [],
            follow: false,
            firstParentDiffMerges: false,
            nameStatus: true,
            noWalk: true,
            revisions: ["b", "a"]
          })
        ),
        args: [
          "log",
          "--no-show-signature",
          "-z",
          "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
          "--name-status",
          "--no-walk=unsorted",
          "--end-of-options",
          "b",
          "a",
          "--"
        ]
      })
    })

    it("diffFilter and findRenames apply to the --name-only body too", () => {
      assertGitCommand({
        invocation: GitCommand.log(
          LogOptions.make({ paths: [], follow: false, firstParentDiffMerges: false, diffFilter: "A" })
        ),
        args: [
          "log",
          "--no-show-signature",
          "-z",
          "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s",
          "--name-only",
          "--diff-filter=A"
        ]
      })
    })
  })

  it("lsTree fullTree places --full-tree before the ref", () => {
    assertGitCommand({
      invocation: GitCommand.lsTree("HEAD", { pathspec: ["src"], fullTree: true }),
      args: ["ls-tree", "-r", "-z", "--full-tree", "HEAD", "--", "src"]
    })
    assertGitCommand({
      invocation: GitCommand.lsTree("HEAD", { pathspec: [], fullTree: false }),
      args: ["ls-tree", "-r", "-z", "HEAD"]
    })
  })

  it("currentBranch show-current builds `git branch --show-current`", () => {
    assertGitCommand({ invocation: GitCommand.currentBranch("show-current"), args: ["branch", "--show-current"] })
    assertGitCommand({
      invocation: GitCommand.currentBranch("abbrev-ref"),
      args: ["rev-parse", "--abbrev-ref", "HEAD"]
    })
  })

  describe("working-tree restore tier", () => {
    it("reset emits the mode flag explicitly, even for git's own default", () => {
      assertGitCommand({ invocation: GitCommand.reset(), args: ["reset", "--mixed"] })
      assertGitCommand({
        invocation: GitCommand.reset({ mode: "hard", ref: "HEAD~1" }),
        args: ["reset", "--hard", "HEAD~1"]
      })
      assertGitCommand({
        invocation: GitCommand.reset({ mode: "soft", ref: "abc123" }),
        args: ["reset", "--soft", "abc123"]
      })
    })

    it("clean always passes --force, composing -d, -x and a -- pathspec", () => {
      assertGitCommand({ invocation: GitCommand.clean(), args: ["clean", "--force"] })
      assertGitCommand({ invocation: GitCommand.clean({ directories: true }), args: ["clean", "--force", "-d"] })
      assertGitCommand({
        invocation: GitCommand.clean({ directories: true, ignored: true, paths: ["dist"] }),
        args: ["clean", "--force", "-d", "-x", "--", "dist"]
      })
    })

    it("restore puts paths behind a literal --, composing --source/--staged/--worktree", () => {
      assertGitCommand({ invocation: GitCommand.restore(["."]), args: ["restore", "--", "."] })
      assertGitCommand({
        invocation: GitCommand.restore(["a.txt", "b.txt"], { source: "HEAD", staged: true, worktree: true }),
        args: ["restore", "--source", "HEAD", "--staged", "--worktree", "--", "a.txt", "b.txt"]
      })
    })
  })

  describe("branch tier", () => {
    it("branchCreate builds `git branch <name> [<start>]` by default", () => {
      assertGitCommand({ invocation: GitCommand.branchCreate("feat/x"), args: ["branch", "feat/x"] })
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { startPoint: "origin/main" }),
        args: ["branch", "feat/x", "origin/main"]
      })
    })

    it("branchCreate with checkout builds `git checkout -b <name> [<start>]`", () => {
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { checkout: true }),
        args: ["checkout", "-b", "feat/x"]
      })
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { startPoint: "origin/main", checkout: true }),
        args: ["checkout", "-b", "feat/x", "origin/main"]
      })
    })

    it("branchCreate with force builds `git branch -f`, and with checkout `git checkout -B`", () => {
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { startPoint: "origin/main", checkout: false, force: false }),
        args: ["branch", "feat/x", "origin/main"]
      })
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { startPoint: "origin/main", checkout: false, force: true }),
        args: ["branch", "-f", "feat/x", "origin/main"],
        message: "force alone adds -f to the branch form"
      })
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { startPoint: "origin/main", checkout: true, force: false }),
        args: ["checkout", "-b", "feat/x", "origin/main"]
      })
      assertGitCommand({
        invocation: GitCommand.branchCreate("feat/x", { startPoint: "origin/main", checkout: true, force: true }),
        args: ["checkout", "-B", "feat/x", "origin/main"],
        message: "force + checkout swaps -b for -B, the one-invocation replacement for delete-then-create"
      })
    })

    it("branchDelete builds -d by default and -D when forced", () => {
      assertGitCommand({ invocation: GitCommand.branchDelete("feat/x"), args: ["branch", "-d", "feat/x"] })
      assertGitCommand({
        invocation: GitCommand.branchDelete("feat/x", { force: true }),
        args: ["branch", "-D", "feat/x"]
      })
    })
  })

  describe("shallow tier", () => {
    it("isShallow builds `git rev-parse --is-shallow-repository`", () => {
      assertGitCommand({ invocation: GitCommand.isShallow(), args: ["rev-parse", "--is-shallow-repository"] })
    })

    it("localOnlyCommitCount builds `git rev-list --count --all --not --remotes --`", () => {
      assertGitCommand({
        invocation: GitCommand.localOnlyCommitCount(),
        args: ["rev-list", "--count", "--all", "--not", "--remotes", "--"]
      })
    })

    it("fetchUnshallow builds `git fetch --unshallow <remote>`", () => {
      assertGitCommand({ invocation: GitCommand.fetchUnshallow(), args: ["fetch", "--unshallow", "origin"] })
      assertGitCommand({
        invocation: GitCommand.fetchUnshallow("upstream"),
        args: ["fetch", "--unshallow", "upstream"]
      })
    })
  })

  describe("submodule tier", () => {
    it("submoduleStatus composes --recursive and a -- pathspec", () => {
      assertGitCommand({ invocation: GitCommand.submoduleStatus(), args: ["submodule", "status"] })
      assertGitCommand({
        invocation: GitCommand.submoduleStatus({ paths: [".repos/effect"], recursive: true }),
        args: ["submodule", "status", "--recursive", "--", ".repos/effect"]
      })
    })

    it("submoduleInit scopes to a -- pathspec when given", () => {
      assertGitCommand({ invocation: GitCommand.submoduleInit(), args: ["submodule", "init"] })
      assertGitCommand({
        invocation: GitCommand.submoduleInit([".repos/effect"]),
        args: ["submodule", "init", "--", ".repos/effect"]
      })
    })

    it("submoduleDeinit passes --force and either --all or a -- pathspec", () => {
      assertGitCommand({
        invocation: GitCommand.submoduleDeinit([".repos/effect"]),
        args: ["submodule", "deinit", "--", ".repos/effect"]
      })
      assertGitCommand({
        invocation: GitCommand.submoduleDeinit([], { all: true, force: true }),
        args: ["submodule", "deinit", "--force", "--all"]
      })
    })

    it("submoduleSync composes --recursive and a -- pathspec", () => {
      assertGitCommand({ invocation: GitCommand.submoduleSync(), args: ["submodule", "sync"] })
      assertGitCommand({
        invocation: GitCommand.submoduleSync({ paths: [".repos/effect"], recursive: true }),
        args: ["submodule", "sync", "--recursive", "--", ".repos/effect"]
      })
    })

    it("submoduleSetUrl puts path and url behind a literal --, masking url userinfo", () => {
      assertGitCommand({
        invocation: GitCommand.submoduleSetUrl(".repos/r", "https://example.com/r.git"),
        args: ["submodule", "set-url", "--", ".repos/r", "https://example.com/r.git"]
      })
      assertGitInvocation({
        invocation: GitCommand.submoduleSetUrl(".repos/r", "https://user:pass@example.com/r.git"),
        args: ["submodule", "set-url", "--", ".repos/r", "https://user:pass@example.com/r.git"],
        redacted: ["submodule", "set-url", "--", ".repos/r", "https://<redacted>@example.com/r.git"]
      })
    })

    it("submoduleSetBranch passes --branch, or --default when the branch is omitted", () => {
      assertGitCommand({
        invocation: GitCommand.submoduleSetBranch(".repos/r", { branch: "main" }),
        args: ["submodule", "set-branch", "--branch", "main", "--", ".repos/r"]
      })
      assertGitCommand({
        invocation: GitCommand.submoduleSetBranch(".repos/r"),
        args: ["submodule", "set-branch", "--default", "--", ".repos/r"]
      })
    })

    it("submoduleAbsorbgitdirs scopes to a -- pathspec when given", () => {
      assertGitCommand({ invocation: GitCommand.submoduleAbsorbgitdirs(), args: ["submodule", "absorbgitdirs"] })
      assertGitCommand({
        invocation: GitCommand.submoduleAbsorbgitdirs([".repos/r"]),
        args: ["submodule", "absorbgitdirs", "--", ".repos/r"]
      })
    })

    it("submoduleForeach passes one shell command string, optionally --recursive", () => {
      assertGitCommand({
        invocation: GitCommand.submoduleForeach("git rev-parse HEAD"),
        args: ["submodule", "foreach", "git rev-parse HEAD"]
      })
      assertGitCommand({
        invocation: GitCommand.submoduleForeach("pwd", { recursive: true }),
        args: ["submodule", "foreach", "--recursive", "pwd"]
      })
    })
  })

  describe("remote tier", () => {
    it("lsRemote composes --heads/--tags before the remote and patterns after it", () => {
      assertGitCommand({ invocation: GitCommand.lsRemote("origin"), args: ["ls-remote", "origin"] })
      assertGitCommand({
        invocation: GitCommand.lsRemote("origin", { heads: true, tags: true, patterns: ["v*", "effect@*"] }),
        args: ["ls-remote", "--heads", "--tags", "origin", "v*", "effect@*"]
      })
    })

    it("remoteAdd / remoteRemove / remoteSetUrl build the remote subcommands", () => {
      assertGitCommand({
        invocation: GitCommand.remoteAdd("up", "https://example.com/r.git"),
        args: ["remote", "add", "up", "https://example.com/r.git"]
      })
      assertGitCommand({ invocation: GitCommand.remoteRemove("up"), args: ["remote", "remove", "up"] })
      assertGitCommand({
        invocation: GitCommand.remoteSetUrl("up", "https://example.com/r.git"),
        args: ["remote", "set-url", "up", "https://example.com/r.git"]
      })
    })
  })

  describe("stash tier", () => {
    it("stashPush composes --include-untracked, -m and a -- pathspec", () => {
      assertGitCommand({ invocation: GitCommand.stashPush(), args: ["stash", "push"] })
      assertGitCommand({
        invocation: GitCommand.stashPush({ message: "wip", includeUntracked: true, paths: ["a.txt"] }),
        args: ["stash", "push", "--include-untracked", "-m", "wip", "--", "a.txt"]
      })
    })

    it("stashPop / stashApply / stashDrop render an integer index as stash@{n}, or omit it", () => {
      assertGitCommand({ invocation: GitCommand.stashPop(), args: ["stash", "pop"] })
      assertGitCommand({ invocation: GitCommand.stashPop(1), args: ["stash", "pop", "stash@{1}"] })
      assertGitCommand({ invocation: GitCommand.stashApply(0), args: ["stash", "apply", "stash@{0}"] })
      assertGitCommand({ invocation: GitCommand.stashDrop(2), args: ["stash", "drop", "stash@{2}"] })
    })

    it("stashList pins the -z unit-separated format", () => {
      assertGitCommand({
        invocation: GitCommand.stashList(),
        args: ["stash", "list", "-z", "--format=%gd%x1f%H%x1f%gs"]
      })
    })
  })

  describe("refs tier", () => {
    it("branchList pins the NUL-separated format; --all wins over --remotes", () => {
      const format = "--format=%(HEAD)%00%(refname:short)%00%(objectname)"
      assertGitCommand({ invocation: GitCommand.branchList(), args: ["branch", "--list", format] })
      assertGitCommand({
        invocation: GitCommand.branchList({ remotes: true }),
        args: ["branch", "--list", "--remotes", format]
      })
      assertGitCommand({
        invocation: GitCommand.branchList({ remotes: true, all: true }),
        args: ["branch", "--list", "--all", format]
      })
    })

    it("tagCreate composes --force and -m before the name, the start ref after it", () => {
      assertGitCommand({ invocation: GitCommand.tagCreate("v1"), args: ["tag", "v1"] })
      assertGitCommand({
        invocation: GitCommand.tagCreate("v1", { ref: "abc123", message: "release v1", force: true }),
        args: ["tag", "--force", "-m", "release v1", "v1", "abc123"]
      })
    })

    it("tagDelete / tagList build the tag subcommands", () => {
      assertGitCommand({ invocation: GitCommand.tagDelete("v1"), args: ["tag", "--delete", "v1"] })
      assertGitCommand({ invocation: GitCommand.tagList(), args: ["tag", "--list"] })
      assertGitCommand({ invocation: GitCommand.tagList("v*"), args: ["tag", "--list", "v*"] })
    })

    it("forEachRef pins the refname/objectname/objecttype format, patterns after it", () => {
      assertGitCommand({
        invocation: GitCommand.forEachRef(),
        args: ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(objecttype)"]
      })
      assertGitCommand({
        invocation: GitCommand.forEachRef(["refs/tags"]),
        args: ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(objecttype)", "refs/tags"]
      })
    })

    it("revList composes --max-count and --first-parent before the ref", () => {
      assertGitCommand({ invocation: GitCommand.revList("HEAD"), args: ["rev-list", "HEAD"] })
      assertGitCommand({
        invocation: GitCommand.revList("main..feat", { limit: 5, firstParent: true }),
        args: ["rev-list", "--max-count=5", "--first-parent", "main..feat"]
      })
    })
  })

  describe("history tier", () => {
    it("commit renders --only and --no-verify after --amend and before --author", () => {
      assertGitCommand({
        invocation: GitCommand.commit("msg", {
          all: false,
          allowEmpty: false,
          amend: false,
          only: true,
          noVerify: true
        }),
        args: ["commit", "--only", "--no-verify", "-m", "msg"]
      })
      assertGitCommand({
        invocation: GitCommand.commit("msg", {
          all: false,
          allowEmpty: true,
          amend: true,
          author: "A <a@b.c>",
          only: true,
          noVerify: true
        }),
        args: ["commit", "--allow-empty", "--amend", "--only", "--no-verify", "--author=A <a@b.c>", "-m", "msg"]
      })
    })

    it("commit rides the message behind -m, flags and --author= before it", () => {
      assertGitCommand({ invocation: GitCommand.commit("one line"), args: ["commit", "-m", "one line"] })
      assertGitCommand({
        invocation: GitCommand.commit("msg", { all: true, allowEmpty: true, amend: true, author: "A <a@b.c>" }),
        args: ["commit", "--all", "--allow-empty", "--amend", "--author=A <a@b.c>", "-m", "msg"]
      })
    })

    it("push composes force/lease/tags/upstream flags before remote and refspec", () => {
      assertGitCommand({ invocation: GitCommand.push("origin"), args: ["push", "origin"] })
      assertGitCommand({
        invocation: GitCommand.push("origin", {
          refspec: "main:main",
          force: false,
          forceWithLease: true,
          tags: true,
          setUpstream: true
        }),
        args: ["push", "--force-with-lease", "--tags", "--set-upstream", "origin", "main:main"]
      })
      assertGitCommand({
        invocation: GitCommand.push("origin", { refspec: "main", force: true }),
        args: ["push", "--force", "origin", "main"]
      })
    })

    it("pull composes --rebase and --ff-only before remote and ref", () => {
      assertGitCommand({ invocation: GitCommand.pull("origin"), args: ["pull", "origin"] })
      assertGitCommand({
        invocation: GitCommand.pull("origin", { ref: "main", rebase: true, ffOnly: true }),
        args: ["pull", "--rebase", "--ff-only", "origin", "main"]
      })
    })
  })

  describe("config tier", () => {
    it("configList / configGetAll pin -z and scope to -f when a file is given", () => {
      assertGitCommand({ invocation: GitCommand.configList(), args: ["config", "--list", "-z"] })
      assertGitCommand({
        invocation: GitCommand.configList({ file: ".gitmodules" }),
        args: ["config", "-f", ".gitmodules", "--list", "-z"]
      })
    })

    it("emits a scope flag only when one is asked for, so the default stays the merged read", () => {
      assertGitCommand({
        invocation: GitCommand.configList({ scope: "local" }),
        args: ["config", "--local", "--list", "-z"]
      })
      assertGitCommand({
        invocation: GitCommand.configList({ scope: "global" }),
        args: ["config", "--global", "--list", "-z"]
      })
      assertGitCommand({
        invocation: GitCommand.configList({ scope: "system" }),
        args: ["config", "--system", "--list", "-z"]
      })
      assertGitCommand({
        invocation: GitCommand.configList({ scope: "worktree" }),
        args: ["config", "--worktree", "--list", "-z"]
      })
      assertGitCommand({
        invocation: GitCommand.configGet("user.name", { scope: "local" }),
        args: ["config", "--local", "--get", "user.name"]
      })
      assertGitCommand({
        invocation: GitCommand.configGet("user.name"),
        args: ["config", "--get", "user.name"],
        message:
          "no scope must not become --local: narrowing the documented merged read would change every caller's answer"
      })
      assertGitCommand({
        invocation: GitCommand.configGetAll("remote.origin.fetch"),
        args: ["config", "--get-all", "-z", "remote.origin.fetch"]
      })
      assertGitCommand({
        invocation: GitCommand.configGetAll("submodule.a.url", { file: ".gitmodules" }),
        args: ["config", "-f", ".gitmodules", "--get-all", "-z", "submodule.a.url"]
      })
    })

    it("GitConfigScope exposes exactly the four scope literals and preserves their argv", () => {
      assert.deepStrictEqual(GitConfigScope.literals, ["local", "global", "system", "worktree"])
      for (const scope of GitConfigScope.literals) {
        assert.isTrue(S.is(GitConfigScope)(scope))
        assertGitCommand({
          invocation: GitCommand.configGet("user.name", { scope }),
          args: ["config", `--${scope}`, "--get", "user.name"]
        })
        assertGitCommand({
          invocation: GitCommand.configList({ scope }),
          args: ["config", `--${scope}`, "--list", "-z"]
        })
      }
      assert.isFalse(S.is(GitConfigScope)("merged"))
    })

    it("configUnset picks --unset or --unset-all and pins a fixed value", () => {
      assertGitCommand({ invocation: GitCommand.configUnset("a.b"), args: ["config", "--unset", "a.b"] })
      assertGitCommand({
        invocation: GitCommand.configUnset("a.b", { file: ".gitmodules", all: true }),
        args: ["config", "-f", ".gitmodules", "--unset-all", "a.b"]
      })
      assertGitInvocation({
        invocation: GitCommand.configUnset("a.b", { all: true, value: "+x:y" }),
        args: ["config", "--unset-all", "--fixed-value", "a.b", "+x:y"],
        redacted: ["config", "--unset-all", "--fixed-value", "a.b", "<redacted>"]
      })
    })

    it("configRemoveSection places --remove-section ahead of the section, after an optional -f", () => {
      assertGitCommand({
        invocation: GitCommand.configRemoveSection("submodule.vendored"),
        args: ["config", "--remove-section", "submodule.vendored"]
      })
      assertGitCommand({
        invocation: GitCommand.configRemoveSection("submodule.vendored", { file: ".gitmodules" }),
        args: ["config", "-f", ".gitmodules", "--remove-section", "submodule.vendored"]
      })
    })

    it("configRenameSection places --rename-section ahead of old-then-new, after an optional -f", () => {
      assertGitCommand({
        invocation: GitCommand.configRenameSection("submodule.old", { newName: "submodule.new" }),
        args: ["config", "--rename-section", "submodule.old", "submodule.new"]
      })
      assertGitCommand({
        invocation: GitCommand.configRenameSection("submodule.old", { newName: "submodule.new", file: ".gitmodules" }),
        args: ["config", "-f", ".gitmodules", "--rename-section", "submodule.old", "submodule.new"]
      })
    })
  })

  describe("misc tier", () => {
    it("rm composes --cached/-r/--force ahead of a literal -- pathspec", () => {
      assertGitCommand({ invocation: GitCommand.rm(["a.txt"]), args: ["rm", "--", "a.txt"] })
      assertGitCommand({
        invocation: GitCommand.rm([".repos/r"], { cached: true, recursive: true, force: true }),
        args: ["rm", "--cached", "-r", "--force", "--", ".repos/r"]
      })
    })

    it("mv places source and destination behind a literal --", () => {
      assertGitCommand({
        invocation: GitCommand.mv("a.txt", { destination: "b.txt" }),
        args: ["mv", "--", "a.txt", "b.txt"]
      })
      assertGitCommand({
        invocation: GitCommand.mv("a.txt", { destination: "b.txt", force: true }),
        args: ["mv", "--force", "--", "a.txt", "b.txt"]
      })
    })

    it.effect(
      "checkIgnore uses the --stdin -z form: no caller path ever enters the argv",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
        const invocation = GitCommand.checkIgnore(["ig.txt", "path with space.txt"])
        assertGitCommand({ invocation, args: ["check-ignore", "-z", "--stdin"] })
        const stdin = pipe(invocation.command.options.stdin, O.liftPredicate(isStdinStream), O.getOrThrow)
        const decoded = yield* stdin.pipe(Stream.decodeText(), Stream.mkString)
        assert.strictEqual(
          decoded,
          "ig.txt\0path with space.txt\0",
          "the paths ride the pure command's stdin as NUL-terminated records, the last one included"
        )
      })
    )

    it("worktreeAdd / worktreeList / worktreeRemove build the worktree subcommands", () => {
      assertGitCommand({ invocation: GitCommand.worktreeAdd("../wt"), args: ["worktree", "add", "../wt"] })
      assertGitCommand({
        invocation: GitCommand.worktreeAdd("../wt", { ref: "HEAD", detach: true, force: true }),
        args: ["worktree", "add", "--force", "--detach", "../wt", "HEAD"]
      })
      assertGitCommand({ invocation: GitCommand.worktreeList(), args: ["worktree", "list", "--porcelain", "-z"] })
      assertGitCommand({ invocation: GitCommand.worktreeRemove("../wt"), args: ["worktree", "remove", "../wt"] })
      assertGitCommand({
        invocation: GitCommand.worktreeRemove("../wt", { force: true }),
        args: ["worktree", "remove", "--force", "../wt"]
      })
      assertGitCommand({ invocation: GitCommand.worktreePrune(), args: ["worktree", "prune"] })
      assertGitCommand({ invocation: GitCommand.worktreeLock("../wt"), args: ["worktree", "lock", "../wt"] })
      assertGitCommand({
        invocation: GitCommand.worktreeLock("../wt", { reason: "fenced" }),
        args: ["worktree", "lock", "--reason", "fenced", "../wt"]
      })
      assertGitCommand({ invocation: GitCommand.worktreeUnlock("../wt"), args: ["worktree", "unlock", "../wt"] })
    })

    it("lsFiles pins --stage -z and scopes to a -- pathspec when given", () => {
      assertGitCommand({ invocation: GitCommand.lsFiles(), args: ["ls-files", "--stage", "-z"] })
      assertGitCommand({
        invocation: GitCommand.lsFiles([".repos/effect"]),
        args: ["ls-files", "--stage", "-z", "--", ".repos/effect"]
      })
    })
  })

  describe("redaction masks (#86)", () => {
    it("lsRemote masks an embedded userinfo credential in a URL remote", () => {
      assertGitInvocation({
        invocation: GitCommand.lsRemote("https://user:tok@example.com/r.git", { heads: false, tags: true }),
        args: ["ls-remote", "--tags", "https://user:tok@example.com/r.git"],
        redacted: ["ls-remote", "--tags", "https://<redacted>@example.com/r.git"]
      })
    })

    it("remoteAdd and remoteSetUrl mask an embedded userinfo credential in the url", () => {
      assertGitInvocation({
        invocation: GitCommand.remoteAdd("up", "https://user:tok@example.com/r.git"),
        args: ["remote", "add", "up", "https://user:tok@example.com/r.git"],
        redacted: ["remote", "add", "up", "https://<redacted>@example.com/r.git"]
      })
      assertGitInvocation({
        invocation: GitCommand.remoteSetUrl("up", "https://user:tok@example.com/r.git"),
        args: ["remote", "set-url", "up", "https://user:tok@example.com/r.git"],
        redacted: ["remote", "set-url", "up", "https://<redacted>@example.com/r.git"]
      })
    })

    it("push and pull mask an embedded userinfo credential in a URL remote", () => {
      assertGitInvocation({
        invocation: GitCommand.push("https://x-access-token:ghp_secret@github.com/a/r.git", { refspec: "main" }),
        args: ["push", "https://x-access-token:ghp_secret@github.com/a/r.git", "main"],
        redacted: ["push", "https://<redacted>@github.com/a/r.git", "main"]
      })
      assertGitInvocation({
        invocation: GitCommand.pull("https://x-access-token:ghp_secret@github.com/a/r.git", { ref: "main" }),
        args: ["pull", "https://x-access-token:ghp_secret@github.com/a/r.git", "main"],
        redacted: ["pull", "https://<redacted>@github.com/a/r.git", "main"]
      })
    })
    it("fetch masks an embedded userinfo credential in the remote, and only then", () => {
      assertGitCommand({
        invocation: GitCommand.fetch("origin", { ref: "main" }),
        args: ["fetch", "origin", "main"],
        message: "a plain remote name, the common case, stays untouched for full debuggability"
      })
      assertGitInvocation({
        invocation: GitCommand.fetch("https://x-access-token:ghp_secret@github.com/a/r.git", { ref: "main" }),
        args: ["fetch", "https://x-access-token:ghp_secret@github.com/a/r.git", "main"],
        redacted: ["fetch", "https://<redacted>@github.com/a/r.git", "main"],
        message: "a URL remote with embedded credentials keeps everything but the userinfo"
      })
    })

    it("submoduleAdd masks an embedded userinfo credential in the url", () => {
      assertGitInvocation({
        invocation: GitCommand.submoduleAdd("https://user:pass@example.com/r.git", { path: ".repos/r" }),
        args: ["submodule", "add", "--", "https://user:pass@example.com/r.git", ".repos/r"],
        redacted: ["submodule", "add", "--", "https://<redacted>@example.com/r.git", ".repos/r"]
      })
    })

    it("fetchUnshallow masks an embedded userinfo credential in a URL remote", () => {
      assertGitInvocation({
        invocation: GitCommand.fetchUnshallow("https://x-access-token:ghp_secret@github.com/a/r.git"),
        args: ["fetch", "--unshallow", "https://x-access-token:ghp_secret@github.com/a/r.git"],
        redacted: ["fetch", "--unshallow", "https://<redacted>@github.com/a/r.git"]
      })
    })

    it("a password containing a literal @ is masked whole — no credential tail survives", () => {
      assertGitInvocation({
        invocation: GitCommand.push("https://user:p@ss@github.com/a/r.git", { refspec: "main" }),
        args: ["push", "https://user:p@ss@github.com/a/r.git", "main"],
        redacted: ["push", "https://<redacted>@github.com/a/r.git", "main"],
        message:
          "authorities split at the last @ before the first path slash; a first-@ mask leaks the password tail into GitCommandError"
      })
    })

    it("a path-embedded @ without userinfo is untouched", () => {
      assertGitCommand({
        invocation: GitCommand.fetch("https://host:8080/a@b", { ref: "main" }),
        args: ["fetch", "https://host:8080/a@b", "main"]
      })
    })

    it("a credential-free url passes through redactedArgs untouched", () => {
      assertGitCommand({
        invocation: GitCommand.submoduleAdd("https://example.com/r.git", { path: ".repos/r" }),
        args: ["submodule", "add", "--", "https://example.com/r.git", ".repos/r"]
      })
    })
  })
})

describe("GitCommand data-last (pipeable) forms", () => {
  it("a fixed-arity constructor curries on argument count", () => {
    assert.deepStrictEqual(
      pipe("HEAD", GitCommand.show("package.json")).command.args,
      GitCommand.show("HEAD", "package.json").command.args
    )
    assert.deepStrictEqual(pipe("a", GitCommand.mergeBase("b")).command.args, ["merge-base", "a", "b"])
  })

  it("an options constructor dispatches on the subject's type, not the argument count", () => {
    assert.deepStrictEqual(
      GitCommand.checkout("main").command.args,
      ["checkout", "main"],
      "data-first with the optional omitted still builds the invocation"
    )
    assert.deepStrictEqual(pipe("main", GitCommand.checkout({ detach: true })).command.args, [
      "checkout",
      "--detach",
      "main"
    ])
    assert.deepStrictEqual(pipe("main", GitCommand.checkout()).command.args, ["checkout", "main"])
    assert.deepStrictEqual(pipe(["a.txt"], GitCommand.rm({ cached: true })).command.args, [
      "rm",
      "--cached",
      "--",
      "a.txt"
    ])
    assert.deepStrictEqual(GitCommand.rm(["a.txt"]).command.args, ["rm", "--", "a.txt"])
    assert.deepStrictEqual(pipe("msg", GitCommand.commit({ all: true })).command.args, ["commit", "--all", "-m", "msg"])
  })
})

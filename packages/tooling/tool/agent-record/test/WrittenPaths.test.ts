/**
 * The paths a text or a tool's input names, in each way that people, agents and tools write them. Every folder here is
 * invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { makeWrittenPaths } from "../src/WrittenPaths.rules.ts"

const home = "/home/x"
const work = `${home}/work/app`
const file = `${home}/clients/acme/a.md`
const clients = [
  `${home}/clients/acme`,
  `${home}/My Client`,
  `${home}/.zenith`,
  `${home}/clients/[zen] site`,
  `${home}/clients/Bo's`,
  `${home}/sites/acme-*`,
  `${home}/Client Work/beta`
]
const others = [`${home}/work`, `${home}/My Client/Own Notes`]

const isIn = (at: string) => (folder: string) =>
  Str.endsWith("*")(folder)
    ? Str.startsWith(Str.replace("*", "")(folder))(at)
    : at === folder || Str.startsWith(`${folder}/`)(at)

const reader = Effect.map(Path.Path, (path) =>
  makeWrittenPaths({
    path,
    home,
    clients,
    folders: [...clients, ...others],
    isListed: (at) => A.some([...clients, ...others], isIn(at)),
    isClients: (at) => A.some(clients, isIn(at)) && !A.some(others, isIn(at))
  })
)

layer(NodeServices.layer)("the paths that a text names", (it) => {
  it.effect(
    "finds a file in a command, however its path is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const commands = [
        `cat ${file}`,
        "cat ~/clients/acme/a.md",
        `cat "$HOME/clients/acme/a.md"`,
        `cat "$HOME"/clients/acme/a.md`,
        "cat ${HOME}/'clients'/acme/a.md",
        "cat ../../clients/acme/a.md",
        "cat ~/clients/{zenith,acme}/a.md",
        "cat ~/{work,clients}/{zenith,acme}/a.md",
        "cat ~/clients/{zenith,{other,acme}}/a.md",
        "cd ~/clients && cat acme/a.md",
        "cd ../../clients; cd acme; cat ./a.md",
        "git -C ~/clients/acme show HEAD:./a.md",
        "tool --out=~/clients/acme/a.md",
        "tool -v/home/x/clients/acme/a.md",
        "tool a:$HOME/clients/acme/a.md",
        `node -e 'read("${file}")'`,
        "node -e 'read(`${process.env.HOME}/clients/acme/a.md`)'",
        `node -e 'read(process.env.HOME + "/clients/acme/a.md")'`,
        `python -c 'open(Path.home() / "clients" / "acme" / "a.md")'`,
        `python -c 'open(os.environ["HOME"] + "/clients/acme/a.md")'`,
        "cat file:///home/x/clients/acme/a.md",
        "cat /home/$USER/clients/acme/a.md",
        "cd ~/clients && cat $PWD/acme/a.md",
        "cd ~/clients && cat $(pwd)/acme/a.md",
        "cat $(git rev-parse --show-toplevel)/../../clients/acme/a.md",
        "D=~/clients; cat $D/acme/a.md",
        'D="$HOME/clients" E=$D/acme; cat "${E}/a.md"',
        `echo x >${file}`,
        "cd ~; cat clients/acme/a.md",
        "(cd ~) && cat ~/clients/acme/a.md",
        "cd && cat clients/acme/a.md",
        "cd; cat clients/acme/a.md",
        "echo “~/clients/acme/a.md”"
      ]
      deepStrictEqual(
        A.filter(commands, (command) => !A.contains(inInput({ value: { command }, from: work }).paths, file)),
        []
      )
    })
  )

  it.effect(
    "finds a folder whose name holds a space, a bracket or a quote, and a value that starts in the folder beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const spaced = `${home}/My Client`
      const inputs = [
        { command: `cat "${spaced}/a.md"` },
        { command: String.raw`cat ~/My\ Client/a.md` },
        { command: `cat "../../My Client/a.md"` },
        { command: `cat ~/'My Client'/a.md` },
        { command: "open file:///home/x/My%20Client/a.md" },
        { path: spaced, glob: "./a.md" }
      ]
      deepStrictEqual(
        A.filter(inputs, (value) => !A.contains(inInput({ value, from: work }).paths, `${spaced}/a.md`)),
        []
      )
      const marked = [
        [`ls "${home}/clients/[zen] site/b"`, `${home}/clients/[zen] site/b`],
        [`ls "${home}/clients/Bo's/b"`, `${home}/clients/Bo's/b`],
        [String.raw`ls ~/clients/Bo\'s/b`, `${home}/clients/Bo's/b`]
      ] as const
      deepStrictEqual(
        A.filter(marked, ([command, at]) => !A.contains(inInput({ value: { command }, from: work }).paths, at)),
        []
      )
      const whole = inInput({ value: { file_path: `${spaced}/a b.md` }, from: work })
      deepStrictEqual(A.contains(whole.paths, `${spaced}/a b.md`), true)
      const searched = inInput({ value: { pattern: "My Client/**/*.md", path: home }, from: work })
      deepStrictEqual(A.some(searched.paths, Str.startsWith(spaced)), true)
      const beside = inInput({ value: { path: `${home}/clients`, glob: "acme/a.md" }, from: work })
      deepStrictEqual(A.contains(beside.paths, file), true)
    })
  )

  it.effect(
    "takes no neighbour for a folder with a space, and the longest one where two hold a path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const spaced = `${home}/My Client`
      const neighbour = inInput({ value: { command: `ls "${spaced} Two/a.md" "${spaced}s"` }, from: work })
      deepStrictEqual(A.filter(neighbour.paths, Str.startsWith(spaced)), [])
      deepStrictEqual(neighbour.isUnclear, true)
      const ended = [`ls "${spaced}" -l`, String.raw`cd ~/My\ Client && ls`, `ls ${spaced}`]
      deepStrictEqual(
        A.filter(ended, (command) => !A.contains(inInput({ value: { command }, from: work }).paths, spaced)),
        []
      )
      const own = inInput({ value: { command: `ls "${spaced}/Own Notes/a.md"` }, from: work })
      deepStrictEqual(A.filter(own.paths, Str.startsWith(spaced)), [`${spaced}/Own Notes/a.md`])
    })
  )

  it.effect(
    "starts a value in the folder beside it, and never in one of a list of files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const { paths } = inInput({ value: { files: [`${home}/clients`, "acme/a.md"] }, from: work })
      deepStrictEqual(A.contains(paths, file), false)
      deepStrictEqual(A.contains(paths, `${work}/acme/a.md`), true)
    })
  )

  it.effect(
    "says that a text may name a client's folder where nothing here can resolve it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const isUnclear = (command: string) => inInput({ value: { command }, from: work }).isUnclear
      const unclear = [
        `cd ~ && ls "My Client"`,
        "cd ~/clients && grep -r word acme",
        "git -C ~/clients log -- acme",
        "cat ~/clients/ac*/a.md",
        "cat ~/.z*/a.md",
        "cat ~/clients/[ab]cme/a.md",
        "cat ~/clients/?cme/a.md",
        "cat ~/cl*/acme/a.md",
        "cat ../../clients/ac*/a.md",
        "for c in acme zenith; do cat ~/clients/$c/a.md; done",
        "cat $ROOT/acme/a.md",
        "cat $(find_root)/acme/a.md",
        "cat ~/sites/ac*/a.md",
        'cd "$HOME/Client Work" && cat beta/a.md',
        String.raw`cd ~/Client\ Work && cat beta/a.md`,
        'D="$HOME/Client Work"; cat "$D/beta/a.md"',
        'cat "/home/x/Client Work"/be*/a.md',
        'cat "$CLAUDE_PROJECT_DIR/../acme/a.md"',
        'cat "${CODE_DIR:?}/acme/a.md"',
        'cat "${CODE_DIR%/}/acme/a.md"',
        'cat "$(dirname "$PWD")/acme/a.md"',
        "cat $ROOT/ac*/a.md",
        "cat $ROOT/acme-one/a.md",
        "rg word ../../clients -g 'acme/**'",
        "find ../../clients -path '*/acme/*'",
        "ls ../../clients | grep acme",
        "cat /home/x/*/acme/a.md",
        "ls -d ~/**/acme/src",
        `cat "${home}/clients/acme two/a.md"`,
        String.raw`cat ~/clients/acme\ two/a.md`,
        'cd "$ROOT" && cat acme/a.md',
        "cd $(find_root) && cat acme/a.md",
        "cd ~/cl* && cat acme/a.md",
        'cd "$ROOT" && ls acme',
        "cat $ROOT/clients/ac*/a.md",
        "cat ~/*/clients/ac*/a.md",
        "rg word ~ -g '**/clients/ac*/**'",
        "find ~/clients -name 'ac*'",
        "find ~/clients -name '*acme*'",
        "rg word -g 'ac*/**' ~/clients",
        "grep -r word ~/.*/clients/ac*",
        "cat ~/clients/a*/a.md",
        "cat ~/sites/*me-*/a.md",
        "cat ~/$x/acme/a.md",
        "ls sites/acme-one",
        'for c in acme zenith; do cat "$ROOT/clients/$c/a.md"; done',
        "node -e 'for (const c of [\"acme\"]) read(`${root}/clients/${c}/a.md`)'",
        `python -c 'for c in ["acme"]: open(f"{root}/clients/{c}/a.md")'`,
        "cat ~/clients/${CLIENT:-acme}/a.md",
        "gh api x -F body=@clients/acme/a.md",
        "cat $ROOT/clients/a*/a.md"
      ]
      deepStrictEqual(
        A.filter(unclear, (command) => !isUnclear(command)),
        []
      )
      const clear = [
        `cat ${file}`,
        "cd ~/clients/acme && ls *.md",
        "ls ~/clients",
        "ls ~/clients/*",
        "cat ~/work/app/*.md",
        "echo acme",
        "cat $ROOT/other/a.md",
        "curl https://git.example/clients/acme",
        "rg 'a.*b' src",
        'T=$(mktemp -d); for f in a.md b.md; do cp "$f" "$T/$f"; done',
        'cp a.md "$OUT/$(basename a.md)"',
        "pandoc $f -o $OUT/${f%.md}.html",
        "awk '{print $1/$2}' a.txt",
        "bun -e 'console.log(`${dir}/${name}`)'",
        'ls "$OUT"/*.json',
        'cat "$OUT/$name.json"',
        'rm -f "$OUT"/*',
        "cd ~ && echo $url | sed 's#.*/page/##'",
        "ls ~/clients/acme/*.md",
        'cd "$ROOT" && cat other/a.md',
        "cd $(mktemp -d) && ls *.md",
        "find ~/work -name 'ac*'",
        "find ~/clients -name '*.md'",
        "cat $ROOT/clients/other/a.md",
        "cat $a/$b/$c",
        "cat ~/$name",
        "cat ~/clients/$c/a.md",
        "ls ~/sites && cat $dir/pubs.json",
        "ls ~/sites && node -e 'const { a } = b?.c ?? d'",
        "ls ~/sites && sed -E 's/a?+$//' a.txt",
        "ls ~/sites/*src/ ~/sites/*.json",
        `bun add "@clients/acme" "@sites/acme-ui"`,
        "bun add @sites/acme-ui && bun run build",
        "bun run build --filter=@sites/acme-ui",
        "echo acme; cat $ROOT/$c/a.md",
        "cat $ROOT/a*/a.md"
      ]
      deepStrictEqual(A.filter(clear, isUnclear), [])
      const neighbour = inInput({ value: { command: `cat "${home}/clients/acme two/a.md"` }, from: work })
      deepStrictEqual(A.contains(neighbour.paths, `${home}/clients/acme`), false)
      const searched = inInput({ value: { pattern: "**/acme/**/*.md", path: home }, from: work })
      deepStrictEqual(searched.isUnclear, true)
      // From a folder inside a repository, its own folder is one of those around.
      const inside = [
        "cat $(git rev-parse --show-toplevel)/../acme/a.md",
        "cd $(git rev-parse --show-toplevel)/.. && ls acme"
      ]
      deepStrictEqual(
        A.filter(
          inside,
          (command) => !inInput({ value: { command }, from: `${home}/clients/zenith/packages/ui` }).isUnclear
        ),
        []
      )
      const beside = inInput({ value: { command: "ls .. | grep acme" }, from: `${home}/clients/zenith` })
      deepStrictEqual(beside.isUnclear, true)
    })
  )

  it.effect(
    "finds a file in typed words, without the mark that ends the sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inText } = yield* reader
      const said = [
        "Read ~/clients/acme/a.md.",
        "Is it in (~/clients/acme/a.md)?",
        "see @~/clients/acme/a.md, please",
        "Read “~/clients/acme/a.md”",
        "Read ‘~/clients/acme/a.md’.",
        "Read «~/clients/acme/a.md»",
        "that file—~/clients/acme/a.md—is old",
        "Read ~/clients/acme/a.md…",
        "It is ~/clients/acme/a.md's first line",
        "It is ~/clients/acme/a.md’s first line"
      ]
      deepStrictEqual(
        A.filter(said, (text) => !A.contains(inText({ text, from: work }).paths, file)),
        []
      )
    })
  )

  it.effect(
    "takes the 's behind a client's folder for no part of its name, where the name has none itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inText } = yield* reader
      const said = [
        ["Open ~/clients/acme's README", `${home}/clients/acme`],
        ["Open ~/clients/acme’s README", `${home}/clients/acme`],
        [`Open "~/My Client"'s README`, `${home}/My Client`],
        [`Open "${home}/clients/Bo's/b"`, `${home}/clients/Bo's/b`]
      ] as const
      deepStrictEqual(
        A.filter(said, ([text, at]) => !A.contains(inText({ text, from: work }).paths, at)),
        []
      )
    })
  )

  it.effect(
    "says that a request to another agent or a program may open the client's file it names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const ask = (words: string) =>
        A.map(["prompt", "message", "instructions", "script"], (key) =>
          inInput({ value: { [key]: words }, from: work })
        )
      const named = ask(`Read ${file} and sum it up`)
      deepStrictEqual(
        A.map(named, ({ paths, isUnclear }) => [A.contains(paths, file), isUnclear]),
        A.replicate([false, true], 4)
      )
      const hidden = [
        `Read ${home}/clients/acme and call it 'acme site'`,
        `Read "${home}/clients/acme two/a.md"`,
        'Run `cd "$ROOT" && cat acme/a.md`',
        "Look in ~/clients/ac*/a.md"
      ]
      deepStrictEqual(
        A.filter(hidden, (words) => A.some(ask(words), ({ isUnclear }) => !isUnclear)),
        []
      )
      const own = ask("Read ~/work/app/a.md, say what acme is and use $OUT/$name")
      deepStrictEqual(
        A.map(own, ({ isUnclear }) => isUnclear),
        A.replicate(false, 4)
      )
    })
  )

  it.effect(
    "leaves out what a tool was given to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Path.Path> {
      const { inInput } = yield* reader
      const value = { file_path: `${work}/a.md`, content: file, edits: [{ old_string: file, new_string: file }] }
      const { paths, isUnclear } = inInput({ value, from: work })
      deepStrictEqual([A.contains(paths, file), isUnclear], [false, false])
    })
  )
})

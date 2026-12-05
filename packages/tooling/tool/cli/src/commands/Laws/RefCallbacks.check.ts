/**
 * A `ref` on an element is a DOM ref or a callback that stays the same across draws: never a function written in
 * the element, a call, or a function made inside the component. React calls a ref callback again whenever it is
 * given a new function, so one made on each draw runs after every draw: an effect with no dependency list under
 * another name, which the atoms lint cannot see because no import gives it away. The function handed to
 * `useAtomSubscribe` is held to the same: a new one on each draw unsubscribes and subscribes after every draw.
 *
 * **Details**
 *
 * Each screen is read from its syntax tree, and a name is judged by where the file binds it. What passes: a name the
 * file binds at its top level or imports and no function sets again or writes into; what a hook holds (`useRef(null)`,
 * a member of what `useAtomValue` gave, through a namespace import too); a member of either; an element of a list that
 * is itself steady. A hook is a `use…` name imported from react, react-dom, the Effect React atom package, or a module the
 * repository names as one of hooks by its exact path (an export of a package whose file is a `*.hook.ts` or sits in
 * its `src/hooks`, as the vendored kit's do; a `*.hook.ts` file imported by its path): a function merely named `use…`,
 * or one from a module that only sits in a `hooks` or `components` folder, is judged by what it returns.
 * What is refused: a function written where it is handed over; a call (a function returned from a call, `.bind`, a
 * `use…` helper that is not a hook); a choice by a condition (a ref switched on and off is an effect on that
 * condition); a name bound inside a function to a function (typed, generic, `var` and declared ones too), an object,
 * a call that is not a hook's, or taken out of one; a module `let` a function sets again (it holds what the last draw
 * gave it); a module record a function writes into (`refs[id] ??= …`, `Object.assign(refs, { [id]: fn })` under any
 * name for `Object.assign`, or through another name for the record, `const r = refs`, `r = refs`, `refs ?? {}`: a
 * cache by hand, holding what a draw made), under any of its names, and only where the write reaches (a write into
 * `big.a` refuses `big.a`'s refs and `big`'s, never `big.b`'s); the
 * `.current` of what a hook holds (`useRef(fn).current`: useRef is for a DOM node, and `.current` is what it held when
 * the draw read it); a value followed more than eight names deep (nothing there was shown steady); and an element of
 * a list (`rows.map((row) => <li ref={row.measure} />)`) made in the draw. A prop handed
 * to a ref, at any depth (`ref={props.measure}`, `ref={props.on.measure}`), is the caller's to keep steady: every
 * attribute of that name, in every screen, is judged the same way, and so is a list a prop hands in.
 * A file whose names lead into each other past the steps its length allows, one nested too deep, one too large, or
 * one the parser reads with errors (`internal/budget.ts`) is refused as a whole, once, at the line being read, in
 * words that say which: never read without end, never passed in silence.
 *
 * **Gotchas**
 *
 * What it does not see: a ref among spread props (`{...first}`); a steady callback on an element whose `key` changes
 * (React makes the element anew, and calls the callback, whenever the key does: an effect on the key); a hook that
 * hands back a new function on each draw; and a prop's name shared by two unrelated components, which is judged as
 * one. The vendored kit is read like our own screens; the scratchpad
 * (`scratchpad/`) is left out by name: an experiment's
 * screen is tried there under the type-checker only, and this law applies to it when it graduates into a package.
 * "Every file git would commit" is git's answer to give, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine, readLines } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Unread } from "./internal/budget.ts"
import type { Handed } from "./internal/refCallbacksCode.ts"
import { ScreenRefs, Verdict, readScreen } from "./internal/refCallbacksCode.ts"

/**
 * Our own screens and the vendored kit: every .tsx git would commit, the agents' skills left out, and the scratchpad:
 * an experiment's screen is held to this when it graduates into a package, not while it is tried.
 */
const screens = ["--", "*.tsx", ":!.agents", `:!${scratchpadFolder}`]

/**
 * Every ref is steady across draws, or a refusal and each place one is not
 *
 * **Details**
 *
 * What `laws ref-callbacks` finds: nothing, or a refusal and each `ref` that is not steady, with why.
 *
 * @category models
 */
export const RefCallbacksFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    why: S.String.pipe(S.annotateKey({ description: "What the ref is given, in words" }))
  }
}).pipe(
  $I.annotate("RefCallbacksFinding", {
    description: "Every ref is steady across draws, or a refusal and each place one is not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    refCallbacksSentence: schema.match({
      Clean: () => out("refs:check OK  every ref is a DOM ref or a callback that stays the same across draws"),
      Refused: () =>
        err(
          "refs:check FAIL  a ref callback made on each draw runs after every draw. Use a module-level function, a function an atom holds, or useAtomSubscribe:"
        ),
      Unlisted: ({ why }) => err(`git could not list the screens, so none was checked: ${why}`),
      At: ({ place, why }) => err(`${place}  ${why}`)
    })
  }))
)

export type RefCallbacksFinding = typeof RefCallbacksFinding.Type

export declare namespace RefCallbacksFinding {
  /**
   * Narrows `RefCallbacksFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<RefCallbacksFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `RefCallbacksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `RefCallbacksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `RefCallbacksFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<RefCallbacksFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `RefCallbacksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `RefCallbacksFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `RefCallbacksFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<RefCallbacksFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `RefCallbacksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `RefCallbacksFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `RefCallbacksFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<RefCallbacksFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `RefCallbacksFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `RefCallbacksFinding` in its serialized form, with `place`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `RefCallbacksFinding` schema.
   *
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | Unlisted.Encoded | At.Encoded
}

/**
 * A `package.json` export's target that is a hook module: a `.hook.ts(x)` file, or one under `src/hooks/`.
 *
 * @category schemas
 */
const HookTarget = S.String.check(S.isPattern(/\.hook\.tsx?$|^\.\/src\/hooks\//)).pipe(
  $I.annotate("HookTarget", { description: "A package export's target that is a hook module" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** Whether an export's target, of any shape, is a hook module. */

/**
 * The modules of the repository whose `use…` exports are hooks, each by the specifier a screen imports it by:
 * an export of a package whose file is a `*.hook.ts` (an exact key, or a pattern key such as `@inventory/review/*.hook`,
 * which `isHookModule` matches by its start and end) or sits in the package's
 * `src/hooks` folder, where the vendored kit keeps its hooks (`@inventory/ui/hooks/use-data-table`). Nothing else is
 * taken for a hook because of where it lives or what it is named.
 *
 * **Example** (Mapping a published UI hook to its import name)
 *
 * ```ts
 * import * as O from "effect/Option"
import { Manifest } from "../../Repo.schema.ts"
 * import { hookModulesOf } from "./RefCallbacks.check.ts"
 *
 * const manifest = Manifest.make({ name: O.some("@inventory/ui"), exports: { "./hooks/use-mobile": "./src/hooks/use-mobile.ts" } })
 * hookModulesOf([{ manifest }]) // => ["@inventory/ui/hooks/use-mobile"]
 * ```
 *
 * @category getters
 */
export const hookModulesOf = (workspaces: ReadonlyArray<Pick<Workspace, "manifest">>): ReadonlyArray<string> =>
  A.flatMap(workspaces, ({ manifest }) =>
    A.flatMap(R.toEntries(manifest.exports), ([entry, target]) =>
      HookTarget.is(target) && O.isSome(manifest.name)
        ? [entry === "." ? manifest.name.value : `${manifest.name.value}/${Str.slice(2)(entry)}`]
        : []
    )
  )

/**
 * Reads every screen of our own from the repository's root.
 *
 * @category programs
 */
export const refCallbacks = Effect.fn("RefCallbacks.refCallbacks")(function* (): Effect.fn.Return<
  ReadonlyArray<RefCallbacksFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", ["ls-files", "--cached", "--others", "--exclude-standard", ...screens])
  // A list git could not give is not an empty list: nothing was checked, and the law says so.
  if (listed.code !== 0) {
    const why = yield* readLine(listed.stderr)
    return A.make<[RefCallbacksFinding, RefCallbacksFinding]>(
      RefCallbacksFinding.cases.Refused.make({}),
      RefCallbacksFinding.cases.Unlisted.make({ why })
    )
  }
  const lines = yield* readLines(listed.stdout)
  const files = yield* Effect.filter(lines, (file) => repo.exists(repo.join(repo.root, file)), { concurrency: 1 })
  const workspaces = yield* repo.workspaces
  const hookModules = hookModulesOf(workspaces)
  const scanned = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) => ({
        file,
        screen: readScreen({ file, source, hookModules })
      })),
    { concurrency: 1 }
  )
  const at: {
    (handed: Handed, why: string): (file: string) => RefCallbacksFinding
    (file: string, handed: Handed, why: string): RefCallbacksFinding
  } = dual(3, (file: string, handed: Handed, why: string): RefCallbacksFinding =>
    RefCallbacksFinding.cases.At.make({ place: `${file}:${handed.line}`, why })
  )
  // A screen the law did not read is refused once, where it stopped, in words that say why.
  const unread = A.flatMap(scanned, ({ file, screen }) =>
    ScreenRefs.guards.Stopped(screen)
      ? [
          RefCallbacksFinding.cases.At.make({
            place: `${file}:${screen.line}`,
            why: Unread.unreadSentence(screen.unread)
          })
        ]
      : []
  )
  // The screens it read, each with its refs and its other attributes.
  const read = A.flatMap(scanned, ({ file, screen }) =>
    ScreenRefs.guards.Read(screen) ? [{ file, refs: screen.refs, attributes: screen.attributes }] : []
  )
  const direct = A.flatMap(read, (screen) =>
    A.flatMap(screen.refs, (handed) =>
      Verdict.guards.Refused(handed.verdict) ? [at(screen.file, handed, `${handed.as}: ${handed.verdict.why}`)] : []
    )
  )
  // A prop handed to a ref is steady only if every caller hands it something steady: the names of such props, those
  // handed on under another name too, until no new name turns up.
  const handedDown = (names: HashSet.HashSet<string>): HashSet.HashSet<string> => {
    const more = A.flatMap(read, (screen) =>
      A.flatMap(screen.attributes, (handed) =>
        Verdict.guards.Prop(handed.verdict) && HashSet.has(names, handed.as) && !HashSet.has(names, handed.verdict.name)
          ? [handed.verdict.name]
          : []
      )
    )
    return A.isArrayNonEmpty(more) ? names.pipe(HashSet.union(HashSet.fromIterable(more)), handedDown) : names
  }
  const carried = handedDown(
    HashSet.fromIterable(
      A.flatMap(read, (screen) =>
        A.flatMap(screen.refs, (handed) => (Verdict.guards.Prop(handed.verdict) ? [handed.verdict.name] : []))
      )
    )
  )
  const through = A.flatMap(read, (screen) =>
    A.flatMap(screen.attributes, (handed) =>
      Verdict.guards.Refused(handed.verdict) && HashSet.has(carried, handed.as)
        ? [at(screen.file, handed, `${handed.as} is handed down to a ref: ${handed.verdict.why}`)]
        : []
    )
  )
  const found = A.appendAll(A.appendAll(unread, direct), through)
  return A.isArrayNonEmpty(found)
    ? A.prepend<RefCallbacksFinding, RefCallbacksFinding>(found, RefCallbacksFinding.cases.Refused.make({}))
    : A.of<RefCallbacksFinding>(RefCallbacksFinding.cases.Clean.make({}))
})

/**
 * Describe a kit part with semantic style keys. Renderers supply their own bindings for those keys.
 * Each independently selectable dimension has its own ordered states, with the default first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

const resolve = (tokens: ReadonlyArray<string>, bindings: Readonly<Record<string, string>>) =>
  pipe(
    tokens,
    A.map((token) => R.get(bindings, token).pipe(O.getOrThrow)),
    A.join(" ")
  )

/**
 * Describe the treatments a component offers for one choice, such as its size or emphasis.
 *
 * **Details**
 *
 * The public prop keeps its existing spelling. The description names each state in PascalCase and
 * refers to a token scoped to this component and choice. A renderer binds only the tokens it knows.
 *
 * @category constructors
 */
export const kitChoice =
  (name: string) =>
  <const Key extends string>(options: readonly [Key, ...ReadonlyArray<Key>]) => {
    const prefix = Str.kebabCase(name)
    const token = (key: Key) => `${prefix}-${Str.kebabCase(key)}`
    const description = ComponentDescription.make({
      name,
      tokens: [],
      states: A.map(options, (key) => [Str.pascalCase(key), [token(key)]] as const),
      words: [],
      accessibility: ComponentDescription.accessibility.Native.make({})
    })
    const bind = (styles: Readonly<Record<Key, string>>) => {
      const bindings = pipe(
        options,
        A.map((key) => [token(key), styles[key]] as const),
        R.fromEntries
      )
      return R.map(styles, (_, key) =>
        ComponentDescription.tokensFor(Str.pascalCase(key))(description).pipe(
          O.map((tokens) => resolve(tokens, bindings)),
          O.getOrThrow
        )
      )
    }
    const initial = A.findFirst(options, (key) => Str.pascalCase(key) === description.states[0][0]).pipe(O.getOrThrow)
    return { description, initial, bind }
  }

type Treatments = Readonly<Record<string, string>> & { readonly Base: string }

const partWith =
  (name: string) =>
  (accessibility: ComponentDescription["accessibility"], words: ComponentDescription["words"]) =>
  (styles: Treatments) => {
    const prefix = Str.kebabCase(name)
    const entries = R.toEntries(styles)
    const key = (state: string) => `${prefix}-${Str.kebabCase(state)}`
    const overlays = A.filter(entries, ([state]) => state !== "Base")
    const description = ComponentDescription.make({
      name,
      tokens: [key("Base")],
      states: [["Rest", []], ...A.map(overlays, ([state]) => [state, [key(state)]] as const)],
      words,
      accessibility
    })
    const theme = pipe(
      entries,
      A.map(([state, value]) => [key(state), value] as const),
      R.fromEntries
    )
    const layers = A.appendAll(
      description.tokens,
      A.flatMap(description.states, ([, tokens]) => tokens)
    )
    const className = resolve(layers, theme)
    return { description, className }
  }

/**
 * Bind a part's base and conditional tokens to theme utilities. The primitive supplies its own semantics.
 *
 * **Details**
 *
 * A host with state selectors installs the treatments in declaration order. The shared description
 * retains only the token keys, so another host can select the same states without parsing CSS.
 *
 * @category constructors
 */
export const kitPart = (name: string) => partWith(name)(ComponentDescription.accessibility.Native.make({}), [])

/**
 * Give a control a name when its content alone would not identify it.
 *
 * @category constructors
 */
export const namedPart = (name: string) => (label: string) => (styles: Treatments) => {
  const naming = ComponentDescription.accessibility.Named.make({ slot: "Label" })
  const part = partWith(name)(naming, [["Label", label]])(styles)
  return { ...part, label: ComponentDescription.accessibleName(part.description).pipe(O.getOrThrow) }
}

/**
 * Supply the visible phrase that identifies a part.
 *
 * @category constructors
 */
export const contentPart = (name: string) => (text: string) => (styles: Treatments) => {
  const part = partWith(name)(ComponentDescription.accessibility.Content.make({}), [["Text", text]])(styles)
  return { ...part, text: part.description.words[0]?.[1] }
}

const decorative = S.is(ComponentDescription.accessibility.Decorative)

/**
 * Hide a redundant symbol from assistive technology.
 *
 * @category constructors
 */
export const decorativePart = (name: string) => (styles: Treatments) => {
  const part = partWith(name)(ComponentDescription.accessibility.Decorative.make({}), [])(styles)
  return { ...part, hidden: decorative(part.description.accessibility) }
}

/**
 * Name an action whose appearance comes from another kit part.
 *
 * @category constructors
 */
export const namedAction = (name: string) => (label: string) => {
  const description = ComponentDescription.make({
    name,
    tokens: [],
    states: [["Rest", []]],
    words: [["Label", label]],
    accessibility: ComponentDescription.accessibility.Named.make({ slot: "Label" })
  })
  return { description, label: ComponentDescription.accessibleName(description).pipe(O.getOrThrow) }
}

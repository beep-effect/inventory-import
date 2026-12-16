/**
 * Describe a kit part with semantic style keys. Renderers supply their own bindings for those keys.
 * Each independently selectable dimension has its own ordered states, with the default first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

const resolve = (bindings: R.ReadonlyRecord<string, string>) => (tokens: ReadonlyArray<string>) =>
  pipe(
    tokens,
    A.map((token) => {
      const value = bindings[token]
      S.asserts(S.String, value)
      return value
    }),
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
      const treatments = pipe(
        description.states,
        A.map(([state, tokens]) => [state, resolve(bindings)(tokens)] as const),
        R.fromEntries
      )
      return R.map(styles, (_, key) => {
        const treatment = treatments[Str.pascalCase(key)]
        S.asserts(S.String, treatment)
        return treatment
      })
    }
    const initial = options[0]
    return { description, initial, bind }
  }

type Treatments = R.ReadonlyRecord<string, string> & { readonly Base: string }

const partWith =
  (name: string) =>
  (accessibility: ComponentDescription["accessibility"], words: ComponentDescription["words"]) =>
  (styles: R.ReadonlyRecord<string, string>) => {
    const prefix = Str.kebabCase(name)
    const entries = R.toEntries(styles)
    const key = (state: string) => `${prefix}-${Str.kebabCase(state)}`
    const overlays = A.filter(entries, ([state]) => state !== "Base")
    const description = ComponentDescription.make({
      name,
      tokens: R.has(styles, "Base") ? [key("Base")] : [],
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
    const className = resolve(theme)(layers)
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
export const kitPart = (name: string) => (styles: Treatments) =>
  partWith(name)(ComponentDescription.accessibility.Native.make({}), [])(styles)

const named = (name: string) => (label: string) => (styles: R.ReadonlyRecord<string, string>) => {
  const part = partWith(name)(ComponentDescription.accessibility.Named.make({ slot: "Label" }), [["Label", label]])(
    styles
  )
  const phrase = part.description.words[0]?.[1]
  S.asserts(S.NonEmptyString, phrase)
  return { ...part, label: phrase }
}

/**
 * Give a control a name when its content alone would not identify it.
 *
 * @category constructors
 */
export const namedPart = (name: string) => (label: string) => (styles: Treatments) => named(name)(label)(styles)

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
export const namedAction = (name: string) => (label: string) => named(name)(label)({})

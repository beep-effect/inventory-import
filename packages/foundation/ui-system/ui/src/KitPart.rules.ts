/**
 * Describe a kit part with semantic style keys. Renderers supply their own bindings for those keys.
 * Each independently selectable dimension has its own ordered states, with the default first.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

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
      const bindings = R.fromEntries(A.map(options, (key) => [token(key), styles[key]] as const))
      const treatments = R.fromEntries(
        A.map(description.states, ([state, tokens]) => [state, A.map(tokens, (key) => bindings[key])] as const)
      )
      return R.map(styles, (_, key) => treatments[Str.pascalCase(key)])
    }
    return { description, initial: options[0], bind }
  }

/**
 * The text of the generated operations module: the shape of every wrapped manager, and the one function that builds
 * each operation over the runner the service gives it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import { importsText } from "./renderModels.ts"
import { keyText, literalText } from "./sdkSchema.ts"
import type { ManagerMethod } from "./sdkSurface.ts"

/** One manager and its methods, in order. */
interface ManagerGroup {
  readonly managerName: string
  readonly methods: ReadonlyArray<ManagerMethod>
}

const groupsOf = (methods: ReadonlyArray<ManagerMethod>): ReadonlyArray<ManagerGroup> => {
  const byManager = A.groupBy(methods, (method) => method.managerName)
  return A.map(A.sort(R.keys(byManager), Order.String), (managerName): ManagerGroup => ({
    managerName,
    methods: O.match(R.get(byManager, managerName), { onNone: A.empty<ManagerMethod>, onSome: A.fromIterable })
  }))
}

const shapeText = (group: ManagerGroup): string =>
  `  readonly ${keyText(group.managerName)}: {\n${A.join(
    A.map(
      group.methods,
      (method) =>
        `    readonly ${keyText(method.methodName)}: (payload: ${method.payloadName}.Encoded) => Effect.Effect<${method.successName}, BoxError>`
    ),
    "\n"
  )}\n  }`

const operationText = (method: ManagerMethod): string =>
  `    ${keyText(method.methodName)}: (payload) =>
      run({
        method: ${literalText(method.fullMethodName)},
        payloadSchema: ${method.payloadName},
        successSchema: ${method.successName},
        payload,
        parameters: [${A.join(
          A.map(method.parameters, (parameter) => literalText(parameter.name)),
          ", "
        )}]
      })`

const managerText = (group: ManagerGroup): string =>
  `  ${keyText(group.managerName)}: {\n${A.join(A.map(group.methods, operationText), ",\n")}\n  }`

/**
 * The text of the generated operations module, importing each payload and answer from the models module it is
 * declared in.
 *
 * @category formatting
 */
export const operationsText = (generated: {
  readonly methods: ReadonlyArray<ManagerMethod>
  readonly modules: HashMap.HashMap<string, string>
}): string => {
  const groups = groupsOf(generated.methods)
  const types = importsText({ names: ["BoxMethodName"], modules: generated.modules, from: "./", kind: "import type" })
  const values = importsText({
    names: A.flatMap(generated.methods, (method) => [method.payloadName, method.successName]),
    modules: generated.modules,
    from: "./",
    kind: "import"
  })
  return `/**
 * The generated operations of the driver: the shape of every wrapped manager of box-node-sdk, and the function that
 * builds each operation over one runner.
 *
 * **Details**
 *
 * Generated from the installed box-node-sdk by the package's \`generate\` command: run the command again rather than
 * editing this module. An operation takes its payload as it is encoded, and the runner decodes it, calls the SDK with
 * the payload's fields in the order of the method's parameters, and decodes the answer.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import type { BoxError } from "../Box.errors.ts"
${types}
${values}

/**
 * One call of a generated operation, as the runner receives it.
 *
 * **Details**
 *
 * \`parameters\` names the payload's fields in the order the SDK method takes them; a field named
 * \`cancellationToken\` or \`optionalsInput\` is where the runner adds its own cancellation.
 *
 * @category models
 */
export interface BoxSdkCall<Success> {
  /** The SDK operation, as its manager and method. */
  readonly method: BoxMethodName
  /** The schema the payload is decoded with before the call. */
  readonly payloadSchema: S.ConstraintDecoder<object>
  /** The schema the SDK's answer is decoded with. */
  readonly successSchema: S.ConstraintDecoder<Success>
  /** The payload as the caller gave it. */
  readonly payload: unknown
  /** The payload's fields, in the order of the SDK method's parameters. */
  readonly parameters: ReadonlyArray<string>
}

/**
 * The runner every generated operation goes through: it decodes the payload, calls the SDK and decodes the answer.
 *
 * @category models
 */
export type BoxRunSdkCall = <Success>(call: BoxSdkCall<Success>) => Effect.Effect<Success, BoxError>

/**
 * The generated operations of each wrapped manager, by manager and method.
 *
 * @category models
 */
export interface BoxGeneratedOperations {
${A.join(A.map(groups, shapeText), "\n")}
}

/**
 * Builds every generated operation over one runner.
 *
 * @category constructors
 */
export const makeGeneratedOperations = (run: BoxRunSdkCall): BoxGeneratedOperations => ({
${A.join(A.map(groups, managerText), ",\n")}
})
`
}

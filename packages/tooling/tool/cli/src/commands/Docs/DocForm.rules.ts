/**
 * Whether a value is a schema, a function or neither, read from what makes it.
 *
 * **Details**
 *
 * - The compiler can work out the type of any value, but for a program's layers, commands and handlers that takes it
 *   seconds each. The function that makes the value has declared what it returns, and that is enough to tell the form:
 *   `Layer.mergeAll(…)` returns a layer whatever it is given.
 * - A `pipe` is read from its last step that does not return the value it was given. A step typed
 *   `<A>(self: A) => A` returns that very value, so the step before it is read.
 * - Where the declaration leaves the form open, as a function that returns its own type parameter does, or where a
 *   function's overloads return different forms, the type of the value is worked out in full.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { ts } from "ts-morph"

import type { DocForm } from "@beep/doc-model/DocModel.schema"

/**
 * The forms a value can have by its type.
 *
 * @category models
 */
export type ValueForm = Extract<DocForm.Encoded, "Schema" | "Function" | "Constant">

// What a step of a pipe makes: a form, or `Same` for a value of the form it was given.
type StepForm = ValueForm | "Same"

// An expression without what leaves its type alone. An `as`, a `!` and written type arguments are not among them.
const bare = (expression: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(expression) || ts.isSatisfiesExpression(expression)
    ? bare(expression.expression)
    : expression

/**
 * Whether a type is a schema's: it holds the members every schema of Effect holds.
 *
 * @category predicates
 */
export const isSchemaType = (type: ts.Type): boolean =>
  A.every(["ast", "Rebuild", "DecodingServices", "EncodingServices"], (name) => type.getProperty(name) !== undefined)

/**
 * The form of a value whose type is known.
 *
 * @category getters
 */
export const formOfType = (type: ts.Type): ValueForm => {
  if (isSchemaType(type)) return "Schema"
  return A.isReadonlyArrayNonEmpty(type.getCallSignatures()) ? "Function" : "Constant"
}

const isObject = (type: ts.Type): type is ts.ObjectType => (type.flags & ts.TypeFlags.Object) !== 0

const openFlags =
  ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never | ts.TypeFlags.Union | ts.TypeFlags.Instantiable

// Whether what a function is called with can still change the form of the type it declares.
const isOpen = (type: ts.Type): boolean =>
  type.isIntersection()
    ? A.some(type.types, isOpen)
    : (type.flags & openFlags) !== 0 || (isObject(type) && (type.objectFlags & ts.ObjectFlags.Mapped) !== 0)

// A type that has a schema's members keeps them whatever the rest of it becomes.
const declaredForm = (type: ts.Type): O.Option<ValueForm> =>
  O.liftPredicate(formOfType(type), (form) => form === "Schema" || !isOpen(type))

// The one form every reading gives.
const agreed = <Form extends StepForm>(readings: ReadonlyArray<O.Option<Form>>): O.Option<Form> =>
  O.all(readings).pipe(
    O.map((forms) => A.dedupe(forms)),
    O.filter((forms) => A.length(forms) === 1),
    O.flatMap((forms) => A.head(forms))
  )

const isRest = (parameter: ts.ParameterDeclaration): boolean => parameter.dotDotDotToken !== undefined

// A parameter of type `void` can be left out, as the compiler lets it be.
const isRequired = (parameter: ts.ParameterDeclaration): boolean =>
  !isRest(parameter) &&
  parameter.questionToken === undefined &&
  parameter.initializer === undefined &&
  parameter.type?.kind !== ts.SyntaxKind.VoidKeyword

// Whether a signature can be called with so many arguments.
const takes =
  (count: number) =>
  ({ parameters }: ts.Signature): boolean => {
    const written = A.flatMap(parameters, ({ declarations }) => A.filter(declarations ?? [], ts.isParameter))
    return (
      count >= A.length(A.filter(written, isRequired)) && (count <= A.length(parameters) || A.some(written, isRest))
    )
  }

const signaturesTaking =
  (count: number) =>
  (type: ts.Type): ReadonlyArray<ts.Signature> =>
    A.filter(type.getCallSignatures(), takes(count))

// What the function a call names declares to return. A spread stands for any number of arguments, so nothing says which
// overload it calls.
const declaredReturns =
  (checker: ts.TypeChecker) =>
  (call: ts.CallExpression): ReadonlyArray<ts.Type> =>
    A.some(call.arguments, ts.isSpreadElement)
      ? []
      : A.map(signaturesTaking(A.length(call.arguments))(checker.getTypeAtLocation(call.expression)), (signature) =>
          signature.getReturnType()
        )

// Whether a step returns exactly what it is given: its parameter and its result are one type parameter of its own. With
// any other type the result can be a wider one, which is another form.
const returnsSame =
  (checker: ts.TypeChecker) =>
  (signature: ts.Signature): boolean => {
    const returned = signature.getReturnType()
    return (
      A.some(signature.typeParameters ?? [], (own) => own === returned) &&
      A.head(signature.parameters).pipe(
        O.map((parameter) => checker.getTypeOfSymbol(parameter)),
        O.contains(returned)
      )
    )
  }

const stepForm =
  (checker: ts.TypeChecker) =>
  (step: ts.Expression): O.Option<StepForm> => {
    const node = bare(step)
    const functions = ts.isCallExpression(node)
      ? declaredReturns(checker)(node)
      : ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)
        ? [checker.getTypeAtLocation(node)]
        : []
    return agreed(
      A.map(A.flatMap(functions, signaturesTaking(1)), (signature): O.Option<StepForm> =>
        returnsSame(checker)(signature) ? O.some("Same") : declaredForm(signature.getReturnType())
      )
    )
  }

// Whether a property is a value's own `pipe`, and not the function of that name in a module imported whole.
const isPipeMethod =
  (checker: ts.TypeChecker) =>
  ({ expression, name }: ts.PropertyAccessExpression): boolean =>
    name.text === "pipe" &&
    !(
      ts.isIdentifier(expression) &&
      A.some(checker.getSymbolAtLocation(expression)?.declarations ?? [], ts.isNamespaceImport)
    )

/**
 * The form of the value an expression makes, where the way it is written and the functions it calls decide it.
 *
 * @category getters
 */
export const madeForm =
  (checker: ts.TypeChecker) =>
  (expression: ts.Expression): O.Option<ValueForm> => {
    const node = bare(expression)
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return O.some("Function")
    // Two functions can differ so much that a value that is either cannot be called.
    if (ts.isConditionalExpression(node))
      return agreed(A.map([node.whenTrue, node.whenFalse], madeForm(checker))).pipe(
        O.filter((form) => form !== "Function")
      )
    if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node))
      return O.some(formOfType(checker.getTypeAtLocation(node)))
    if (!ts.isCallExpression(node)) return O.none()
    const callee = bare(node.expression)
    if (!ts.isPropertyAccessExpression(callee) || !isPipeMethod(checker)(callee))
      return agreed(A.map(declaredReturns(checker)(node), declaredForm))
    return A.findLast(A.map(node.arguments, stepForm(checker)), (made) => !O.contains(made, "Same")).pipe(
      O.match({
        onNone: () => madeForm(checker)(callee.expression),
        onSome: O.filter((made) => made !== "Same")
      })
    )
  }

import * as Cause from "effect/Cause"
import { dual } from "effect/Function"

import type { InvalidSpdxExpressionError } from "@beep/spdx/License"

type Failure = Cause.Cause<InvalidSpdxExpressionError>

export const typedFailurePreservingTraceAnnotations: {
  (failure: InvalidSpdxExpressionError): (cause: Failure) => Failure
  (cause: Failure, failure: InvalidSpdxExpressionError): Failure
} = dual(2, (cause: Failure, failure: InvalidSpdxExpressionError): Failure =>
  failure.pipe(Cause.fail, Cause.annotate(Cause.annotations(cause)))
)

import * as Cause from "effect/Cause"
import { dual } from "effect/Function"

import type { InvalidSpdxExpressionError } from "@beep/spdx/License"

type Failure = Cause.Cause<InvalidSpdxExpressionError>

export const typedFailurePreservingTraceAnnotations: {
  (error: InvalidSpdxExpressionError, cause: Failure): Failure
  (cause: Failure): (error: InvalidSpdxExpressionError) => Failure
} = dual(2, (error: InvalidSpdxExpressionError, cause: Failure): Failure =>
  error.pipe(Cause.fail, Cause.annotate(Cause.annotations(cause)))
)

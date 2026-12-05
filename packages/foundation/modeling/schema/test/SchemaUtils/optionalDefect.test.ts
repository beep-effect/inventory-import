// Vendored from beep-effect a184c5ba4bb8:packages/foundation/modeling/schema/test/SchemaUtils/optionalDefect.test.ts (MIT, see LICENSE). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
import { optionalDefect } from "@beep/schema/SchemaUtils/optionalDefect";
import { assert, it } from "@effect/vitest";
import * as O from "effect/Option";
import * as S from "effect/Schema";

const Failure = S.Struct({ code: S.String, cause: optionalDefect("Underlying transport failure.") });

it("retains the exact supplied diagnostic object", () => {
  const original = new Error("first transport");
  const failure = Failure.make({ code: "unavailable", cause: O.some(original) });
  assert.strictEqual(O.getOrThrow(failure.cause), original);
});

// Vendored from beep-effect aad74bf165be:packages/foundation/modeling/schema/test/SchemaUtils/defectDiagnostics.test.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
import { defectDiagnostics, optionalDefectMessage } from "@beep/schema/SchemaUtils/defectDiagnostics";
import { optionalDefect } from "@beep/schema/SchemaUtils/optionalDefect";
import { describe, expect, it } from "@effect/vitest";
import { assertNone, assertSome } from "@effect/vitest/utils";
import * as S from "effect/Schema";
import * as Struct from "effect/Struct";

const Failure = S.Struct({
  operation: S.String,
  cause: optionalDefect("Underlying failure."),
  message: optionalDefectMessage("Message of the underlying failure."),
});

describe("defectDiagnostics", () => {
  it("keeps an Error as the cause and extracts its message", () => {
    const original = new Error("disk full");
    const diagnostics = defectDiagnostics(original);

    assertSome(diagnostics.cause, original);
    assertSome(diagnostics.message, "disk full");
  });

  it("keeps a non-Error cause without a message", () => {
    const diagnostics = defectDiagnostics("plain failure");

    assertSome(diagnostics.cause, "plain failure");
    assertNone(diagnostics.message);
  });

  it("drops an empty Error message", () => {
    assertNone(defectDiagnostics(new Error("")).message);
  });

  it("reports nothing when no cause was supplied", () => {
    const diagnostics = defectDiagnostics(undefined);

    assertNone(diagnostics.cause);
    assertNone(diagnostics.message);
  });

  it("fills an error struct built from the paired fields", () => {
    const failure = Failure.make(Struct.assign({ operation: "write" }, defectDiagnostics(new Error("boom"))));
    assertSome(failure.message, "boom");

    const bare = Failure.make({ operation: "write" });
    assertNone(bare.cause);
    assertNone(bare.message);
    expect(bare.operation).toBe("write");
  });
});

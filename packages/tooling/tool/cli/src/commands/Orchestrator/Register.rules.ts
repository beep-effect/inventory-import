/**
 * The rules of the orchestrator's register, pure over the record and the instant: what adding, retiring and converting
 * a unit no pull request names writes or refuses, and what listing the register says.
 *
 * **Details**
 *
 * Must not break: only the current generation's holder writes the register, and any other session is refused naming
 * who holds the role (`NotHolder`), as every other write is. A unit's first row carries its orphan plan, and two rows
 * never share a name. The register is part of the record, so a handover and a lapsed claim carry it forward whole.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Ask } from "./Role.rules.ts"
import { heldByMe } from "./Role.rules.ts"
import type {
  MachineName,
  RegisterAddress,
  RegisterKind,
  RegisterState,
  RegisterText,
  RegisterUnitId
} from "./Role.schema.ts"
import { RegisterUnit, RoleFinding, RoleRecord } from "./Role.schema.ts"

/**
 * A unit as `register add` names it: every field of its row but its last contact, which is the instant of the write.
 * Its orphan plan may be missing here, so that the rule, not the command line, refuses a first row without one.
 *
 * @category models
 */
export type UnitDraft = {
  readonly id: RegisterUnitId
  readonly kind: RegisterKind
  readonly address: RegisterAddress
  readonly machine: MachineName
  readonly owns: RegisterText
  readonly state: RegisterState
  readonly waitsOn: O.Option<RegisterText>
  readonly orphanPlan: O.Option<RegisterText>
}

/**
 * What `register convert` changes of a unit, each part kept as it was when not given: where it is reached (its kind,
 * address and machine), where it stands, what it waits on, and its orphan plan.
 *
 * @category models
 */
export type UnitChange = {
  readonly id: RegisterUnitId
  readonly kind: O.Option<RegisterKind>
  readonly address: O.Option<RegisterAddress>
  readonly machine: O.Option<MachineName>
  readonly state: O.Option<RegisterState>
  readonly waitsOn: O.Option<RegisterText>
  readonly orphanPlan: O.Option<RegisterText>
}

/** The record with its register replaced, everything else as it was. */
const withRegister = (change: {
  readonly record: RoleRecord
  readonly register: ReadonlyArray<RegisterUnit>
}): RoleRecord => RoleRecord.make(Struct.assign(change.record, { register: change.register }))

/**
 * What adding a unit writes, or why it is refused: only the holder adds, a name already in the register is refused,
 * and so is a first row without an orphan plan. The unit's last contact is the instant of the write.
 *
 * @category combinators
 */
export const addUnit = (ask: Ask & { readonly unit: UnitDraft }): Result.Result<RoleRecord, RoleFinding> =>
  Result.flatMap(heldByMe(ask), (record): Result.Result<RoleRecord, RoleFinding> => {
    if (A.some(record.register, (unit) => Str.Equivalence(unit.id, ask.unit.id))) {
      return Result.fail(RoleFinding.cases.UnitExists.make({ id: ask.unit.id }))
    }
    return O.match(ask.unit.orphanPlan, {
      onNone: (): Result.Result<RoleRecord, RoleFinding> =>
        Result.fail(RoleFinding.cases.NoOrphanPlan.make({ id: ask.unit.id })),
      onSome: (orphanPlan): Result.Result<RoleRecord, RoleFinding> =>
        Result.succeed(
          withRegister({
            record,
            register: A.append(
              record.register,
              RegisterUnit.make({
                id: ask.unit.id,
                kind: ask.unit.kind,
                address: ask.unit.address,
                machine: ask.unit.machine,
                owns: ask.unit.owns,
                state: ask.unit.state,
                waitsOn: ask.unit.waitsOn,
                lastContact: ask.now,
                orphanPlan
              })
            )
          })
        )
    })
  })

/**
 * What retiring a unit writes, or why it is refused: only the holder retires, and only a unit the register holds. The
 * row leaves the register; the ref's history keeps it.
 *
 * @category combinators
 */
export const retireUnit = (ask: Ask & { readonly id: RegisterUnitId }): Result.Result<RoleRecord, RoleFinding> =>
  Result.flatMap(heldByMe(ask), (record): Result.Result<RoleRecord, RoleFinding> =>
    A.some(record.register, (unit) => Str.Equivalence(unit.id, ask.id))
      ? Result.succeed(
          withRegister({
            record,
            register: A.filter(record.register, (unit) => !Str.Equivalence(unit.id, ask.id))
          })
        )
      : Result.fail(RoleFinding.cases.NoSuchUnit.make({ id: ask.id }))
  )

/**
 * What converting a unit writes, or why it is refused: only the holder converts, and only a unit the register holds.
 * The parts given replace the row's, the rest stay, and the last contact is the instant of the write; so a unit that
 * would die with the session holding it is moved to a thread of its own before a handover.
 *
 * @category combinators
 */
export const convertUnit = (ask: Ask & { readonly change: UnitChange }): Result.Result<RoleRecord, RoleFinding> =>
  Result.flatMap(heldByMe(ask), (record): Result.Result<RoleRecord, RoleFinding> =>
    O.match(
      A.findFirst(record.register, (unit) => Str.Equivalence(unit.id, ask.change.id)),
      {
        onNone: (): Result.Result<RoleRecord, RoleFinding> =>
          Result.fail(RoleFinding.cases.NoSuchUnit.make({ id: ask.change.id })),
        onSome: (found): Result.Result<RoleRecord, RoleFinding> => {
          const converted = RegisterUnit.make({
            id: found.id,
            kind: O.getOrElse(ask.change.kind, () => found.kind),
            address: O.getOrElse(ask.change.address, () => found.address),
            machine: O.getOrElse(ask.change.machine, () => found.machine),
            owns: found.owns,
            state: O.getOrElse(ask.change.state, () => found.state),
            waitsOn: O.orElse(ask.change.waitsOn, () => found.waitsOn),
            lastContact: ask.now,
            orphanPlan: O.getOrElse(ask.change.orphanPlan, () => found.orphanPlan)
          })
          return Result.succeed(
            withRegister({
              record,
              register: A.map(record.register, (unit) => (Str.Equivalence(unit.id, found.id) ? converted : unit))
            })
          )
        }
      }
    )
  )

/**
 * What `register list` says: each unit in one line, that the register is empty, or that no session holds the role.
 * Anyone may read it.
 *
 * @category combinators
 */
export const listUnits = (current: O.Option<RoleRecord>): ReadonlyArray<RoleFinding> =>
  O.match(current, {
    onNone: (): ReadonlyArray<RoleFinding> => A.of(RoleFinding.cases.Empty.make({})),
    onSome: (record): ReadonlyArray<RoleFinding> =>
      A.isReadonlyArrayEmpty(record.register)
        ? A.of(RoleFinding.cases.RegisterEmpty.make({ generation: record.generation }))
        : A.map(record.register, (unit) => RoleFinding.cases.UnitListed.make({ unit }))
  })

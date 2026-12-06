import { dual } from "effect/Function"

export class Box {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  readonly add: {
    (by: number): number
    (by: number): (self: Box) => number
  } = dual(
    (args) => args.length >= 1,
    function (this: Box, by: number): number {
      return this.n + by
    }
  )
  readonly both: {
    (right: number, extra?: number): number
    (right: number, extra?: number): (left: number) => number
  } = dual(
    (args) => args.length >= 1,
    function (this: Box, left: number, right: number, extra?: number): number {
      const resolved = extra === undefined ? 0 : extra
      return this.n + left + right + resolved
    }
  )
}

export const pair: {
  (right: number): (left: number) => number
  (left: number, right: number): number
} = dual(2, (left: number, right: number): number => left + right)

const box = new Box(1)
const added: number = box.add(2)
const both: number = box.both(3, 4)
const summed: number = pair(1, 2)
export const probe = added + both + summed

/**
 * The `operatorActivity` columns both stores share. Each store passes its own `text` and its instant column.
 *
 * @packageDocumentation
 */

/**
 * Who did the action, who it was about, and the instant the store records.
 *
 * @category constructors
 */
export const operatorActivityFields = <Id, Required, Instant>(input: {
  readonly text: (name: string) => { readonly primaryKey: () => Id; readonly notNull: () => Required }
  readonly createdAt: Instant
}) => ({
  id: input.text("id").primaryKey(),
  operatorId: input.text("operatorId").notNull(),
  operatorName: input.text("operatorName").notNull(),
  memberId: input.text("memberId").notNull(),
  memberName: input.text("memberName").notNull(),
  action: input.text("action").notNull(),
  createdAt: input.createdAt
})

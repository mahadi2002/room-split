// Request schemas shared by the API and (later) the UI, so both validate the same way.
import { z } from "zod";

const name = (max: number) => z.string().trim().min(1).max(max);
const amount = z.int().min(1).max(100_000);
const id = z.int().positive();
const idemKey = z.string().min(8).max(64);

export const createRoomSchema = z
  .object({
    name: name(40),
    members: z.array(name(30)).min(2).max(8),
  })
  .refine((v) => new Set(v.members.map((m) => m.toLowerCase())).size === v.members.length, {
    message: "member names must be unique",
    path: ["members"],
  });

export const expenseSchema = z.object({
  payer_id: id,
  amount,
  note: z.string().max(200).default(""),
  spent_on: z.iso.date(),
  share_ids: z.array(id).min(1, "pick at least one member").max(8),
  idem_key: idemKey,
});

// Every field optional, and no defaults: a field left out keeps its stored value.
// (Reusing expenseSchema's note default would turn a missing note into "" and wipe it.)
export const expensePatchSchema = expenseSchema
  .omit({ idem_key: true })
  .extend({ note: z.string().max(200) })
  .partial()
  .extend({ version: z.int().positive() });

export const settlementSchema = z
  .object({
    from_id: id,
    to_id: id,
    amount,
    method: z.enum(["bkash", "cash"]),
    idem_key: idemKey,
  })
  .refine((v) => v.from_id !== v.to_id, { message: "can't pay yourself", path: ["to_id"] });

export type CreateRoom = z.infer<typeof createRoomSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type SettlementInput = z.infer<typeof settlementSchema>;

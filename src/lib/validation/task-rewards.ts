import { z } from "zod";
import { uuidSchema } from "./common";

export const createTaskRewardSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    amountToman: z.number().int().positive().max(1_000_000_000_000),
    deadline: z.iso.datetime({ offset: true }),
    perTask: z.boolean().optional(),
    tasks: z
      .array(
        z.object({
          id: uuidSchema,
          version: z.number().int().positive(),
          amountToman: z.number().int().positive().max(1e12).optional(),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine((value) => value.perTask || value.tasks.length >= 2, {
    message: "Legacy group rewards require two tasks.",
  })
  .refine(
    (value) => {
      const custom = value.tasks.some((t) => t.amountToman !== undefined);
      if (custom)
        return (
          value.perTask &&
          value.tasks.every((t) => t.amountToman !== undefined) &&
          value.tasks.reduce((n, t) => n + (t.amountToman ?? 0), 0) === value.amountToman
        );
      return !value.perTask || value.amountToman >= value.tasks.length;
    },
    { message: "Allocations must be positive whole toman and sum to the total." },
  )
  .refine(
    (value) => new Set(value.tasks.map((task) => task.id)).size === value.tasks.length,
    { message: "Select each task only once.", path: ["tasks"] },
  );

export const taskRewardActionSchema = z.object({
  version: z.number().int().positive(),
  action: z.enum(["approve", "cancel"]),
});

export type CreateTaskRewardInput = z.infer<typeof createTaskRewardSchema>;

export const ledgerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("allocate"),
    rewardId: uuidSchema,
    taskId: uuidSchema,
    version: z.number().int().positive(),
    amount: z.number().int().positive().max(1e12),
  }),
  z.object({
    action: z.literal("budget"),
    amount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    previous: z.number().int().nullable(),
  }),
  z.object({
    action: z.literal("adjust"),
    id: uuidSchema,
    taskId: uuidSchema,
    delta: z
      .number()
      .int()
      .min(-1e12)
      .max(1e12)
      .refine((n) => n !== 0),
    reason: z.string().trim().min(1).max(500),
  }),
]);

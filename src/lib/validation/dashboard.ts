import { activityEventTypes } from "@/types/domain";
import { z } from "zod";
import { dateSchema } from "@/lib/validation/common";

const maximumDashboardRangeInDays = 31;

export const dashboardQuerySchema = z
  .object({ from: dateSchema, to: dateSchema, view: z.literal("heatmap").optional() })
  .superRefine((value, context) => {
    if (value.to < value.from) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "The end date must not precede the start date.",
      });
      return;
    }
    const from = Date.parse(`${value.from}T00:00:00.000Z`);
    const to = Date.parse(`${value.to}T00:00:00.000Z`);
    if ((to - from) / 86_400_000 > maximumDashboardRangeInDays) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "Dashboard ranges cannot exceed 32 calendar days.",
      });
    }
  });

export const activityFiltersSchema = z
  .object({
    cursor: z.string().trim().min(1).max(512).optional(),
    projectId: z.uuid().optional(),
    actorId: z.uuid().optional(),
    eventType: z.enum(activityEventTypes).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((v) => !v.from || !v.to || Date.parse(v.from) <= Date.parse(v.to), {
    path: ["to"],
    message: "The end must follow the start.",
  });

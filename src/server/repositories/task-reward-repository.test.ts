import { describe, it, expect } from "vitest";
import { allocateReward } from "./task-reward-repository";
import { createTaskRewardSchema } from "@/lib/validation/task-rewards";
const ids = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
];
const input = {
  perTask: true,
  amountToman: 5,
  deadline: "2099-01-01T00:00:00Z",
  title: "Allocation",
  tasks: ids.map((id) => ({ id, version: 1 })),
};
describe("per-task allocations", () => {
  it("allocates a remainder once in selection order", () =>
    expect(Object.values(allocateReward(input))).toEqual([3, 2]));
  it("allows custom single-task allocations", () =>
    expect(
      createTaskRewardSchema.parse({
        ...input,
        tasks: [{ ...input.tasks[0], amountToman: 5 }],
      }).tasks,
    ).toHaveLength(1));
  it("rejects a partial custom allocation", () =>
    expect(
      createTaskRewardSchema.safeParse({
        ...input,
        tasks: [{ ...input.tasks[0], amountToman: 1 }, input.tasks[1]],
      }).success,
    ).toBe(false));
});

"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Gift } from "lucide-react";
import { apiMutation, normalizeApiClientError } from "@/lib/api/client";
import type { TaskDto } from "@/types/domain";
import { AppDisclosure } from "./app-disclosure";
import { AppButton } from "./app-button";
import { AppInput } from "./app-input";
import { AppDatePicker } from "./app-date-picker";
import { AppToast } from "./app-toast";

/** Purpose: Manage one unearned task amount. Inputs: Current task, allocation and availability. Output: Inline editor. Side effects: Saves a versioned allocation and refreshes affected views. */
export function TaskRewardEditor({
  task,
  reward,
  disabled,
}: {
  task: TaskDto;
  reward?: { allocated: number; version: number } | null;
  disabled: boolean;
}) {
  const client = useQueryClient();
  const [amount, setAmount] = useState(String(reward?.allocated ?? "")),
    [day, setDay] = useState("");
  const save = useMutation({
    mutationFn: () =>
      reward
        ? apiMutation("patch", "/api/projects/" + task.projectId + "/rewards/ledger", {
            action: "allocate",
            rewardId: task.rewardId,
            taskId: task.id,
            amount: Number(amount),
            version: reward.version,
          })
        : apiMutation("post", "/api/tasks/" + task.id + "/reward", {
            title: Array.from(task.title).slice(0, 50).join(""),
            perTask: true,
            amountToman: Number(amount),
            deadline: new Date(day + "T23:59:59").toISOString(),
            tasks: [{ id: task.id, version: task.version }],
          }),
    onSuccess: async () => {
      AppToast("Task reward saved", "success");
      await Promise.all(
        [
          "task",
          "tasks-week",
          "task-reward",
          "assigned-tasks",
          "project-rewards",
          "activity",
          "task-activity",
          "executive",
          "dashboard",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
    },
    onError: (e) => AppToast(normalizeApiClientError(e).message, "error"),
  });
  return (
    <AppDisclosure
      className="neo-tile p-2"
      label={
        <>
          <Gift className="size-4 text-brand" />
          {reward ? "Edit task reward" : "Set task reward"}
        </>
      }
    >
      <div className="grid gap-3 p-1">
        <AppInput
          type="number"
          label="Task amount (toman)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        {!reward && (
          <AppDatePicker label="Approval date" value={day} onValueChange={setDay} />
        )}
        <AppButton
          disabled={
            disabled ||
            save.isPending ||
            !Number.isSafeInteger(Number(amount)) ||
            Number(amount) <= 0 ||
            (!reward && !day)
          }
          onClick={() => save.mutate()}
        >
          Save reward
        </AppButton>
      </div>
    </AppDisclosure>
  );
}

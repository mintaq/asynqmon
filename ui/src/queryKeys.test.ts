import { describe, expect, it } from "vitest";
import { queryKeys } from "./queryKeys";

// Prefix invalidation (invalidateQueue) relies on every per-queue key starting
// with queryKeys.queue(qname).
describe("queryKeys", () => {
  it("nests every per-queue key under the queue's prefix", () => {
    const prefix = queryKeys.queue("default");
    const keys = [
      queryKeys.tasks("default", "pending"),
      queryKeys.tasksPage("default", "retry", { size: 20, page: 1 }),
      queryKeys.aggregatingTasksPage("default", "g1", { size: 20, page: 1 }),
      queryKeys.task("default", "abc"),
      queryKeys.groups("default"),
    ];
    for (const key of keys) {
      expect(key.slice(0, prefix.length)).toEqual(prefix);
    }
  });

  it("keeps the daily stats out of the queues prefix", () => {
    expect(queryKeys.queueStats()[0]).not.toBe(queryKeys.queues()[0]);
  });
});

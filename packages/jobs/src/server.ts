export type Job = () => Promise<unknown>;
// 顺序执行；一个失败不能跳过后续补偿，最后仍向调用方报告失败。
export async function runJobs(jobs: readonly Job[]): Promise<void> {
  const failures: unknown[] = [];
  for (const job of jobs) {
    try {
      await job();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, "Multiple jobs failed");
}
export function scheduleJobs(
  context: { waitUntil(task: Promise<unknown>): void },
  jobs: readonly Job[],
) {
  context.waitUntil(runJobs(jobs));
}

# jobs

顺序执行任务并在失败后继续补偿；本地直接 runJobs，Workers 调度使用 scheduleJobs 和 waitUntil。同一契约，无队列或额外外部提供商。产品任务由 Worker 注入。

权威归属规则见 [architecture](../../docs/architecture.md)。

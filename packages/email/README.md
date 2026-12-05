# email

Resend 与内存收件箱共享发送契约。本地收件箱最多保留100条进程内记录，可显式模拟失败；不持久化、不向日志写邮件内容。Worker 装配默认为 local，生产显式选择 resend。

权威归属规则见 [architecture](../../docs/architecture.md)。

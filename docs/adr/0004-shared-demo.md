# 0004 公开共享演示衣橱

用户确认公开共享而非私人测试账号。登录页提供「进入演示」，所有访客共用数据并可进行业务操作；界面持续提示不要上传私人信息及每天北京时间04:00重置。个人账户仍是私有衣橱。

## 身份边界

Better Auth 自定义插件创建专用固定 userId 的独立会话，cookie 签名、有效期、来源校验和数据库限流沿用框架。账号只设置 email_verified，不建立 credential account，也不存在硬编码密码或通用认证绕过。已登录个人账号不能被演示入口静默替换。演示会话可读取自身、退出当前会话及访问原有业务 API；服务端拒绝其他认证操作（含更改资料/密码/邮箱、找回、删除、撤销所有会话），无会话时也拒绝对保留邮箱注册或发认证邮件。权限识别使用服务端固定 ID，不信任前端标记或邮箱输入。

## 原稿与重置

fixture 从 design/prototype.html 的 seedData 转录：24件衣物、6套穿搭、2套收藏、4个预设场景、2条清理记录，无图片和回收站；购买与清理日期保持原值，价格转为分，枚举映射到现有模型。穿搭状态由关联衣物推导，不复制 status。

新增 demo_state 记录已处理的日界线和当次 token。已有每5分钟 Cron 在北京时间04:00到达新日界线时执行一次重建，漏触发时下一轮补偿；首次进入同样可初始化。并发触发在同一 D1 batch 中条件认领日界线，所有删除/插入受 token 守卫保护，成功时递增 wardrobe_revisions。失败连同认领标记一起回滚，可再次尝试。此系统管理操作按日界线而非访客 revision 认领，仍递增业务 revision 使旧表单失效。

只重建专用 owner 的业务表，保留 user/session；每轮对象 UUID 更新，旧详情链接不会指向另一件新对象。图片关联删除后，把该 owner 的资产标记为 deleting，由既有 GC 分批删 R2 并保留墓碑补偿迟到上传；物理清理最终完成而非宣称与D1跨产品原子完成。重置失败仍执行常规 GC。

演示数据是共享的：访客可能同时编辑，仍执行现有 revision 冲突规则。重置后旧详情链接可能404，返回衣橱刷新即可。上传仍受现有每用户每小时100槽位和8MiB校验限制；演示会话不是管理会话，不能指定其他 owner。

## 发布与回退

0007迁移仅新增demo_state，不改现有表。由既有Workers Builds先迁移后发布；进入演示或下一次Cron初始化线上账号与示例。回退Worker可撤掉入口和重置逻辑，表与演示数据可保留，不影响原有账号。

依据：[Better Auth 插件](https://better-auth.com/docs/concepts/plugins)、[D1 batch事务](https://developers.cloudflare.com/d1/worker-api/d1-database/)、[Cron使用UTC](https://developers.cloudflare.com/workers/configuration/cron-triggers/)。实现同时核对已安装Better Auth 1.7.12的匿名会话插件与cookie辅助函数。

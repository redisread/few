# 0003 私有图片校验与上传认领

状态：已实现上传读取、衣物编辑复制、裁剪旋转及定时补偿；生产验收仍未完成。

## 决策

浏览器通过 Canvas 应用照片方向、限制长边为 2560、总像素不超过 400 万，并重编码为 WebP（浏览器不支持时使用其返回的 PNG）。不保留原始 EXIF。上传后的单文件上限为 8 MiB；客户端原始文件上限 40 MiB。JPEG、PNG、WebP 为服务端接受的格式，HEIC/HEIF 仅在浏览器能解码时转换，否则提示用户重新选择。

服务端采用 image-size 2.0.4 读取头部尺寸，在解码前拒绝过大图；再由 @cf-wasm/photon 0.4.0 的 workerd 入口实际解码。不能仅凭文件名、Content-Type 或尺寸头判定为有效图片。WASM 作为 Worker 模块随 Vite 构建，未发送到前端。PNG、JPEG、WebP 的真实解码、截断拒绝、失败后的后续有效解码已通过 Workers 集成测试。

Photon 官方指南推荐 Cloudflare 使用该封装：[Photon / Cloudflare Workers](https://silvia-odwyer.github.io/photon/guide/photon-cloudflare-workers/)。封装提供显式 workerd 入口，并提示在 Workers 内存限制下预先约束图片尺寸：[包文档](https://www.npmjs.com/package/@cf-wasm/photon)。像素上限是本项目为内存留余量的选择，不是平台额度。

## 文件状态与权限

申请独立 UUID 和服务端对象 key；每用户每小时最多申请 100 个槽位，每个有效 15 分钟。限制通过单条条件 INSERT 实现，不依赖先读后写。上传用条件 UPDATE 认领 pending → uploading，只有认领者可以读取并写入文件内容。有效文件写入 R2 后，只有仍处于 uploading 且未过期的记录能转为 ready。

流式读取按实际累计字节限制，不能通过省略 Content-Length 绕过。读取端点验证当前会话及 owner，检查 ready，返回 private/no-store 与 nosniff。

失败尝试将 uploading 改为 deleting，再删除 R2 并保留 deleted 墓碑。状态写入结果不确定时不能直接删除可能已经 ready 且被引用的文件；补偿失败记录结构化事件，后续定时任务继续处理。

## 图片关联

item_images 使用 owner 复合外键和位置 0..4。插入与更新的数据库触发器检查资产 ready；不满足时整批保存回滚，包括衣物主体及 revision。应用把这种失败映射为可重试冲突，不允许静默丢图。相同 ready 文件可以被同一用户的多件衣物引用。

outfit_images 已随穿搭基础表建立，插入/更新同样要求 ready。GC 在一条条件 UPDATE 内同时检查两类引用，因此不会因衣物或穿搭的业务状态变化而忽略引用。回收站生命周期实现后还需补实际软删除场景的验证。

## 编辑与补偿

裁剪、缩放与旋转在浏览器生成新文件，原文件不变；保存衣物时用一次 guarded batch 替换该衣物的全部图片/属性关联。图片关联失败会把先前的删除与主体修改一并回滚。复制创建新衣物与独立关联，文件字节共享。

同一 Worker 每五分钟执行一次 scheduled handler。每轮最多认领10个过期 pending/uploading、24小时未关联的 ready 或待重试 deleting；R2 删除成功后记为 deleted。另检查最旧的10个墓碑，删除可能迟到的对象，并推进 updated_at 作为轮巡位置。即使单个删除失败也推进墓碑位置，避免阻塞其他 key；墓碑不会物理删除。

集成测试验证两类关联保护、GC 先完成时迟到 PUT 不能发布 ready、R2 删除失败重试、墓碑超过单批上限后的轮巡，以及 Worker scheduled 入口实际执行任务。


## 2026-10-27 私有条件缓存调整

用户要求保留原图尺寸、不生成缩略图。读取策略从 private/no-store 改为 private/no-cache、Vary: Cookie 和 R2 httpEtag。每次复用仍需会话、owner、ready 校验；收到 If-None-Match 时先 HEAD 确认 R2 对象存在，再决定是否返回无正文 304。未匹配时流式返回原图，不进入跨用户公共缓存。此调整减少重复传输，不承诺首次大图下载时间。

依据：[R2 Workers API 的 head 与 httpEtag](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/)。

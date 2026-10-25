# 0003 私有图片校验与上传认领

状态：已实现上传与读取；定时补偿和完整编辑链路尚在后续任务中。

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

outfit_images、GC 的双关联互斥、迟到 PUT 墓碑轮巡在后续穿搭与补偿任务完成；当前不得因此声称图片生命周期全部完成。

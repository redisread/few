# 演示衣物图片

2026-11-08使用内置GPT imagegen逐件生成24张图片，仅供公共演示衣橱。最终JPEG保持原始像素尺寸，通过sips以80质量编码，24张合计约4.9MiB。原始PNG保存在生成工具的原始输出目录。

每个 i01–i24 文件对应[演示衣橱定义](../../apps/worker/src/demo/fixture.ts)中的同名 key。[图片清单](../../apps/worker/src/demo/images.json)保存尺寸、字节数、SHA256 和不可变对象 key。品牌名称仅属于演示文本，生成图片无Logo。

提示词规范（product-mockup）

One square minimalist product catalog photograph. [subject and color]. Complete centered item with generous margin, warm ivory plain background #F7F5EF, subtle soft shadow, realistic material texture, diffuse studio light. No people, body parts, mannequins, hangers, logos, text, borders or props. Few wardrobe demo item [key].

服装采用laid flat front view，鞋履采用one pair arranged neatly viewed from above at slight angle。i17展示三件平角内裤，i19展示五双叠放袜子。i18是普通无钢圈内衣商品静物。i24明确要求轻微起球。主体名称与颜色以fixture为逐图提示词清单。

## 部署

使用项目锁定工具链运行 `node scripts/upload-demo-images.mjs --check`，检查素材完整性。
`node scripts/upload-demo-images.mjs --local` 上传本地R2，用于开发验证。
`node scripts/upload-demo-images.mjs --remote` 上传生产few-images，目标由wrangler.jsonc的production配置限定。先完成全部上传，再发布Worker。相同内容key支持重试。

新图片版本应更换清单中的asset ID与内容key。既有ready资产不能换内容。种子图片的不可变约束与回滚注意事项见 [架构文档](../../docs/architecture.md)。

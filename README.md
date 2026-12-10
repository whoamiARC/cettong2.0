# CET通 2.0

CET通是面向大学英语四、六级学习者的在线备考工具。此仓库包含网站前端、Cloudflare Worker、数据库迁移和原创练习题库。[线上站点](https://www.cettong.com/) · [1.0 源码](https://github.com/whoamiARC/cettong1.0)

网站包括每日刷题、单词计划、四六级口语练习、学习记录、真题资料库和留言墙。真题资料库包含 PDF 首页预览、分段读取和在线听力播放器。

## 本地运行

使用 Node.js 22.13 或更新版本与 npm。在仓库目录执行以下命令。

```sh
npm ci
npm run build
npx wrangler d1 migrations apply DB --local --config dist/server/wrangler.json
npx wrangler dev --local --config dist/server/wrangler.json
```

打开 Wrangler 输出的本地地址。首次迁移会创建本地 D1 数据库，构建命令会生成原创题库的浏览器数据。开发前端时也可以运行 `npm run dev`。

## 配置自己的服务

项目使用 React、vinext、Cloudflare Workers、D1 和 R2。将 `.env.example` 复制为 `.dev.vars` 后，按需配置本地微信登录、爱发电、AI 服务和后台管理。线上密钥使用 Workers 的 Secret 配置。

自托管时，在构建环境中设置 `CETTONG_WORKER_NAME`、`CETTONG_D1_DATABASE_NAME`、`CETTONG_D1_DATABASE_ID` 和 `CETTONG_R2_BUCKET`，使用自己的 Worker、数据库和存储桶。构建后的 Wrangler 配置位于 `dist/server/wrangler.json`。

公开仓库随附原创练习和数据库结构。用户数据、历史真题与音频、导入词库、口语示范录音以及 R2 预览包由部署方独立准备。要生成资料目录，可在仓库的父目录中创建 `四级` 和 `六级`，放入有权发布的资料，再运行 `npm run materials:index` 和 `npm run practice:catalog`。相关导入与上传脚本位于 `scripts/`。

在构建后运行 `node --experimental-strip-types --test tests/*.test.mjs` 可执行回归测试。完整测试套件还会读取生产真题目录、资料与词库审核报告，以及部署方的统一账号文档。仅使用公开仓库时，依赖这些文件的测试无法全部通过。

## 项目目录

- `app/` 包含页面、组件和 API。
- `lib/` 包含练习题库、登录、文件访问和业务逻辑。
- `db/` 与 `drizzle/` 包含数据库定义和迁移。
- `worker/` 是 Cloudflare Worker 入口。
- `scripts/` 包含构建、导入和生成工具。

## 许可

源码沿用 CET通 1.0 的 [MIT 许可](LICENSE)。第三方资料和媒体遵循各自的许可。

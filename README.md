<p align="center">
  <a href="https://www.cettong.com/"><img src="./docs/cettong-flame-leap.png" width="100%" alt="CET通 2.0 · 开源四六级备考平台。黑底上，橙红色像素火焰向右上方跃起，焰心里藏着一尾白鱼。"></a>
</p>

<div align="center">

**一站练听读写译，一页看懂自己的进步。**

[开始刷题](https://www.cettong.com/practice)　·　[背单词](https://www.cettong.com/vocabulary)　·　[练口语](https://www.cettong.com/speaking)　·　[备考指南](https://www.cettong.com/learn)　·　[本地运行](#本地运行)

[![License MIT](https://img.shields.io/badge/License-MIT-173c33?style=flat-square)](./LICENSE)
[![React 19](https://img.shields.io/badge/React-19-173c33?style=flat-square&logo=react&logoColor=9ce6f6)](./package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-173c33?style=flat-square&logo=typescript&logoColor=ffffff)](./tsconfig.json)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-173c33?style=flat-square&logo=cloudflare)](./worker/index.ts)
[![GitHub Stars](https://img.shields.io/github/stars/whoamiARC/cettong2.0?style=flat-square&color=d6f767&labelColor=173c33)](https://github.com/whoamiARC/cettong2.0/stargazers)

</div>

## CET通 2.0

CET通是为大学英语四、六级考生做的开源学习平台。打开浏览器就能开始练习，从第一道阅读题到考前最后一次复盘，都可以在同一个地方完成。这个仓库包含前端、服务端、数据库迁移和原创练习题库。

**1,188 道原创题**　/　**374 组练习**　/　**40 个口语任务**　/　**365 天学习日历**

### 今天有半小时，怎么练？

1. **5 分钟选重点**　在[备考指南](https://www.cettong.com/learn)选择四级或六级，挑出一项最想提升的能力。时间紧也可以换成 15 分钟计划。
2. **15 分钟做专项**　打开[仔细阅读](https://www.cettong.com/practice?section=reading)，给每道犹豫的题标出一句原文证据。遇到生词，双击即可收藏。
3. **10 分钟改错**　在[错题本](https://www.cettong.com/review)重做一遍，分清是没找到原句，还是把选项里的“部分”读成了“全部”。

## 可以做什么

| 模块 | 练习方式 |
| --- | --- |
| [每日刷题](https://www.cettong.com/practice) | 听力、选词填空、长篇匹配、仔细阅读、翻译与写作。可切换套题，保留练习进度。 |
| [单词计划](https://www.cettong.com/vocabulary) | 顺序或乱序学习，先回忆再看释义。翻看上一个词时，学习进度保持不变。 |
| [口语练习](https://www.cettong.com/speaking) | 四级短文朗读、六级个人陈述，支持限时录音、回听和可选的 AI 反馈。 |
| [备考指南](https://www.cettong.com/learn) | 看分值结构和考场规则，选 4 周、7 天或考前 1 天计划，边做小测边看讲解。 |
| [学习总结](https://www.cettong.com/summary) | 查看近 7 天或 30 天的题型分布、用时和客观题正确率。点开[学习日历](https://www.cettong.com/heatmap)回看某一天。 |
| [留言墙](https://www.cettong.com/message-wall) | 贴一张备考纸条，按最新或热门浏览，给一起备考的人点个赞。 |

## 本地运行

准备 Node.js 22.13 或更高版本和 npm。

```sh
git clone https://github.com/whoamiARC/cettong2.0.git
cd cettong2.0
npm ci
npm run build
npx wrangler d1 migrations apply DB --local --config dist/server/wrangler.json
npx wrangler dev --local --config dist/server/wrangler.json
```

打开 Wrangler 输出的本地地址。构建会校验原创题库并生成带版本号的静态文件。迁移只创建数据库结构，完整词库、口语示范录音和第三方服务需由部署者另行配置。

<details>
<summary><strong>自托管与环境变量</strong></summary>

使用 React、TypeScript 和 vinext 构建，部署在 Cloudflare Workers，数据存放于 D1 和 R2。可以参考 [环境变量示例](./.env.example) 配置本地 `.dev.vars`。微信登录、语音和 AI 服务按需启用，线上密钥通过 Workers Secrets 管理。请勿将真实密钥提交到仓库。

| 构建变量 | 用途 |
| --- | --- |
| `CETTONG_WORKER_NAME` | Worker 名称 |
| `CETTONG_D1_DATABASE_NAME` | D1 数据库名称 |
| `CETTONG_D1_DATABASE_ID` | D1 数据库 ID |
| `CETTONG_R2_BUCKET` | R2 存储桶名称 |

请在构建前指定自己的资源，构建后检查 `dist/server/wrangler.json` 的绑定。

</details>

<details>
<summary><strong>项目结构与测试</strong></summary>

| 目录 | 内容 |
| --- | --- |
| [app](./app) | 页面、交互组件、数据加载与 API |
| [lib](./lib) | 题库、学习计划、复习算法与账号逻辑 |
| [db](./db) · [drizzle](./drizzle) | 数据表定义与迁移 |
| [worker](./worker) | Cloudflare Worker 入口 |
| [scripts](./scripts) · [tests](./tests) | 题库构建、质量检查和回归测试 |

```sh
npm run check:practice
npm run test:learning
npm run test:exam
```

构建后可运行 `node --experimental-strip-types --test tests/*.test.mjs`。公开仓库可直接运行测试。仅在缺少部署者的统一账号文档或词库审核报告时，跳过对应的文档检查。

</details>

## 参与改进

如果遇到错题、音频或页面问题，欢迎[提交 Issue](https://github.com/whoamiARC/cettong2.0/issues)。请附上考试级别、题型、套数和题号。反馈显示问题时也请注明设备和浏览器，截图前遮住账号和验证码。

如果 CET通 帮你弄懂了一道题，欢迎点一颗 **Star**，让更多备考的同学找到它。

## Star History

<a href="https://www.star-history.com/#whoamiARC/cettong2.0&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=whoamiARC/cettong2.0&amp;type=Date&amp;theme=dark">
    <img width="100%" alt="CET通 GitHub Star 历史趋势" src="https://api.star-history.com/svg?repos=whoamiARC/cettong2.0&amp;type=Date">
  </picture>
</a>

## 许可

源代码使用 [MIT License](./LICENSE)。第三方资料和媒体遵循各自的许可。

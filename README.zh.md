<div align="center">

# Qining.

**提一个问题，让全场都来回答。**

适合会议和课堂的实时答题工具，运行在您自己的服务器上。
参与者无需账户，也无需安装应用。

[快速开始](#快速开始) · [功能](#功能) · [文档（英文）](docs/en/README.md)

[English](README.md) · [Tiếng Việt](README.vi.md) · [Français](README.fr.md) · [日本語](README.ja.md) · **简体中文** · [العربية](README.ar.md)

<img src="docs/images/hero-zh-light.webp" width="49%" alt="答题进行中的主持人屏幕，旁边是参与者的手机 (浅色主题)">
<img src="docs/images/hero-zh-dark.webp" width="49%" alt="答题进行中的主持人屏幕，旁边是参与者的手机 (深色主题)">

</div>

## 为什么用 Qining？

“大家有问题吗？”全场沉默。这一幕谁都遇到过。

Qining 让在场的每个人都能回答。您分享链接或 6 位房间码，参与者填写姓名和职务后加入，答案会陆续出现在您的屏幕上。

部署也很简单：**一个进程，一个 SQLite 文件，无需构建。** 题目和结果都保存在您自己的服务器上。

## 快速开始

**使用 Docker**

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

**使用 [Bun](https://bun.sh)**（1.3 或更高版本）

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

打开 <http://localhost:3000>，创建主持人账户，写下第一道题。

**想用手机加入？** 手机无法打开 `localhost`。请改用电脑的网络地址启动 Qining。使用 Docker 时，在 `.env` 文件中设置 `PUBLIC_URL`。使用 Bun 时：

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

要发布到互联网，请参阅[部署](docs/en/start/deployment.md)。

## 使用流程

1. **出题：** 在编辑器中编写题库，或从 Excel 导入。
2. **开设房间：** 分享链接或房间码。
3. **现场主持：** 准备好了就进入下一题，或交给计时器。
4. **查看结果：** 浏览结果，并下载为 CSV。

## 功能

| | |
| --- | --- |
| **三种题型** | 单选题、多选题和开放题 |
| **匿名或实名** | 每个房间单独选择。在匿名房间中，数据库不会保存谁给出了哪个答案 |
| **节奏由您掌握** | 手动切换题目，或设置 5 到 600 秒的计时器 |
| **实时结果** | 题目仍在作答时，就能看到陆续提交的答案 |
| **Excel 导入** | 填写模板，一次创建多个题库 |
| **六种语言** | 英语、越南语、法语、日语、中文和阿拉伯语，支持从右到左的布局 |
| **浅色与深色** | 跟随设备，或自行选择 |
| **便于集成** | 提供 REST API，也可以把房间嵌入内部网站或学习系统 |

## 文档

文档提供英文和越南文版本，也可以在应用内的 `/docs` 阅读。

| 我想… | 阅读（英文） |
| --- | --- |
| 安装和配置 | [Docker](docs/en/start/docker.md) · [Bun](docs/en/start/installation.md) · [配置](docs/en/start/configuration.md) |
| 上线、备份、升级 | [部署](docs/en/start/deployment.md) |
| 编写题库、主持房间 | [题库](docs/en/use/quizzes.md) · [Excel](docs/en/use/excel.md) · [房间](docs/en/use/rooms.md) · [结果](docs/en/use/results.md) |
| 连接其他系统 | [REST API](docs/en/develop/rest-api.md) · [嵌入](docs/en/develop/embedding.md) |
| 了解代码 | [架构](docs/en/develop/architecture.md) |

## 开发

```sh
bun run dev        # 源文件变化时自动重启
bun test
bun run typecheck
```

使用 TypeScript、[Hono](https://hono.dev)、[Kysely](https://kysely.dev)、SQLite 和 Handlebars 构建。浏览器端是原生 JavaScript。

## 参与贡献

欢迎报告问题、提出想法和贡献翻译。提交 pull request 之前，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。要添加新的语言，请参阅[翻译指南](docs/en/develop/translations.md)。

发现安全问题？请按照 [SECURITY.md](SECURITY.md) 的说明私下报告。

## 许可证

Qining 依据 [FSL-1.1-MIT](LICENSE) 公开源代码。

- **可以**免费使用（包括在公司内部使用），并按需修改。
- **不可以**出售，或将其作为与 Qining 竞争的产品或服务提供。
- **两年后：** 每个版本自发布之日起满两年，即可按 MIT 许可证使用。

以上仅为摘要，具体条款以 [LICENSE](LICENSE) 文件为准。

Be Vietnam Pro 字体采用 [SIL Open Font License](public/fonts/OFL.txt) 许可。

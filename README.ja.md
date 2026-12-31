<div align="center">

# Qining.

**質問をひとつ。会場の全員が答える。**

会議や授業のためのライブクイズを、自分のサーバーで。
参加者のアカウントも、アプリのインストールも不要です。

[クイックスタート](#クイックスタート) · [機能](#機能) · [ドキュメント（英語）](docs/en/README.md)

[English](README.md) · [Tiếng Việt](README.vi.md) · [Français](README.fr.md) · **日本語** · [简体中文](README.zh.md) · [العربية](README.ar.md)

<img src="docs/images/hero-ja-light.webp" width="49%" alt="出題中の主催者画面と、参加者のスマートフォン (ライトテーマ)">
<img src="docs/images/hero-ja-dark.webp" width="49%" alt="出題中の主催者画面と、参加者のスマートフォン (ダークテーマ)">

</div>

## なぜ Qining？

「何か質問はありますか？」――会場は静まり返る。誰にでも覚えのある場面です。

Qining なら、その場の全員が答えられます。リンクか6文字のルームコードを共有すると、参加者は名前と役職を入力して参加し、回答が届くたびにあなたの画面に表示されます。

運用も簡単です。**プロセスは1つ、SQLite ファイルも1つ、ビルドは不要。** 問題も結果も、自分のサーバーに残ります。

## クイックスタート

**Docker の場合**

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

**[Bun](https://bun.sh) の場合**（1.3 以降）

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

<http://localhost:3000> を開き、主催者アカウントを作成して、最初の問題を書いてみましょう。

**スマートフォンから参加するには？** スマートフォンでは `localhost` を開けません。代わりに、パソコンのネットワークアドレスを指定して起動します。Docker では `.env` ファイルに `PUBLIC_URL` を書きます。Bun では次のように実行します。

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

インターネットに公開する場合は、[デプロイ](docs/en/start/deployment.md)をご覧ください。

## 使い方の流れ

1. **作る** — エディターでクイズを作成するか、Excel から取り込みます。
2. **ルームを開く** — リンクかルームコードを共有します。
3. **進行する** — 自分のタイミングで次へ進むか、タイマーに任せます。
4. **振り返る** — 結果を確認し、CSV でダウンロードします。

## 機能

| | |
| --- | --- |
| **3種類の問題** | 単一選択、複数選択、自由記述 |
| **匿名または記名** | ルームごとに選べます。匿名のルームでは、誰がどう答えたかをデータベースに保存しません |
| **自分のペースで** | 手動で進めるか、5〜600秒のタイマーを設定できます |
| **リアルタイムの結果** | 回答の受付中から、届いた回答を確認できます |
| **Excel からの取り込み** | テンプレートに記入して、複数のクイズをまとめて作成できます |
| **6つの言語** | 英語、ベトナム語、フランス語、日本語、中国語、アラビア語。右から左への表示にも対応 |
| **ライトとダーク** | 端末の設定に合わせるか、自分で選べます |
| **他のツールと連携** | REST API を備え、社内サイトや学習システムにルームを埋め込めます |

## ドキュメント

ドキュメントは英語とベトナム語で用意しています。アプリ内の `/docs` でも読めます。

| 目的 | 読むページ（英語） |
| --- | --- |
| インストールと設定 | [Docker](docs/en/start/docker.md) · [Bun](docs/en/start/installation.md) · [設定](docs/en/start/configuration.md) |
| 公開、バックアップ、アップグレード | [デプロイ](docs/en/start/deployment.md) |
| クイズの作成とルームの進行 | [クイズ](docs/en/use/quizzes.md) · [Excel](docs/en/use/excel.md) · [ルーム](docs/en/use/rooms.md) · [結果](docs/en/use/results.md) |
| 他のシステムとの連携 | [REST API](docs/en/develop/rest-api.md) · [埋め込み](docs/en/develop/embedding.md) |
| コードを理解する | [アーキテクチャ](docs/en/develop/architecture.md) |

## 開発

```sh
bun run dev        # ソースの変更時に自動で再起動
bun test
bun run typecheck
```

TypeScript、[Hono](https://hono.dev)、[Kysely](https://kysely.dev)、SQLite、Handlebars で作られています。ブラウザー側は素の JavaScript です。

## コントリビュート

不具合の報告、アイデア、翻訳を歓迎します。プルリクエストを送る前に [CONTRIBUTING.md](CONTRIBUTING.md) をお読みください。言語を追加するには、[翻訳ガイド](docs/en/develop/translations.md)をご覧ください。

セキュリティ上の問題を見つけた場合は、[SECURITY.md](SECURITY.md) の手順に従って非公開で報告してください。

## ライセンス

Qining は [FSL-1.1-MIT](LICENSE) のもとでソースコードを公開しています。

- **できること：** 社内利用を含め、無料で使用し、自由に改変できます。
- **できないこと：** 販売すること、または Qining と競合する製品やサービスとして提供すること。
- **2年後：** 各バージョンは、公開から2年が経つと MIT ライセンスでも利用できるようになります。

これは要約です。正式な条件は [LICENSE](LICENSE) ファイルをご確認ください。

Be Vietnam Pro フォントは [SIL Open Font License](public/fonts/OFL.txt) で提供されています。

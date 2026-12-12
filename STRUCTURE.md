# Suki-log ソースコード構成

提出コードの読み方をまとめたものです。動作している本番環境（https://suki-log.vercel.app）と
同じコードです。

## 全体像

Next.js（App Router）で作った Web アプリです。静的なHTMLサイトではなく、
サーバー側の処理（ログイン・データベース・外部APIからの情報取得）を持っています。

```
suki-log/
├── src/
│   ├── app/            画面とサーバー処理（URLがそのままフォルダ構造になる）
│   ├── components/     画面を組み立てる部品
│   └── lib/            画面に依存しない処理（情報取得・日付計算・DB接続など）
├── supabase/
│   └── migrations/     データベースの設計（SQL）
├── public/             アイコンなどの静的ファイル
└── .github/workflows/  push ごとの確認（型・lint・テスト）と、手動の取得
```

種類ごとにフォルダを分けるという考え方は一般的なサイトと同じですが、
`src/app/` だけは Next.js の決まりで「フォルダ構造 = URL」になります。
例えば `src/app/(app)/calendar/page.tsx` が `/calendar` の画面です。

## src/app — 画面とサーバー処理

| 場所 | 役割 |
|---|---|
| `(app)/page.tsx` | フィード画面（トップ） |
| `(app)/calendar/page.tsx` | 供給カレンダー画面 |
| `(app)/mypage/page.tsx` | マイページ |
| `(app)/layout.tsx` | 上のヘッダーと下のタブバー（3画面で共通） |
| `login/` | ログイン画面と、ログイン・新規登録の処理 |
| `auth/callback/route.ts` | メールリンク・Googleログインの戻り先 |
| `api/ingest/route.ts` | 情報取得を実行するAPI（自動更新から呼ばれる） |
| `actions.ts` | タブ作成・アカウント追加など、画面から呼ぶサーバー処理 |

`(app)` のように括弧が付いたフォルダは URL に含まれません。
ヘッダーとタブバーを共通化するためだけのまとまりです。

## src/lib/ingest — 情報を集める部分（このアプリの中心）

14ファイルありますが、役割は5つに分かれます。

| 役割 | ファイル | 内容 |
|---|---|---|
| 取ってくる | `youtube.ts` `x.ts` `website.ts` `fan-x.ts` | 各サービスから投稿・予定を取得 |
| 日付を読む | `schedule-text.ts` | 文章から日付と予定名を抽出（無料・AI不使用） |
| AIに読ませる | `schedule-text-llm.ts` `schedule-website-llm.ts` `fan-schedule-llm.ts` `schedule-vision.ts` | 上で読めなかった時だけ使う（有料） |
| 選別・予算管理 | `schedule.ts` `fan-notable.ts` | どれをAIに回すか、予算が残っているか |
| 全部つなぐ | `run.ts` | 上記を順に呼んでデータベースに保存 |

処理の流れは一本道です。

```
run.ts がアカウントを順に処理
  → 取得（youtube / x / website / fan-x）
  → 予定を抽出（無料の schedule-text → 読めなければ有料のAI）
  → posts（投稿）と tab_events（予定）に保存
```

有料APIには月間の上限をコードで設けてあり、上限に達すると取得を止めます
（`X_MONTHLY_READ_BUDGET` / `VISION_MONTHLY_BUDGET`）。

## src/lib — その他の共通処理

| ファイル | 役割 |
|---|---|
| `supabase/` | データベース接続。`server.ts`は利用者用、`admin.ts`は自動更新用（全データにアクセスできるためサーバー側専用） |
| `wikidata.ts` | タブ名から公式アカウントの候補を検索 |
| `calendar.ts` | カレンダーの日付計算 |
| `notifications.ts` | 通知の集計 |
| `palette.ts` | タブの色 |
| `allowed-emails.ts` | 新規登録を許可制にする判定 |

## src/components — 画面の部品

`ui/` は汎用部品（ボタン・入力欄など）、その他はこのアプリ専用の部品です。
`calendar-grid.tsx`（カレンダー本体）、`post-card.tsx`（投稿1件の表示）、
`tab-settings-dialog.tsx`（タブ設定）が主なものです。

## supabase/migrations — データベース

`0001` から順に実行するとデータベースが作られます。番号順が変更の履歴になっています。
主なテーブルは次の通りです。

| テーブル | 内容 |
|---|---|
| `tabs` | 追いかける対象 |
| `official_accounts` | そのタブに登録された公式アカウント |
| `posts` | 取得した投稿 |
| `tab_events` | カレンダーに出る予定 |
| `api_usage` / `vision_usage` | APIの使用量（上限管理用） |

全テーブルに Row Level Security を設定し、ログインした本人のデータだけが
見えるようにしています。

## 環境構築

必要な環境変数は `.env.local.example` に一覧があります。
APIキーは環境変数で管理し、ソースコードには含めていません。

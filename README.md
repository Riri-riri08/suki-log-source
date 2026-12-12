# Suki-log（スキログ）

推し・作品・チームなど、追いかけている対象の情報を1か所に集め、「次に何があるか」がひと目でわかるアプリ。第4回 全国情報教育コンテスト 応募作品（8月にテック甲子園2026 プロダクト部門へ応募した作品を、講評をもとに作り直したもの）。

**公開URL: https://suki-log.vercel.app**

ログインは `ALLOWED_EMAILS` による許可制。審査用アカウントは応募フォームで別途提出。

## 作り方（AIの使い方）

- **自分で書いたところ**: データベース（Supabase）まわりと、AI（Claude Haiku）に日付を読ませるつなぎ込み。
- **Claude Code に作ってもらったところ**: 画面（Next.js・React）。そのほか、自分の力では難しかったところも Claude Code に手伝ってもらいました。
- 何を作るか、どの案を選ぶか、直すかどうかは自分で決め、本番で動きを確かめています。

## 技術構成

| | |
|---|---|
| 言語・フレームワーク | Next.js 16 (App Router) / React 19 / TypeScript 5 / Node.js 24 |
| UI | Tailwind CSS 4 / Base UI / shadcn/ui / lucide-react |
| データベース・認証 | Supabase (PostgreSQL / Auth / Row Level Security) |
| 外部API | YouTube Data API v3 / X API v2 / Anthropic API (Claude Haiku) / Wikidata API |
| インフラ | Vercel（ホスティング）/ Supabase pg_cron（3時間おきの定期実行）/ GitHub Actions（push ごとの型チェック・lint・テスト） |

コードの置き場所と役割は **[STRUCTURE.md](STRUCTURE.md)** に書いています。

**開発時の注意**: Next.js 16 は以前のバージョンから API・規約・ファイル構成が変わっています。`middleware.ts` ではなく `src/proxy.ts` を使うなど、独自の決まりがあるので `node_modules/next/dist/docs/` を確認してから書いてください。

## ログインとデータの分離

メールアドレス＋パスワード、またはメールに届くリンクの2通りでログインできます（`src/proxy.ts` が未ログインのリクエストを `/login` に飛ばす）。

全テーブルに Row Level Security を設定し、`auth.uid()` でユーザーごとにデータを分離しています。ポリシーの中身は `0001_init.sql` / `0002_milestones.sql` / `0005_reintroduce_auth.sql` を参照。

情報の取得（`/api/ingest`）だけは service role キーで全ユーザー分をまとめて実行します。ユーザーごとの取得コスト分離は、今回の範囲外として意図的に後回しにしています。

## 対応プラットフォーム

| | 状態 | 理由 |
|---|---|---|
| YouTube | ✅ 対応 | Data API v3（ハンドル解決のみ）＋ キー不要のRSSフィード。どちらも無料 |
| X (Twitter) | ✅ 対応・上限つき | 2026年2月以降 無料枠なし。従量課金のため `X_MONTHLY_READ_BUDGET` で月間上限を強制 |
| 公式サイト | ✅ 対応 | ページを取得して本文から日程を抽出 |
| Instagram | ⛔ 未対応 | Graph API は自分が管理するアカウントしか読めず、他アカウントには Meta の審査が必要 |
| TikTok | ⛔ 未対応 | 2026年時点で実用的な第三者向けAPIが存在しない（Research API は学術用途のみ） |

未対応のプラットフォームを登録した場合は、黙って失敗させず「未対応」と表示します。

## 予定を自動で集める仕組み

カレンダーに載る予定は、4つの経路で自動的に集まります（`src/lib/ingest/`）。アイドル専用ではなく、人物・グループ・作品・ゲーム・チーム・配信者のどれでも同じ処理が動きます。

**1. 公式アカウントの投稿本文**
まず無料の文字解析（`schedule-text.ts`）で日付とキーワードを探します。「8/10〜8/14」のような期間、「21時から」のような時刻にも対応。キーワード表では拾いきれない書き方に備えて、見つからなかった時だけAIに読ませます（`schedule-text-llm.ts`）。

**2. ファンの投稿（Xの検索結果）**
公式が告知していない出演情報などを拾います。ただし**投稿そのものはフィードに出さず、予定だけをカレンダーに反映**します。チケット交換・同行募集・個人的なお願いといった投稿は、内容に日付が含まれていても除外します（`fan-notable.ts`）。他人の個人的な事情をアプリに晒さないための判断です。

**3. 公式サイト**
登録されたURLを取得し、本文から日程を抽出します（`website.ts`）。トップページはニュース一覧であることが多いため、`/schedule/` などの予定表ページを自動で探して、そちらを優先します。取得のたびに前回の分を入れ替えるので、サイト側の変更がそのまま反映されます。

**4. 投稿画像**
文章がなく画像だけで告知された日程を、AIの画像認識で読み取ります（`schedule-vision.ts`）。`ANTHROPIC_API_KEY` 未設定なら実行しません。

いずれの経路も、1つの投稿につき1回しか処理しません（`posts.schedule_checked`）。再取得で二重に課金されることはありません。

**費用の管理**: 有料APIは呼び出しごとに「実際に課金されたか」を確認し、残高切れやキー不正で拒否された分は上限を消費しません。以前、残高0の状態で拒否された呼び出しが「使用済み」として数えられ、1度も成功しないまま月の上限を使い切った不具合があったため、その対策です。

## 環境構築

外部サービスのアカウント作成と支払い設定は、利用者自身の作業です。

1. **Supabase**: [supabase.com](https://supabase.com) で無料プロジェクトを作成し、SQL Editor で `supabase/migrations/` のSQLを `0001` から順に実行。Project Settings → API から URL・anon key・service role key を控える。無料プランは1週間ほど使わないと自動停止するので、繋がらない時はまずダッシュボードを確認。
2. **Supabase の認証設定**: Authentication → URL Configuration で Site URL に公開URLを設定し、Redirect URL に `<公開URL>/auth/callback` と `http://localhost:3000/auth/callback` を追加。
3. **YouTube Data API v3**: Google Cloud でプロジェクトを作り、APIを有効化してキーを発行（無料・1日1万ユニット）。
4. **X API**: [developer.x.com](https://developer.x.com) で従量課金プランのアプリを作成（支払い方法の登録が必要）。bearer token を控え、月に使ってよい金額を読み取り回数に換算して `X_MONTHLY_READ_BUDGET` に設定（2026年時点で1回 $0.005）。
5. **Anthropic API**（任意）: [console.anthropic.com](https://console.anthropic.com) でキーを発行。未設定ならAIを使う処理だけがスキップされ、他は通常どおり動きます。
6. `.env.local.example` を `.env.local` にコピーして値を入れる。`INGEST_SECRET` は自分で生成（`openssl rand -hex 32`）。
7. **公開前に登録を制限する**: 公開URLで誰でもアカウントを作れる状態だと、共有の API 予算を第三者に使われます。`ALLOWED_EMAILS` に許可するメールアドレスをカンマ区切りで設定してください。ログイン方法によらず1か所で判定しています（`src/lib/allowed-emails.ts`）。

```bash
cp .env.local.example .env.local
npm install
npm run dev
```

8. **デプロイ**: リポジトリを Vercel に接続し、同じ環境変数を設定（`NEXT_PUBLIC_SITE_URL` は Vercel のURL）。
9. **定期実行**: Supabase で pg_cron と pg_net を有効にし、`INGEST_SECRET` を Vault に入れて、3時間おきに `/api/ingest` を POST するジョブを登録します（GitHub Actions の schedule は時刻どおりに動かなかったため）。`.github/workflows/ingest.yml` は手動で動かすときに使います。画面の「更新する」ボタンからも実行できます。
10. **テスト**: `npm test`（日付の読み取りなど。Node.js だけで動きます）

## 環境変数

すべて `.env.local.example` に一覧があります。APIキーはソースコードに含めていません。

## データ構成

`supabase/migrations/0001_init.sql` を参照。`tabs`（追いかける対象）→ `official_accounts`（情報源）→ `posts`（取得した投稿）が基本の流れで、予定は `tab_events`、APIの使用量は `api_usage` / `vision_usage` で管理しています。

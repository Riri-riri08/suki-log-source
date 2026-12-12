# スキログ（Suki-log）

推しの予定を、YouTube や公式サイトの投稿から集めてカレンダーにする Web アプリです。
第4回 全国情報教育コンテストに応募しています。8月にテック甲子園に出したものを、講評をもとに作り直しました。

公開URL: https://suki-log.vercel.app

ログインできるのは招待した人だけです。審査用のアカウントは応募用紙に書きました。

## 作り方

データベース（Supabase）と、AI（Claude Haiku）に日付を読ませるところは自分で書きました。
画面や、自分では難しかったところは Claude Code に作ってもらいました。
何を作るか、どう直すかは自分で決めて、本番で動くか確かめています。

## ログインとデータ

ログインは、メールアドレスとパスワードか、メールに届くリンクのどちらかです。ログインしていないと `/login` に戻されます（`src/proxy.ts`）。

データベースの表にはすべて Row Level Security を付けて、自分のデータは自分しか読めないようにしました。設定は `supabase/migrations` の `0001_init.sql`、`0002_milestones.sql`、`0005_reintroduce_auth.sql` にあります。

3時間ごとの取得（`/api/ingest`）だけは、全員の分をまとめて動かすので service role キーを使っています。

コードの場所と役割は [STRUCTURE.md](STRUCTURE.md) にまとめました。

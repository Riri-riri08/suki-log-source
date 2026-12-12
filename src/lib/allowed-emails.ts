// 新規登録を許可制にする。
// パスワード登録・メールリンク・Googleログインはどれも、完了した時点でアカウントが作られてしまう。
// 方法ごとに個別に塞ぐより、どの方法で認証されても最後にこの1箇所で確認する方が漏れが無い
// （特にGoogleログインには「新規作成しない」設定が無い）。

// ALLOWED_EMAILS が空なら誰でも登録できる（開発中はこれ）。
// 公開する前に、自分のメールと審査用アカウントのメールを設定する
const ALLOWED_EMAILS = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isEmailAllowed(email: string | null | undefined): boolean {
  if (ALLOWED_EMAILS.length === 0) return true;
  return Boolean(email) && ALLOWED_EMAILS.includes((email as string).toLowerCase());
}

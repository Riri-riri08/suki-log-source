"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isEmailAllowed } from "@/lib/allowed-emails";

const NOT_ALLOWED_MESSAGE =
  "このメールアドレスではご利用いただけません。心当たりがない場合はお問い合わせください。";

export type SendMagicLinkState = { status: "idle" | "sent" | "error"; message?: string };

export async function sendMagicLink(
  _prevState: SendMagicLinkState,
  formData: FormData,
): Promise<SendMagicLinkState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) {
    return { status: "error", message: "メールアドレスを入力してください。" };
  }
  if (!isEmailAllowed(email)) {
    return { status: "error", message: NOT_ALLOWED_MESSAGE };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      // 上のチェックが通り抜けても、ここでSupabase側が新規アカウント作成を拒否する（二重の防御）
      shouldCreateUser: false,
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
    },
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  return { status: "sent", message: email };
}

export type PasswordAuthState = {
  status: "idle" | "error" | "check-email";
  message?: string;
};

export async function signUpWithPassword(
  _prevState: PasswordAuthState,
  formData: FormData,
): Promise<PasswordAuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { status: "error", message: "メールアドレスとパスワードを入力してください。" };
  }
  if (password.length < 6) {
    return { status: "error", message: "パスワードは6文字以上にしてください。" };
  }
  if (!isEmailAllowed(email)) {
    return { status: "error", message: NOT_ALLOWED_MESSAGE };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
    },
  });

  if (error) {
    // Supabaseは確認メールを送れなかった時、中身の無いエラー（"{}" など）を返してくることがある。
    // そのまま出すと画面に "{}" とだけ表示されて何も分からないので、意味のある文言に置き換える
    const raw = error.message?.trim();
    const useless = !raw || raw === "{}";
    return {
      status: "error",
      message: useless
        ? "登録メールを送信できませんでした。少し時間をおいて再度お試しください（短時間に何度も試すと送信が制限されます）。"
        : raw,
    };
  }

  // メール確認が無効ならこの時点でログイン済みなので、そのまま入る
  if (data.session) {
    redirect("/");
  }

  return {
    status: "check-email",
    message: "確認メールを送りました。メール内のリンクを開くとログインできます（これは最初の1回だけです）。",
  };
}

export async function signInWithPassword(
  _prevState: PasswordAuthState,
  formData: FormData,
): Promise<PasswordAuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { status: "error", message: "メールアドレスとパスワードを入力してください。" };
  }
  // ここでは許可リストを見ない。アカウントが存在する時点で、
  // 「登録時に許可リストを通った」か「持ち主がSupabaseの管理画面で作った」かのどちらかであり、
  // どちらも承認済みだから。ログインまで塞ぐと、審査用など自分で用意したアカウントが使えなくなる。
  // 新規作成の入口（上の2つの関数とauth/callback）は許可制のまま。

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { status: "error", message: "メールアドレスかパスワードが違います。" };
  }

  redirect("/");
}

export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback`,
    },
  });

  if (error || !data.url) {
    throw new Error(error?.message ?? "Google ログインの開始に失敗しました。");
  }

  redirect(data.url);
}

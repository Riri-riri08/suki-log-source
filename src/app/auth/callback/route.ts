import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isEmailAllowed } from "@/lib/allowed-emails";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // メールのリンクを、送った端末とは別の端末で開いた場合に使う。
  // code の方（PKCE）は、リンクを要求したブラウザに残る照合用の値が必要なので、
  // PCで登録してスマホでメールを開くとログインできなかった
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const next = searchParams.get("next") ?? "/";

  if (code || tokenHash) {
    const supabase = await createClient();
    const { error, data } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({
          token_hash: tokenHash!,
          type: (otpType as "magiclink" | "email" | "recovery" | null) ?? "magiclink",
        });
    if (!error) {
      // メールリンクもGoogleログインも、ここを通った時点でアカウントが作られる。
      // 両方が必ず通る唯一の場所なので、ここで許可制の確認をする
      if (!isEmailAllowed(data.user?.email)) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=not_allowed`);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login`);
}

import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SetupNotice } from "@/components/setup-notice";
import { AuthMethods } from "./auth-methods";
import { signInWithGoogle } from "./actions";
import { SUBMIT_CLASS } from "./field";

export default function LoginPage() {
  if (!isSupabaseConfigured()) {
    return <SetupNotice />;
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-sm flex-col px-6 pt-2 pb-8">
      <div className="flex h-11 items-center">
        <span className="font-heading text-heading font-bold">スキログ</span>
      </div>

      {/* はじめの案内と同じで、上下の真ん中に寄せる。
          上に寄せると下のリンクが画面の端に貼り付いて押しづらい */}
      <div className="flex flex-1 flex-col justify-center gap-9 py-6">
        {/* はじめの案内と同じ言い方にしている。入る前と入った後で約束が変わると迷う */}
        <div className="flex flex-col gap-3">
          <h1 className="font-heading text-display leading-[1.35] font-bold">
            推しの予定が
            <br />
            勝手に集まる
          </h1>
          <p className="text-body leading-[1.7] text-pretty text-ink-2">
            YouTube・X・公式サイトの投稿から日付を読み取って、カレンダーに並べます。あなたが入力する必要はありません。
          </p>
        </div>

        <div className="flex flex-col gap-6">
          <AuthMethods />

          {/* Googleログインは Supabase 側でプロバイダを有効にして初めて動く。
              未設定のまま出しておくと、押した人がエラー画面に飛ばされるだけなので、
              設定済みだと明示された時だけ表示する */}
          {process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED === "true" && (
            <>
              <div className="flex items-center gap-3 text-caption text-ink-3">
                <span className="h-px flex-1 bg-border" />
                または
                <span className="h-px flex-1 bg-border" />
              </div>

              <form action={signInWithGoogle}>
                <button
                  type="submit"
                  className={
                    SUBMIT_CLASS +
                    " bg-card text-foreground shadow-[inset_0_0_0_1.5px_var(--border)]"
                  }
                >
                  Google で続ける
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

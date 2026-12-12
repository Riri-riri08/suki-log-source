"use client";

import { useActionState, useState } from "react";
import { Field, SUBMIT_CLASS } from "./field";
import {
  signInWithPassword,
  signUpWithPassword,
  type PasswordAuthState,
} from "./actions";

const initialState: PasswordAuthState = { status: "idle" };

export function PasswordForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const action = mode === "signin" ? signInWithPassword : signUpWithPassword;
  const [state, formAction, pending] = useActionState(action, initialState);

  if (state.status === "check-email") {
    return <p className="text-body leading-[1.7]">{state.message}</p>;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Field id="pw-email" label="メールアドレス" name="email" type="email" required placeholder="you@example.com" />
      <Field
        id="pw-password"
        label="パスワード"
        name="password"
        type="password"
        required
        minLength={6}
        autoComplete={mode === "signin" ? "current-password" : "new-password"}
        placeholder="6文字以上"
      />
      {state.status === "error" && <p className="text-caption text-destructive">{state.message}</p>}
      <button type="submit" disabled={pending} className={SUBMIT_CLASS + " mt-1"}>
        {pending ? "処理中…" : mode === "signin" ? "ログイン" : "アカウントを作成"}
      </button>
      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="h-11 text-center text-caption text-ink-2"
      >
        {mode === "signin"
          ? "アカウントをお持ちでない方はこちら"
          : "すでにアカウントをお持ちの方はこちら"}
      </button>
    </form>
  );
}

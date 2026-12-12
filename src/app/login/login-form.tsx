"use client";

import { useActionState } from "react";
import { Field, SUBMIT_CLASS } from "./field";
import { sendMagicLink, type SendMagicLinkState } from "./actions";

const initialState: SendMagicLinkState = { status: "idle" };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(sendMagicLink, initialState);

  if (state.status === "sent") {
    return (
      <p className="text-body leading-[1.7]">
        {state.message} 宛にログインリンクを送信しました。
        <br />
        <span className="font-bold">
          今このページを開いているのと同じパソコン・同じブラウザで
        </span>
        メールを開き、「Sign in」リンクをタップしてください（スマホでメールを確認して開くと失敗します）。
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Field id="email" label="メールアドレス" name="email" type="email" required placeholder="you@example.com" />
      {state.status === "error" && <p className="text-caption text-destructive">{state.message}</p>}
      <button type="submit" disabled={pending} className={SUBMIT_CLASS + " mt-1"}>
        {pending ? "送信中…" : "ログインリンクを送る"}
      </button>
    </form>
  );
}

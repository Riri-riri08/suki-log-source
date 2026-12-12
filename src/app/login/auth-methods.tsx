"use client";

import { useState } from "react";
import { PasswordForm } from "./password-form";
import { LoginForm } from "./login-form";

export function AuthMethods() {
  const [method, setMethod] = useState<"password" | "link">("password");

  return (
    <div className="flex flex-col gap-3">
      {method === "password" ? <PasswordForm /> : <LoginForm />}
      <button
        type="button"
        onClick={() => setMethod(method === "password" ? "link" : "password")}
        className="h-11 text-center text-caption text-ink-3"
      >
        {method === "password"
          ? "パスワードを使わず、メールのリンクでログイン"
          : "パスワードでログイン"}
      </button>
    </div>
  );
}

export function SetupNotice() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-subhead font-medium text-foreground">
        Supabase がまだ設定されていません
      </p>
      <p className="text-subhead text-muted-foreground">
        <code className="rounded bg-muted px-1 py-0.5 text-meta">.env.local</code>{" "}
        に <code className="rounded bg-muted px-1 py-0.5 text-meta">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
        と <code className="rounded bg-muted px-1 py-0.5 text-meta">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
        を設定してください。必要な値は .env.local.example にあります。
      </p>
    </div>
  );
}

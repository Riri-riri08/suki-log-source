import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 同じWi-Fiのスマホから開発サーバーを見るための設定。
  // Next.jsは、ここに書いていないホストからの開発中のリクエストを既定で拒否する。
  // MacのIPはWi-Fiに繋ぎ直すと変わることがあるので、その時は書き換える
  allowedDevOrigins: ["192.168.1.140"],
};

export default nextConfig;

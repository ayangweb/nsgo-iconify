"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="error-page">
      <span className="eyebrow">NSGO ICONIFY</span>
      <h1>暂时无法打开图标工作台</h1>
      <p>请检查网络连接后重试。你的收藏仍保存在当前浏览器中。</p>
      <Button onClick={reset}>重新加载</Button>
    </main>
  );
}

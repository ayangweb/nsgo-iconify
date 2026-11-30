import Link from "next/link";

export default function NotFound() {
  return (
    <main className="error-page">
      <span className="eyebrow">404 · ICON NOT FOUND</span>
      <h1>这个页面暂时没有图标</h1>
      <p>回到工作台，换个关键词继续探索。</p>
      <Link href="/" className="plain-button">
        探索全部图标
      </Link>
    </main>
  );
}

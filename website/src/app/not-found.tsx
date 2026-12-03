import { getTranslations } from "next-intl/server";
import Link from "@/components/progress-link";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getTranslations("NotFound");
  return (
    <main className="error-page">
      <span className="eyebrow">{t("eyebrow")}</span>
      <h1>{t("title")}</h1>
      <p>{t("description")}</p>
      <Button asChild>
        <Link href="/">{t("explore")}</Link>
      </Button>
    </main>
  );
}

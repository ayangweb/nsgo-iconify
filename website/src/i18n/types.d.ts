import type { AppLocale } from "./config";
import type messages from "../../messages/zh-CN.json";

declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale;
    Messages: typeof messages;
  }
}

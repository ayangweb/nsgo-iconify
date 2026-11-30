"use server";

import { cookies } from "next/headers";
import { isLocale, localeCookie, localeMaxAge } from "./config";

export async function setLocale(locale: unknown) {
  if (!isLocale(locale)) throw new Error("Unsupported locale");
  (await cookies()).set(localeCookie, locale, {
    path: "/",
    maxAge: localeMaxAge,
    sameSite: "lax",
  });
}

import { expect, test } from "@playwright/test";

// Hold hydration itself, rather than hoping to catch a flash on a fast machine.
for (const saved of ["light", "dark", "system"] as const) {
  test(`${saved} is correct and enabled before hydration and after reload`, async ({ page, context, baseURL }, testInfo) => {
    await page.emulateMedia({ colorScheme: saved === "light" ? "dark" : "light" });
    await context.setStorageState({ cookies: [], origins: [{
      origin: baseURL!, localStorage: [{ name: "nsgo-iconify:theme", value: saved }],
    }] });
    await page.addInitScript(() => {
      const frames: string[] = [];
      Object.assign(window, { __themeFrames: frames });
      function sample() {
        const trigger = document.querySelector<HTMLButtonElement>('button[aria-label="主题"]');
        if (trigger) {
          const icons = [...trigger.querySelectorAll("svg")]
            .filter((icon) => getComputedStyle(icon).display !== "none")
            .map((icon) => icon.classList.contains("lucide-sun") ? "light" : icon.classList.contains("lucide-moon") ? "dark" : "system");
          const frame = `${trigger.disabled}:${icons.join(",")}`;
          if (frames.at(-1) !== frame) frames.push(frame);
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });

    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && /hydrat|server.rendered|didn.t match/i.test(message.text())) {
        errors.push(message.text());
      }
    });

    for (const reload of [false, true]) {
      let resume!: () => void;
      const hydration = new Promise<void>((resolve) => { resume = resolve; });
      await page.route("**/_next/static/**/*.js", async (route) => {
        await hydration;
        await route.continue();
      });
      try {
        if (reload) await page.reload({ waitUntil: "commit" });
        else await page.goto("/", { waitUntil: "commit" });

        const trigger = page.getByRole("button", { name: "主题", exact: true });
        await expect(trigger).toBeVisible();
        await expect(trigger).toBeEnabled();
        const icon = saved === "light" ? "sun" : saved === "dark" ? "moon" : "monitor";
        await expect(trigger.locator("svg:visible")).toHaveCount(1);
        await expect(trigger.locator("svg:visible")).toHaveClass(new RegExp(`lucide-${icon}`));
        await expect(page.locator("html")).toHaveClass(new RegExp(saved === "dark" || saved === "light" ? saved : "light"));
        if (!reload) await page.screenshot({ path: testInfo.outputPath(`${saved}-before-hydration.png`) });
      } finally {
        resume();
        await page.unrouteAll({ behavior: "wait" });
      }

      const trigger = page.getByRole("button", { name: "主题", exact: true });
      await trigger.click();
      await expect(page.getByRole("menuitemradio", {
        name: saved === "light" ? "浅色" : saved === "dark" ? "深色" : "跟随系统",
        exact: true,
      })).toHaveAttribute("aria-checked", "true");
      await page.keyboard.press("Escape");
      expect(await page.evaluate(() => Reflect.get(window, "__themeFrames"))).toEqual([`false:${saved}`]);
      expect(await page.evaluate(() => localStorage.getItem("nsgo-iconify:theme"))).toBe(saved);
    }
    expect(errors).toEqual([]);
  });
}

test("theme choices update the icon, persist across reload and synchronize tabs", async ({ page, context }) => {
  await page.goto("/");
  const other = await context.newPage();
  await other.goto("/");
  const trigger = page.getByRole("button", { name: "主题", exact: true });
  for (const [mode, label, icon] of [["dark", "深色", "moon"], ["light", "浅色", "sun"], ["system", "跟随系统", "monitor"]]) {
    await trigger.click();
    await page.getByRole("menuitemradio", { name: label, exact: true }).click();
    for (const target of [page, other]) {
      await expect(target.getByRole("button", { name: "主题", exact: true }).locator("svg:visible"))
        .toHaveClass(new RegExp(`lucide-${icon}`));
      await expect(target.locator("html")).toHaveAttribute("data-theme-preference", mode);
    }
    await page.reload();
    await expect(trigger.locator("svg:visible")).toHaveClass(new RegExp(`lucide-${icon}`));
    await trigger.click();
    await expect(page.getByRole("menuitemradio", { name: label, exact: true })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
  }
});

test("unavailable storage keeps the theme control usable", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage blocked"); } });
  });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "主题", exact: true });
  await expect(trigger).toBeEnabled();
  await expect(trigger.locator("svg:visible")).toHaveClass(/lucide-monitor/);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await trigger.click();
  await page.getByRole("menuitemradio", { name: "浅色", exact: true }).click();
  await expect(trigger.locator("svg:visible")).toHaveClass(/lucide-sun/);
  await expect(page.locator("html")).toHaveClass(/light/);
});

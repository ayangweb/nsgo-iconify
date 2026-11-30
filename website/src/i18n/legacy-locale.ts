import { localeCookie, localeMaxAge } from "./config";

// One-time migration only: old localStorage preferences cannot be read by SSR.
// Run synchronously in <head>, before any body content can paint. A valid cookie
// is authoritative. If storage/cookies are blocked, leave the page usable.
export const legacyLocaleScript = `(() => {
  try {
    if (document.cookie.split('; ').some(c => /^${localeCookie}=(zh-CN|en-US)$/.test(c))) return;
    const stored = localStorage.getItem('nsgo-iconify:locale');
    const locale = stored === 'zh' ? 'zh-CN' : stored === 'en' ? 'en-US' : null;
    if (!locale) return;
    document.cookie = '${localeCookie}=' + locale + '; Path=/; Max-Age=${localeMaxAge}; SameSite=Lax';
    if (!document.cookie.split('; ').includes('${localeCookie}=' + locale)) return;
    try { localStorage.removeItem('nsgo-iconify:locale'); } catch {}
    if (locale === 'en-US') {
      document.documentElement.style.visibility = 'hidden';
      location.reload();
    }
  } catch {}
})();`;

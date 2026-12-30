/**
 * Opens an external URL safely in the in-app browser when available on Capacitor
 * native platforms, falling back to a new tab anchor click on the web.
 */
export function openExternalUrl(rawUrl: string): void {
  const url = (rawUrl || '').trim();
  if (!url) return;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return;
  }

  const safeHref = parsed.toString();
  if (typeof window === 'undefined') return;

  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: {
          Browser?: { open?: (opts: { url: string }) => Promise<void> };
        };
      };
    }
  ).Capacitor;

  if (cap?.isNativePlatform?.() && typeof cap.Plugins?.Browser?.open === 'function') {
    void cap.Plugins.Browser.open({ url: safeHref }).catch(() => {
      triggerAnchorNavigation(safeHref);
    });
    return;
  }

  triggerAnchorNavigation(safeHref);
}

function triggerAnchorNavigation(href: string): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

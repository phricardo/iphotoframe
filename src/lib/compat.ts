/**
 * Feature flags for old browsers (iPad 2 / Safari 9) that CSS alone cannot detect.
 * Adds classes to <html> so stylesheets can apply fallbacks only where needed.
 */

/** Flexbox `gap` (Safari < 14.1 ignores it). `@supports` cannot tell flex gap from grid gap. */
function supportsFlexGap(): boolean {
  const flex = document.createElement('div');
  flex.style.display = 'flex';
  flex.style.flexDirection = 'column';
  flex.style.rowGap = '1px';
  flex.appendChild(document.createElement('div'));
  flex.appendChild(document.createElement('div'));
  document.body.appendChild(flex);
  const ok = flex.scrollHeight === 1;
  flex.parentNode!.removeChild(flex);
  return ok;
}

export function markCompat(): void {
  try {
    if (!supportsFlexGap()) document.documentElement.className += ' no-flex-gap';
  } catch {
    /* detection is best-effort */
  }
}

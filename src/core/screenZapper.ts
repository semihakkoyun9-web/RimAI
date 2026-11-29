export interface ZappedEntry {
  id: string;
  element: HTMLElement;
  previousDisplay: string;
  label: string;
  zappedAt: string;
}

/**
 * Checks whether an element belongs to RimAI's own protected UI (drawer, handle, HUD)
 * so the user cannot accidentally zap the RimAI toolbox itself.
 */
export function isProtectedRimAIElement(el: Element | null): boolean {
  if (!el) return true;
  if (el === document.documentElement || el === document.body) return true;
  if (el.id === 'root' || el.tagName === 'MAIN') return true;
  if (el.closest('[data-rimai-protected="true"]')) return true;
  if (el.querySelector('[data-rimai-protected="true"]')) return true;
  return false;
}

export function describeElementForLabel(el: HTMLElement): string {
  const customName = el.getAttribute('data-zap-label');
  if (customName) return customName;

  const aria = el.getAttribute('aria-label');
  if (aria) return aria.slice(0, 32);

  const text = el.innerText?.trim().replace(/\s+/g, ' ');
  if (text && text.length > 0) {
    return text.length > 28 ? `${text.slice(0, 28)}…` : text;
  }

  return `<${el.tagName.toLowerCase()}> öğesi`;
}

export function zapElement(el: HTMLElement): ZappedEntry {
  const previousDisplay = el.style.display;
  el.style.display = 'none';
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    element: el,
    previousDisplay,
    label: describeElementForLabel(el),
    zappedAt: new Date().toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}

export function restoreZappedEntry(entry: ZappedEntry): void {
  if (entry.element) {
    entry.element.style.display = entry.previousDisplay;
  }
}

export function restoreAllZappedEntries(entries: ZappedEntry[]): void {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    restoreZappedEntry(entries[i]);
  }
}

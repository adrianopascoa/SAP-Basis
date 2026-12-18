export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function copyRichContentToClipboard(
  plainText: string,
  html?: string
): Promise<boolean> {
  const hasPlain = Boolean(plainText);
  const hasHtml = Boolean(html && html.trim());
  if (!hasPlain && !hasHtml) return false;

  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof ClipboardItem !== 'undefined' &&
      navigator.clipboard?.write
    ) {
      const payload: Record<string, Blob> = {};
      if (hasPlain) {
        payload['text/plain'] = new Blob([plainText], { type: 'text/plain' });
      }
      if (hasHtml && html) {
        payload['text/html'] = new Blob([html], { type: 'text/html' });
      }
      await navigator.clipboard.write([new ClipboardItem(payload)]);
      return true;
    }
  } catch {
    // Fall back to writeText below
  }

  return copyTextToClipboard(plainText);
}

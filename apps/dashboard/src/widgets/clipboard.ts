/**
 * Clipboard write helper shared by embed-copy surfaces.
 *
 * Uses the async Clipboard API when available and falls back to textarea
 * selection for insecure or older browsing contexts. Throws when neither path
 * succeeds so callers never report a copy that did not happen.
 */
export async function writeTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const helper = document.createElement('textarea');
  helper.value = text;
  helper.setAttribute('readonly', '');
  helper.style.position = 'fixed';
  helper.style.opacity = '0';
  document.body.appendChild(helper);
  helper.select();
  const copied = document.execCommand('copy');
  helper.remove();
  if (!copied) {
    throw new Error('Clipboard copy is unavailable in this browsing context.');
  }
}

const TITLE = 'Buck Run: Open Season';
const URL = 'https://forgerdigitalsolutions.com/arcade/buck-run/';
const format = (value: number) => Math.round(value).toLocaleString('en-US');
type ShareResult = { kind: 'shared' | 'cancelled' | 'copied' } | { kind: 'select'; text: string };
export async function shareRunScore(score: number, distanceM: number, browser: Navigator): Promise<ShareResult> {
  const text = `I scored ${format(score)} in ${TITLE} and made it ${format(distanceM)} m. It's hunting season. You're the target.`;
  const data = { title: TITLE, text, url: URL };
  try {
    if (typeof browser.share === 'function' && (typeof browser.canShare !== 'function' || browser.canShare(data))) {
      await browser.share(data);
      return { kind: 'shared' };
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return { kind: 'cancelled' };
  }
  const fullText = `${text} ${URL}`;
  try {
    if (browser.clipboard?.writeText) {
      await browser.clipboard.writeText(fullText);
      return { kind: 'copied' };
    }
  } catch {
    // Let the player copy the text manually if clipboard permission is denied.
  }
  return { kind: 'select', text: fullText };
}

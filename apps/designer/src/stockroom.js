/* Asks the Windows app for LineCraft's stock (apps/desktop/src-tauri/src/stock.rs). It reads the
   partner site in a window where the owner signed in; this page never sees that site, the password or
   the prices there. In a browser there is nobody to ask. */
const DOOR = 'https://stock.localhost/';

/* Only the app hands over private files */
export const canAsk = () => !!globalThis.CABINET_STUDIO_FILES;

/* state: 'ok', 'signin' (nobody is signed in), 'closed' (the sign-in window was closed) or 'offline' */
async function talk(what, body, seconds) {
  try {
    const r = await fetch(DOOR + what, {
        method: 'POST',
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(seconds * 1000),
      }),
      o = await r.json();
    return ['ok', 'signin', 'closed'].includes(o?.state) ? o : { state: 'offline' };
  } catch {
    return { state: 'offline' };
  }
}
/* codes: only these items; none: everything */
export const askStock = (codes = []) => talk('ask', codes, 150);
/* Shows LineCraft's own sign-in page and waits until the owner is done */
export const signIn = () => talk('signin', [], 15 * 60);

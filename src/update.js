// ============================================================================
//  UPDATE NOTICE — only ever active in the single-file build.
// ============================================================================
//  A downloaded file is a snapshot: it cannot update itself, and someone can
//  happily play a months-old copy without ever knowing. This does the one thing
//  a file honestly can — tell its owner that a newer one exists, and link to it.
//
//  The hosted version never runs this: a URL is always the latest by definition.
//  Injected by build/build-single-file.mjs; absent otherwise, so the normal
//  build makes no network requests at all.
// ============================================================================

export async function checkForUpdate() {
  const url = globalThis.__BULLTOSHI_MANIFEST__;
  const current = globalThis.__BULLTOSHI_VERSION__;
  if (!url || !current) return null;              // hosted build: nothing to do

  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const manifest = await res.json();
    if (!manifest?.version || manifest.version === current) return null;
    return manifest;
  } catch {
    return null;                                   // offline is a normal state
  }
}

/** Renders an unobtrusive banner on the title screen. */
export function showUpdateBanner(manifest, current) {
  const host = document.getElementById('boot-actions');
  if (!host || document.getElementById('update-banner')) return;
  const el = document.createElement('div');
  el.id = 'update-banner';
  el.style.cssText = 'margin-top:14px;padding:10px 14px;border:2px solid #e8c45a;' +
    'background:rgba(232,196,90,.12);max-width:420px;font-size:11px;line-height:1.6;color:#e8ecf5';
  const notes = String(manifest.notes || '').slice(0, 160);
  el.innerHTML =
    `<b style="color:#e8c45a">A newer version is available (${escape_(manifest.version)})</b><br>` +
    `You are playing ${escape_(current)}.` +
    (notes ? `<br><span style="color:#93a0bb">${escape_(notes)}</span>` : '') +
    `<br><a id="update-link" href="${encodeURI(manifest.download || '#')}" target="_blank" rel="noopener"
        style="color:#e8c45a">Download the new file →</a>` +
    `<br><span style="color:#93a0bb">Your progress is saved in this browser, not in the file, so it carries over.</span>`;
  host.appendChild(el);
}

function escape_(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

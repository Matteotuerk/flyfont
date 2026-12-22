// Ductus – Bilder in der Schriftübersicht (Handbuch B69): bei View › Show Image, leere Glyphen zeigen ihr Bild immer
import { app } from './app.js';
import { tileUnderHooks } from './fontview.js';
import { imageEl } from './editextras.js';
export function initOverviewImages() { if (typeof window !== 'undefined') window.__ffOvImg = { hooks: tileUnderHooks };
  tileUnderHooks.push((ctx, g, T, s, r, hasPaths) => {
    const L = g.layers && g.layers[app.master]; const im = L && L.image; if (!im) return; if (hasPaths && app.settings.showImage === false) return;
    const el = imageEl(im); if (!el) return; const a = (im.angle || 0) * Math.PI / 180; const O = T([im.x, im.y]), X = T([im.x + Math.cos(a), im.y + Math.sin(a)]);
    const sc = Math.hypot(X[0] - O[0], X[1] - O[1]); const ang = Math.atan2(X[1] - O[1], X[0] - O[0]);
    ctx.save(); ctx.globalAlpha = hasPaths ? Math.min(0.5, im.alpha ?? 0.5) : 0.85; ctx.translate(O[0], O[1]); ctx.rotate(ang); ctx.scale(sc * im.sx, sc * im.sy); ctx.translate(0, -el.naturalHeight); ctx.drawImage(el, 0, 0); ctx.restore();
  });
}

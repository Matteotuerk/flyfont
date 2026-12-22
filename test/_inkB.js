// Hilfe für Tests: Tinte in einem Bereich der Seite per Bildschirmfoto messen (Text Preview setzt den Text im Textfeld mit der eigenen Schrift)
module.exports.inkOf = async (p, sel) => {
  const r = await p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, sel); if (!r || r.w < 1 || r.h < 1) return { k: 0, col: 0, x0: 0, x1: -1, y1: -1, w: 0, h: 0 };
  const b64 = await p.screenshot({ encoding: 'base64', clip: { x: r.x, y: r.y, width: r.w, height: r.h } });
  return p.evaluate(async (src) => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let k = 0, col = 0, x0 = 1e9, x1 = -1, y1 = -1;
    for (let i = 0; i < d.length; i += 4) { const R = d[i], G = d[i + 1], B = d[i + 2]; if (Math.max(R, G, B) - Math.min(R, G, B) > 60) col++; if (R < 100 && G < 100 && B < 100) { k++; const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py > y1) y1 = py; } }
    return { k, col, x0, x1, y1, w: c.width, h: c.height }; }, b64);
};

// Extra „Live-Anwendung“: die frisch gebaute Schrift in echten Anwendungen – Plakat, Webseite, App.
// Erzeugt eine eigenständige HTML-Seite (Schrift eingebettet). Texte sind direkt anklickbar und änderbar.
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const SHOWCASE_THEMES = {
  hell: { bg: '#f6f4ef', fg: '#141414', accent: '#e4572e', soft: '#e9e5dc' },
  dunkel: { bg: '#111214', fg: '#f3f1ea', accent: '#f2c14e', soft: '#24262b' },
  farbe: { bg: '#2f3bd6', fg: '#fff7e8', accent: '#ffcf3f', soft: '#4150e6' },
};
function b64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = ''; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s);
}
export function showcaseHTML(fontBytes, o = {}) {
  const fam = 'GWShow', t = SHOWCASE_THEMES[o.theme] || SHOWCASE_THEMES.hell, kind = o.kind || 'plakat';
  const name = esc(o.family || 'Meine Schrift'), head = esc(o.headline || 'Hamburgefonstiv'), text = esc(o.text || 'Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich. Franz jagt im komplett verwahrlosten Taxi quer durch Bayern.');
  const face = '@font-face{font-family:"' + fam + '";src:url(data:font/otf;base64,' + b64(fontBytes) + ') format("opentype");}';
  const base = face + '*{box-sizing:border-box}html,body{margin:0}body{font-family:"' + fam + '",sans-serif;font-kerning:normal;font-feature-settings:"kern","liga","calt";background:' + t.bg + ';color:' + t.fg + ';-webkit-font-smoothing:antialiased}' +
    '[contenteditable]{outline:none}[contenteditable]:hover{box-shadow:0 0 0 1px ' + t.accent + '55}.ui{font-family:system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.hint{position:fixed;right:12px;bottom:10px;font:11px system-ui,sans-serif;opacity:.55}';
  let css = '', body = '';
  if (kind === 'plakat') {
    css = 'body{min-height:100vh;display:flex;justify-content:center;align-items:center;padding:3vh}' +
      '.poster{width:min(92vw,66vh);aspect-ratio:1/1.414;background:' + t.bg + ';border:1px solid ' + t.soft + ';padding:6% 6% 5%;display:flex;flex-direction:column;position:relative;overflow:hidden}' +
      '.k{font-size:clamp(10px,1.6vh,14px);letter-spacing:.04em;text-transform:uppercase;display:flex;justify-content:space-between}' +
      '.h{font-size:clamp(40px,15vh,190px);line-height:.88;margin:auto 0 4%;letter-spacing:-.01em;word-break:break-word}' +
      '.dot{position:absolute;right:-12%;top:18%;width:52%;aspect-ratio:1;border-radius:50%;background:' + t.accent + ';opacity:.9;z-index:0}.h,.k,.p,.f{position:relative;z-index:1}' +
      '.p{font-size:clamp(12px,2vh,20px);line-height:1.3;max-width:80%}.f{margin-top:5%;display:flex;justify-content:space-between;font-size:clamp(10px,1.5vh,13px)}';
    body = '<div class="poster"><div class="dot"></div><div class="k" contenteditable><span>' + name + '</span><span>2027</span></div><div class="h" contenteditable>' + head + '</div><div class="p" contenteditable>' + text + '</div><div class="f" contenteditable><span>Eröffnung 18 Uhr</span><span>Eintritt frei</span></div></div>';
  } else if (kind === 'web') {
    css = '.nav{display:flex;justify-content:space-between;align-items:center;padding:22px 6vw;border-bottom:1px solid ' + t.soft + '}.nav b{font-size:22px}.nav span{margin-left:28px;font-size:16px;opacity:.8}' +
      '.hero{padding:9vh 6vw 6vh;max-width:1200px}.hero h1{font-size:clamp(44px,8vw,120px);line-height:.95;margin:0 0 28px;font-weight:normal;letter-spacing:-.01em}.hero p{font-size:clamp(17px,1.6vw,22px);line-height:1.5;max-width:640px;margin:0 0 32px}' +
      '.btn{display:inline-block;background:' + t.accent + ';color:' + t.bg + ';padding:14px 26px;border-radius:999px;font-size:18px}' +
      '.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;padding:0 6vw 10vh}.card{background:' + t.soft + ';border-radius:16px;padding:26px}.card h3{font-size:30px;margin:0 0 10px;font-weight:normal}.card p{font-size:16px;line-height:1.5;margin:0}';
    body = '<div class="nav"><b contenteditable>' + name + '</b><div contenteditable><span>Arbeiten</span><span>Über uns</span><span>Kontakt</span></div></div>' +
      '<div class="hero"><h1 contenteditable>' + head + '</h1><p contenteditable>' + text + '</p><span class="btn" contenteditable>Jetzt entdecken</span></div>' +
      '<div class="cards"><div class="card"><h3 contenteditable>Regular 0123</h3><p contenteditable>' + text + '</p></div><div class="card"><h3 contenteditable>AVATAR Typo</h3><p contenteditable>Äpfel, Öl und Übermut – fünfzig Ä-Ö-Ü-Wörter für die Probe.</p></div><div class="card"><h3 contenteditable>€ 49,90</h3><p contenteditable>„Gute Schrift ist unsichtbar.“ (Zitat) – 1234567890 & ?!</p></div></div>';
  } else {
    css = 'body{min-height:100vh;display:flex;justify-content:center;align-items:center;gap:40px;padding:30px;flex-wrap:wrap}' +
      '.phone{width:340px;height:700px;border-radius:44px;background:' + t.bg + ';border:10px solid #1b1b1d;box-shadow:0 30px 60px rgba(0,0,0,.25);overflow:hidden;display:flex;flex-direction:column}' +
      '.sb{display:flex;justify-content:space-between;padding:14px 26px 0;font-size:14px}.ttl{font-size:38px;padding:24px 22px 8px;line-height:1}.sub{padding:0 22px 14px;font-size:15px;opacity:.7}' +
      '.item{display:flex;justify-content:space-between;align-items:center;margin:0 16px 10px;padding:16px;background:' + t.soft + ';border-radius:16px}.item b{font-size:18px;font-weight:normal}.item span{font-size:14px;opacity:.7}' +
      '.cta{margin:auto 16px 12px;background:' + t.accent + ';color:' + t.bg + ';text-align:center;padding:16px;border-radius:14px;font-size:18px}.tabs{display:flex;justify-content:space-around;padding:12px 0 22px;border-top:1px solid ' + t.soft + ';font-size:12px}' +
      '.icon{width:120px;height:120px;border-radius:28px;background:' + t.accent + ';color:' + t.bg + ';display:flex;align-items:center;justify-content:center;font-size:64px}';
    body = '<div class="phone"><div class="sb"><span>9:41</span><span>●●● 100 %</span></div><div class="ttl" contenteditable>' + head + '</div><div class="sub" contenteditable>' + name + ' · Heute</div>' +
      '<div class="item"><b contenteditable>Wochenmarkt</b><span contenteditable>08:30</span></div><div class="item"><b contenteditable>Typo-Workshop</b><span contenteditable>14:00</span></div><div class="item"><b contenteditable>Ausstellung „Ä–Z“</b><span contenteditable>19:15</span></div>' +
      '<div class="cta" contenteditable>Ticket kaufen</div><div class="tabs" contenteditable><span>Start</span><span>Suche</span><span>Profil</span></div></div>' +
      '<div class="icon" contenteditable>' + esc((o.headline || 'Ag').slice(0, 2)) + '</div>';
  }
  return '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + name + ' – ' + esc(kind) + '</title><style>' + base + css + '</style></head><body>' + body +
    '<div class="hint ui">Texte anklicken zum Ändern · Glyphs-Werkstatt</div></body></html>';
}

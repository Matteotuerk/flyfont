// Automatische Features: Ziffernsätze (.tf/.osf/.tosf), Hoch/Tief (superior/inferior), ordn, Petite Caps (.pc), aalt gruppiert
import { autoFeaCode } from '../engine/fontbuilder.js'; import { compileFeatures } from '../engine/otlayout.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const names = 'A B N a b o O zero one two one.tf two.tf one.osf one.tosf two.tosf onesuperior twosuperior zeroinferior oneinferior ordfeminine ordmasculine numero A.pc a.pc b.pc f i f_i zero.zero one.numr one.dnom two.numr two.dnom fraction slash'.split(' ');
const r = autoFeaCode(names, ''); const R = (t) => (r.rules[t] || []).join('\n');
ok(/sub one\.tf by one\.tosf/.test(R('onum')) && /sub one\.osf by one\.tosf/.test(R('tnum')), 'tabellarische Mediävalziffern (.tosf) in onum und tnum');
ok(/sub one by onesuperior/.test(R('sups')) && /sub zero by zeroinferior/.test(R('subs')) && /sub zero by zeroinferior/.test(R('sinf')), 'sups/subs/sinf mit Unicode-Hoch-/Tiefziffern');
ok(/\[a A\]' by ordfeminine/.test(R('ordn')) && /N o by numero/.test(R('ordn')), 'ordn: 1a → 1ª, No → №');
ok(/sub a by a\.pc/.test(R('pcap')) && /sub A by A\.pc/.test(R('c2pc')) && /sub B by b\.pc/.test(R('c2pc')), 'Petite Caps: pcap + c2pc (auch über Kleinbuchstaben)');
ok(/sub one from \[[^\]]*one\.osf[^\]]*one\.tosf/.test(R("aalt")) && !/sub one\.tf/.test(R('aalt')), 'aalt fasst alle Ziffernformen beim Grundzeichen zusammen');
ok(/sub f i by f_i/.test(R('liga')) && /zero by zero\.zero/.test(R('zero')) && /FRAC_num/.test(R('frac')), 'liga, zero, frac weiterhin da');
let err = null; try { compileFeatures(r.code, { glyphNames: names }); } catch (e) { err = e.message; } ok(!err, 'Code kompiliert' + (err ? ': ' + err : ''));
// Devanagari
const dn = 'ka-deva kha-deva ssa-deva ja-deva nya-deva ra-deva ta-deva halant-deva nukta-deva k-deva ss-deva t-deva k_ssa-deva k_ss-deva j_nya-deva reph-deva rakar-deva k_ka-deva k_ra-deva t_ra-deva k_t_ra-deva kaNukta-deva'.split(' ');
const rd = autoFeaCode(dn, ''); const D = (t) => (rd.rules[t] || []).join('\n');
ok(/sub ka-deva halant-deva by k-deva/.test(D('half')) && /sub ssa-deva halant-deva by ss-deva/.test(D('half')) && /sub k_ssa-deva halant-deva by k_ss-deva/.test(D('half')), 'half: Halbformen (auch k_ss)');
ok(/sub ka-deva halant-deva ssa-deva by k_ssa-deva/.test(D('akhn')) && /sub ja-deva halant-deva nya-deva by j_nya-deva/.test(D('akhn')), 'akhn: k_ssa, j_nya');
ok(/sub ra-deva halant-deva by reph-deva/.test(D('rphf')) && /sub halant-deva ra-deva by rakar-deva/.test(D('blwf')), 'rphf + blwf (Reph, Rakar)');
ok(/sub ka-deva halant-deva ra-deva by k_ra-deva/.test(D('rkrf')) && /sub k-deva ka-deva by k_ka-deva/.test(D('pres')) && /sub k-deva ta-deva rakar-deva by k_t_ra-deva/.test(D('pres')), 'rkrf/pres: Konjunkte');
ok(/sub ka-deva nukta-deva by kaNukta-deva/.test(D('nukt')), 'nukt: Nukta-Form');
ok(rd.langsys.some(([s]) => s === 'dev2') && rd.langsys.some(([s]) => s === 'deva'), 'Sprachsysteme dev2 + deva');
ok(!/k_ssa/.test(D('liga')), 'Konjunkte nicht in liga');
{ let e = null; try { compileFeatures(rd.code, { glyphNames: dn }); } catch (x) { e = x.message; } ok(!e, 'Devanagari-Code kompiliert' + (e ? ': ' + e : '')); }
// Arabisch
const an = 'beh-ar beh-ar.init beh-ar.medi beh-ar.fina beh-ar.isol lam-ar alef-ar lam_alef-ar'.split(' ');
const ra = autoFeaCode(an, ''); const A = (t) => (ra.rules[t] || []).join('\n');
ok(/sub beh-ar by beh-ar\.init/.test(A('init')) && /beh-ar\.medi/.test(A('medi')) && /beh-ar\.fina/.test(A('fina')) && /beh-ar\.isol/.test(A('isol')), 'Arabisch: init/medi/fina/isol aus Endungen');
ok(/sub lam-ar alef-ar by lam_alef-ar/.test(A('rlig')) && ra.langsys.some(([s]) => s === 'arab'), 'Arabisch: lam_alef in rlig, Sprachsystem arab');
const sy = autoFeaCode('alaph-syriac alaph-syriac.fina alaph-syriac.fin2 alaph-syriac.fin3 alaph-syriac.med2 a a.unic A A.unic'.split(' '), ''); const S = (t) => (sy.rules[t] || []).join('\n');
ok(/alaph-syriac\.fin2/.test(S('fin2')) && /alaph-syriac\.fin3/.test(S('fin3')) && /alaph-syriac\.med2/.test(S('med2')) && sy.langsys.some(([s]) => s === 'syrc'), 'Syrisch: med2/fin2/fin3 aus Endungen, Sprachsystem syrc');
ok(/sub a by a\.unic/.test(S('unic')) && /sub A by A\.unic/.test(S('unic')), 'unic aus .unic');
const order = sy.tags; ok(order.indexOf('fina') < order.indexOf('fin2') || !order.includes('fina'), 'Reihenfolge fina vor fin2: ' + order.join(' '));
/* liga/dlig wie Glyphs: f-Ligaturen in liga, andere lateinische in dlig, .liga erzwingt liga */
{ const w = autoFeaCode('f i l t c s T h f_i f_f_l f_t c_t s_t.liga T_h'.split(' '), ''); const W = (t) => (w.rules[t] || []).join('\n');
  ok(/sub f i by f_i/.test(W('liga')) && /sub f f l by f_f_l/.test(W('liga')) && /sub f t by f_t/.test(W('dlig')), 'Standard-f-Ligaturen in liga, f_t (nicht in der Liste) in dlig');
  ok(/sub c t by c_t/.test(W('dlig')) && /sub T h by T_h/.test(W('dlig')) && !/c_t/.test(W('liga')), 'andere lateinische Ligaturen in dlig');
  ok(/sub s t by s_t\.liga/.test(W('liga')), '.liga erzwingt liga'); }
/* frac aus fertigen Brüchen, subs/sinf teilen */
{ const w = autoFeaCode('one two three four slash fraction onehalf threequarters a a.subs b b.sinf'.split(' '), ''); const W = (t) => (w.rules[t] || []).join('\n');
  ok(/sub one fraction two by onehalf/.test(W('frac')) && /sub one slash two by onehalf/.test(W('frac')) && /sub three fraction four by threequarters/.test(W('frac')), 'frac aus onehalf/threequarters');
  ok(/sub a by a\.subs/.test(W('sinf')) && /sub b by b\.sinf/.test(W('subs')), 'subs/sinf teilen sich Glyphen'); }
// Breiten, hlig, afrc, ornm, Kana, ital/ruby/vrt2 (Handbuch: Automatic Feature Generation)
{ const nn = 'space emspace enspace A A.full a a.half B B.proportional C C.qartwidth D D.thirdwidth longs t longs_t f f_f.hist one two slash oneovertwo bullet A.ornm b b.ornm ka-kata ka-kata.proportional ka-kata.vert x x.vert y y.italic z z.ruby'.split(' ');
  const w = autoFeaCode(nn, ''); const W = (t) => (w.rules[t] || []).join('\n');
  ok(/sub A by A\.full/.test(W('fwid')) && /sub space by emspace/.test(W('fwid')) && /sub a by a\.half/.test(W('hwid')) && /sub space by enspace/.test(W('hwid')), 'fwid/hwid aus .full/.half, Leerzeichen breit');
  ok(/B\.proportional/.test(W('pwid')) && /C\.qartwidth/.test(W('qwid')) && /D\.thirdwidth/.test(W('twid')), 'pwid/qwid/twid');
  ok(/sub longs t by longs_t/.test(W('hlig')) && /sub f f by f_f\.hist/.test(W('hlig')) && !/longs_t/.test(W('liga')), 'hlig: longs und .hist-Ligaturen');
  ok(/sub one slash two by oneovertwo/.test(W('afrc')), 'afrc aus Nut-Brüchen');
  ok(/sub bullet from \[A\.ornm b\.ornm\]/.test(W('ornm')) && /sub A by A\.ornm/.test(W('ornm')), 'ornm über bullet und Buchstaben');
  ok(/ka-kata\.proportional/.test(W('pkna')) && /ka-kata\.vert/.test(W('vkna')) && /x\.vert/.test(W('vrt2')) && /y\.italic/.test(W('ital')) && /z\.ruby/.test(W('ruby')), 'pkna/vkna/vrt2/ital/ruby');
  let e = null; try { compileFeatures(w.code, { glyphNames: nn }); } catch (x) { e = x.message; } ok(!e, 'neuer Code kompiliert' + (e ? ': ' + e : '')); }
process.exit(fails ? 1 : 0);

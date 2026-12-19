// ---------- Tono ----------
const SOST = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const BEM  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const LAT  = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const pc = (nota, alt) => (SOST.indexOf(nota) + (alt === '#' ? 1 : alt === 'b' ? -1 : 0) + 12) % 12;
// Mueve n semitonos todas las notas de un acorde: "D/F#" +2 -> "E/G#", "Em-G//" +3 con bemoles -> "Gm-Bb//"
function mover(acorde, n, bemoles) {
  if (!n) return acorde;
  return acorde.replace(/([A-G])([#b]?)/g, (_, nota, alt) => (bemoles ? BEM : SOST)[((pc(nota, alt) + n) % 12 + 12) % 12]);
}
// ¿El tono de llegada se escribe con bemoles? Sí en F, Bb, Eb, Ab y Db, y en sus relativos menores (Dm, Gm, Cm, Fm, Bbm)
function conBemoles(tono, n) {
  const m = tono.match(/^([A-G])([#b]?)(m(?!aj))?/); if (!m) return false;
  return [5, 10, 3, 8, 1].includes(((pc(m[1], m[2]) + n + (m[3] ? 3 : 0)) % 12 + 12) % 12);
}
const tonoDe = (v, n) => mover(v.key, n, conBemoles(v.key, n));
const cifra = s => st.cif === 'lat' ? s.replace(/([A-G])([#b]?)/g, (_, n, a) => LAT[n] + a) : s;   // "F#m7" -> "Fa#m7"
function cuantoTexto(n) {
  const a = Math.abs(n), enteros = Math.floor(a / 2), medio = a % 2;
  return (n > 0 ? 'subida ' : 'bajada ') + (enteros || '') + (medio ? '½' : '') + (a > 2 ? ' tonos' : ' tono');
}
// Cejilla: el traste (0 a 7) con más acordes abiertos de guitarra
const FACIL = new Set(['C', 'D', 'E', 'G', 'A', 'Am', 'Em', 'Dm']);
function cejillaSugerida(v, n) {
  const ac = [];
  for (const l of v.lines) if (l.t === 'l') for (const s of l.s) if (s[0])
    for (const m of s[0].replace(/([A-Za-z0-9#])\/[A-G][#b]?/g, '$1').matchAll(/([A-G])([#b]?)(m(?!aj))?/g)) ac.push([pc(m[1], m[2]), m[3] ? 'm' : '']);
  let mejor = 0, max = -1;
  for (let k = 0; k <= 7; k++) {
    const p = ac.filter(([r, men]) => FACIL.has(SOST[((r + n - k) % 12 + 12) % 12] + men)).length;
    if (p > max) { max = p; mejor = k; }
  }
  return mejor;
}

// ---------- Estado ----------
// búsqueda, tono por canción, versión elegida, tamaño de letra, velocidad, cejilla por canción, cifrado, pantalla prendida, lista del domingo
const st = { q: '', t: {}, v: {}, fs: 1, sp: 4, capo: {}, cif: 'abc', luz: true, dom: [], ofi: '' };   // ofi: la lista del domingo del cancionero que este aparato ya cargó
const VEL = [0, 0.5, 0.8, 1.2, 1.7, 2.4, 3.3, 4.5, 6.5, 9];   // píxeles por segundo para las velocidades 1 a 9 (una hoja larga en celular son unos 500 px)
const TAM = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
const CLAVE = 'cancionero:v1';
const ENLACE = 'https://claude.ai/artifact/1RyrByxDTsVeBDzjtNEDcq';   // dirección de esta página, para armar el enlace de la lista
const COPIA_WEB = '';   // la misma página fuera de Claude: ahí se guarda en el teléfono y abre sin internet
const WEB = window.cancioneroWeb || null;   // cuando esta página ES la copia web: de dónde saca las canciones y cómo arma sus enlaces
const SUELTO = (() => { try { return window.top === window.self; } catch (e) { return false; } })();   // abierta como archivo propio: ahí se puede imprimir
let oficial = null;   // la lista del domingo que trae el cancionero (domingo.json): { id, nombre, lista }
let canciones = [], porId = {}, actual = null, enLista = null, vista = 'todas', origen = 'todas', scrollLista = 0;
const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const slug = c => (c.sec === 'Alabanza' ? 'alabanza-' : 'adoracion-') + c.n;
const cuantas = n => n + (n === 1 ? ' canción' : ' canciones');
const foto = () => ({ t: st.t, v: st.v, fs: st.fs, sp: st.sp, capo: st.capo, cif: st.cif, luz: st.luz, dom: st.dom, ofi: st.ofi });
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(foto())); } catch (e) {} }
function leer() { try { Object.assign(st, JSON.parse(localStorage.getItem(CLAVE) || '{}')); } catch (e) {} }
function sanear() {
  for (const k of ['t', 'v', 'capo']) if (!st[k] || typeof st[k] !== 'object') st[k] = {};
  if (st.cif !== 'lat') st.cif = 'abc';
  if (typeof st.ofi !== 'string') st.ofi = '';
  st.luz = st.luz !== false;
  st.dom = (Array.isArray(st.dom) ? st.dom : []).filter(e => e && porId[e.id]).map(e => ({ id: e.id, v: +e.v || 0, t: Math.max(-5, Math.min(6, Math.round(+e.t) || 0)) }));
}

// ---------- Aviso corto y texto para copiar ----------
let tToast = 0, panelVuelve = null;
function avisar(txt, accion) {
  const t = $('toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = txt; b.hidden = !accion;
  if (accion) { b.textContent = accion.texto; b.onclick = () => { t.hidden = true; accion.hacer(); }; }
  t.hidden = false; clearTimeout(tToast); tToast = setTimeout(() => { t.hidden = true; }, accion ? 8000 : 2800);
}
const ponerWa = () => { $('panelWa').href = 'https://wa.me/?text=' + encodeURIComponent($('panelTxt').value); };
function abrirPanel(tit, ayuda, texto) {
  panelVuelve = document.activeElement;
  $('panelTit').textContent = tit; $('panelAyuda').textContent = ayuda; $('panelTxt').value = texto; $('panelMsg').textContent = '';
  ponerWa(); $('panel').hidden = false;
  const ta = $('panelTxt'); ta.focus(); ta.setSelectionRange(texto.length, texto.length);
}
function cerrarPanel() { $('panel').hidden = true; try { panelVuelve?.focus(); } catch (e) {} }
async function copiarPanel() {
  const ta = $('panelTxt'); let ok = false;
  try { await navigator.clipboard.writeText(ta.value); ok = true; }
  catch (e) { try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e2) {} }
  $('panelMsg').textContent = ok ? 'Copiado. Pegalo en el grupo de WhatsApp.' : 'No se pudo copiar solo: mantené apretado el texto, elegí «Seleccionar todo» y después «Copiar».';
}

// ---------- Lista de todas ----------
// Las canciones que el cancionero nombra pero que todavía no tienen letra ni acordes entran igual, marcadas
const SIN = 'sin acordes todavía';
function titulo(c) { const t = el('span', 'tit', c.title); if (c.sin) t.append(el('small', '', SIN)); return t; }
function armarLista() {
  const cont = $('grupos'); cont.textContent = '';
  for (const sec of ['Alabanza', 'Adoración']) {
    const g = el('section', 'grp'); g.append(el('h2', '', sec));
    const ol = el('ol', 'rows');
    for (const c of canciones.filter(c => c.sec === sec)) {
      const li = el('li'); const a = el('a', c.sin ? 'row sin' : 'row'); a.href = '#' + slug(c);
      a.append(el('span', 'num', c.n), titulo(c));
      const k = el('span', 'keys'); c.variants.forEach(v => { if (v.key) k.append(el('span', 'key', cifra(v.key))); });
      a.append(k);
      const b = el('button', 'mas'); b.type = 'button'; b.onclick = () => alternarDom(c);
      li.append(a, b); ol.append(li); c.fila = li; c.mas = b;
    }
    g.append(ol); cont.append(g);
  }
}
function filtrar() {
  const q = plano(st.q.trim()); let hay = 0;
  for (const c of canciones) { const ok = !q || c.busca.includes(q); c.fila.hidden = !ok; if (ok) hay++; }
  document.querySelectorAll('.grp').forEach(g => g.hidden = !g.querySelector('li:not([hidden])'));
  const av = $('aviso'); av.hidden = hay > 0;
  if (!hay) av.textContent = 'Ninguna canción tiene «' + st.q.trim() + '». Probá con otra palabra del título o de la letra.';
}

// ---------- Lista del domingo ----------
const enDom = id => st.dom.findIndex(e => e.id === id);
const varDe = e => { const c = porId[e.id]; return c.variants[Math.min(e.v || 0, c.variants.length - 1)]; };
function alternarDom(c) {
  const id = slug(c), i = enDom(id);
  if (i < 0) {
    const iv = Math.min(st.v[id] || 0, c.variants.length - 1);
    st.dom.push({ id, v: iv, t: st.t[id + ':' + iv] || 0 });   // entra con la versión y el tono que tenías puestos
    avisar('Sumada. La lista del domingo tiene ' + cuantas(st.dom.length) + '.');
  } else { st.dom.splice(i, 1); avisar('Quitada de la lista del domingo.'); }
  guardar(); pintarMarcas();
}
function pintarMarcas() {
  for (const c of canciones) {
    const d = enDom(slug(c)) >= 0;
    c.mas.textContent = d ? '✓' : '+'; c.mas.setAttribute('aria-pressed', d);
    c.mas.setAttribute('aria-label', d ? 'Quitar ' + c.title + ' de la lista del domingo' : 'Sumar ' + c.title + ' a la lista del domingo');
  }
  $('nDom').textContent = st.dom.length; $('nDom').hidden = !st.dom.length;
  pintarDomingo(); if (actual) pintarHoja();
}
function pintarDomingo() {
  const ol = $('domRows'), hay = st.dom.length > 0; ol.textContent = '';
  $('domCual').hidden = !oficial;
  if (oficial) {                                     // qué domingo es, o cómo volver a esa lista si acá se cambió
    const igual = codigo() === codigoDe(oficial.lista);
    $('domNombre').hidden = !igual; $('domNombre').textContent = oficial.nombre;
    $('domOtra').hidden = igual; $('domVolver').hidden = igual; $('domVolver').textContent = 'Volver a la del ' + oficial.nombre.charAt(0).toLowerCase() + oficial.nombre.slice(1);
  }
  $('domVacia').hidden = hay; ol.hidden = !hay; $('domAcc').hidden = !hay; $('domImprimir').hidden = !SUELTO;
  st.dom.forEach((e, i) => {
    const c = porId[e.id], li = el('li', 'drow'), a = el('a', c.sin ? 'row sin' : 'row'); a.href = '#domingo-' + (i + 1);
    const k = el('span', 'keys'), tn = cifra(tonoDe(varDe(e), e.t)); if (tn) k.append(el('span', 'key', tn));
    a.append(el('span', 'num', i + 1), titulo(c), k);
    const o = el('div', 'ord');
    const boton = (txt, rotulo, fn, off) => { const b = el('button', '', txt); b.type = 'button'; b.setAttribute('aria-label', rotulo + ': ' + c.title); b.disabled = !!off; b.onclick = fn; o.append(b); };
    boton('↑ Subir', 'Subir un lugar', () => moverDom(i, -1), i === 0);
    boton('↓ Bajar', 'Bajar un lugar', () => moverDom(i, 1), i === st.dom.length - 1);
    boton('Quitar', 'Quitar de la lista', () => { const antes = st.dom.slice(); st.dom.splice(i, 1); guardar(); pintarMarcas(); avisar('Quitada de la lista.', { texto: 'Deshacer', hacer: () => reponer(antes) }); });
    li.append(a, o); ol.append(li);
  });
}
function reponer(lista) { st.dom = lista; guardar(); pintarMarcas(); }
function moverDom(i, d) {
  const j = i + d; if (j < 0 || j >= st.dom.length) return;
  [st.dom[i], st.dom[j]] = [st.dom[j], st.dom[i]]; guardar(); pintarMarcas();
  const bs = $('domRows').children[j].querySelectorAll('button'); (bs[d < 0 ? 0 : 1].disabled ? bs[d < 0 ? 1 : 0] : bs[d < 0 ? 0 : 1]).focus();
}
// Código de la lista: "a6s2-d7-a12v1b1" = Alabanza 6 subida 2 semitonos, Adoración 7, Alabanza 12 en su segunda versión bajada 1
const codigoDe = lista => lista.map(e => (e.id.startsWith('alabanza') ? 'a' : 'd') + e.id.split('-')[1] + (e.v ? 'v' + e.v : '') + (e.t > 0 ? 's' + e.t : e.t < 0 ? 'b' + -e.t : '')).join('-');
const codigo = () => codigoDe(st.dom);
const GRAM = /^[ad]\d{1,3}(v\d)?([sb]\d{1,2})?(-[ad]\d{1,3}(v\d)?([sb]\d{1,2})?)*$/;
function leerCodigo(txt) {   // acepta el código solo, el enlace o el mensaje entero de WhatsApp
  const cod = (String(txt).toLowerCase().match(/[a-z0-9-]+/g) || []).map(r => r.replace(/^lista-/, '')).find(r => GRAM.test(r));
  if (!cod) return null;
  const out = [];
  for (const m of cod.matchAll(/([ad])(\d{1,3})(?:v(\d))?(?:([sb])(\d{1,2}))?/g)) {
    const id = (m[1] === 'a' ? 'alabanza-' : 'adoracion-') + +m[2], c = porId[id]; if (!c) continue;
    out.push({ id, v: Math.min(+m[3] || 0, c.variants.length - 1), t: Math.max(-5, Math.min(6, m[4] ? (m[4] === 's' ? 1 : -1) * +m[5] : 0)) });
  }
  return out.length ? out : null;
}
async function traerOficial() {
  try {
    const g = $('oficial');                          // la copia sin internet la trae adentro
    if (g) return JSON.parse(g.textContent);
    const r = await fetch('domingo.json'); return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}
function armarOficial(o) {
  const lista = o && leerCodigo(o.codigo); if (!lista) return null;
  return { id: (o.fecha || '') + ':' + codigoDe(lista), nombre: String(o.nombre || 'Lista del domingo'), lista };
}
const copiaOficial = () => oficial.lista.map(e => ({ ...e }));
function cargarLista(txt) {
  const nueva = leerCodigo(txt); if (!nueva) return false;
  const antes = st.dom;
  if (JSON.stringify(antes) !== JSON.stringify(nueva)) {
    st.dom = nueva; guardar(); pintarMarcas();
    avisar('Lista cargada: ' + cuantas(nueva.length) + '.', antes.length ? { texto: 'Deshacer', hacer: () => reponer(antes) } : null);
  }
  return true;
}
function textoLista() {
  const cod = codigo();
  const renglon = (e, i) => { const c = porId[e.id], tn = cifra(tonoDe(varDe(e), e.t)); return (i + 1) + '. ' + c.title + (tn ? ' (' + tn + ')' : '') + (c.sin ? ' · ' + SIN : ''); };
  return 'Lista del domingo\n' + st.dom.map(renglon).join('\n') +
    '\n\nAbrila con el tono de cada canción ya puesto:\n' + (WEB ? WEB.enlaceLista(cod) : ENLACE + '#lista-' + cod) +
    '\n\nSi usás el cancionero guardado sin internet: Lista del domingo y pegá este código: ' + cod;
}

// ---------- Hoja ----------
function linea(segs, n, bem) {
  if (!segs.some(s => s[0])) return el('div', 'ln plain', segs.map(s => s[1]).join(''));
  const d = el('div', segs.some(s => s[1]) ? 'ln' : 'ln solo'); let grupo = null, pegar = false;
  for (const [ac, tx] of segs) {
    const partes = tx === '' ? [''] : tx.match(/\s+|\S+\s*/g);
    partes.forEach((p, i) => {
      const cola = p === '';
      if (!grupo || !pegar || cola) { grupo = el('span', 'w'); d.append(grupo); }
      const c = el('span', cola ? 'c tail' : 'c');
      c.append(el('span', 'ch', i === 0 && ac ? cifra(mover(ac, n, bem)) : ''), el('span', 'tx', p));
      grupo.append(c);
      pegar = !cola && !/\s$/.test(p);
    });
  }
  return d;
}
function armarHoja(hoja, v, n) {
  hoja.textContent = ''; const bem = conBemoles(v.key, n);
  let stz = null, trasEtiqueta = false; const abrir = () => { stz = el('div', 'stz'); hoja.append(stz); };
  for (const l of v.lines) {
    if (l.t === 'b') { if (!trasEtiqueta) stz = null; continue; }   // la etiqueta (Coro, Puente) queda pegada a su estrofa
    if (!stz || (l.t === 's' && stz.childNodes.length)) abrir();
    stz.append(l.t === 's' ? el('div', 'lab', l.x) : linea(l.s, n, bem));
    trasEtiqueta = l.t === 's';
  }
}
// De dónde salen la versión y el tono de la canción abierta: de la lista del domingo o de lo que eligió cada uno
function ctx() {
  const c = actual, id = slug(c);
  if (enLista != null) { const e = st.dom[enLista]; return { id, e, iv: Math.min(e.v || 0, c.variants.length - 1), n: e.t || 0 }; }
  const iv = Math.min(st.v[id] || 0, c.variants.length - 1);
  return { id, iv, n: st.t[id + ':' + iv] || 0 };
}
function ponerTono(n) { const x = ctx(); if (x.e) x.e.t = n; else if (n) st.t[x.id + ':' + x.iv] = n; else delete st.t[x.id + ':' + x.iv]; guardar(); }
function pintarHoja() {
  const c = actual, x = ctx(), v = c.variants[x.iv], n = x.n, capo = st.capo[x.id] || 0, lista = enLista != null;
  const hoja = $('hoja'); hoja.style.setProperty('--fs', st.fs);
  armarHoja(hoja, v, n - capo);                       // con cejilla se escriben las posiciones, no lo que suena
  $('tono').textContent = cifra(tonoDe(v, n)) || '—';
  $('bajar').disabled = $('subir').disabled = !v.key;
  $('opc').hidden = !!c.sin; $('falta').hidden = !c.sin; $('auto').hidden = !!c.sin; $('pie').hidden = !!c.sin && !lista; $('nav2').style.paddingBottom = c.sin ? '.45rem' : '';
  if (c.sin) $('falta').textContent = 'Esta canción todavía no tiene letra ni acordes en el cancionero.' + (v.key ? ' Va en ' + cifra(tonoDe(v, n)) + '.' : '');
  $('donde').textContent = lista ? 'Lista del domingo · ' + (enLista + 1) + ' de ' + st.dom.length : c.sec + ' · ' + c.n;
  $('volver').href = lista ? '#domingo' : '#canciones';
  const vs = $('versiones'); vs.hidden = c.variants.length < 2; vs.textContent = '';
  if (c.variants.length > 1) {
    vs.append(el('span', '', c.sin ? 'Tonos anotados en el cancionero:' : 'Versiones del cancionero:'));
    c.variants.forEach((y, i) => {
      const b = el('button', 'chip', cifra(y.key)); b.type = 'button'; b.setAttribute('aria-pressed', i === x.iv);
      b.setAttribute('aria-label', 'Ver la versión en ' + cifra(y.key));
      b.onclick = () => { if (x.e) { x.e.v = i; x.e.t = 0; } else st.v[x.id] = i; guardar(); pintarMarcas(); };
      vs.append(b);
    });
  }
  const es = $('estado'); es.textContent = '';
  const frase = el('span'); es.append(frase);
  if (!v.key) frase.append('Sin tono anotado en el cancionero.');
  else if (!n) frase.append(lista ? 'Tono de la lista: ' : 'Tono del cancionero: ', el('b', '', cifra(v.key)));
  else {
    frase.append(lista ? 'Tono de la lista: ' : 'Tono: ', el('b', '', cifra(tonoDe(v, n))), ', ' + cuantoTexto(n) + '.');
    const b = el('button', 'chip', 'Volver a ' + cifra(v.key)); b.type = 'button';
    b.onclick = () => { ponerTono(0); pintarMarcas(); };
    es.append(b);
  }
  if (capo) { const s = el('span'); s.append('Cejilla en el traste ', el('b', '', capo), ': tocás las posiciones de ', el('b', '', cifra(tonoDe(v, n - capo))), '.'); es.append(s); }
  // Opciones
  $('capo').textContent = capo;
  $('capoTxt').textContent = capo ? 'Los acordes de la hoja son las posiciones que hacés con la cejilla puesta. Suena en ' + cifra(tonoDe(v, n)) + '.' : 'Sin cejilla. «Sugerir» busca el traste donde salen más acordes abiertos.';
  $('cifAbc').setAttribute('aria-pressed', st.cif !== 'lat'); $('cifLat').setAttribute('aria-pressed', st.cif === 'lat');
  const ed = $('enDom'); ed.hidden = lista; ed.textContent = enDom(x.id) >= 0 ? 'Quitar de la lista del domingo' : 'Sumar a la lista del domingo';
  $('imprimir').hidden = !SUELTO;
  // Anterior y siguiente de la lista del domingo
  $('nav2').hidden = !lista; document.body.classList.toggle('alta', lista);
  if (lista) {
    const i = enLista, ult = i === st.dom.length - 1;
    $('ant').hidden = !i; $('ant').href = '#domingo-' + i;
    $('sig').href = ult ? '#domingo' : '#domingo-' + (i + 2); $('sig').textContent = ult ? 'Fin · Lista' : 'Siguiente ›';
    $('sigue').textContent = (i + 1) + ' de ' + st.dom.length + (ult ? ' · es la última' : ' · sigue: ' + porId[st.dom[i + 1].id].title);
  }
}
function cambiarTono(d) { ponerTono((((ctx().n + d + 5) % 12) + 12) % 12 - 5); pintarMarcas(); }   // siempre entre -5 y +6 semitonos
function cambiarLetra(d) {
  let i = TAM.reduce((m, x, j) => Math.abs(x - st.fs) < Math.abs(TAM[m] - st.fs) ? j : m, 0);
  st.fs = TAM[Math.max(0, Math.min(TAM.length - 1, i + d))];
  guardar(); $('hoja').style.setProperty('--fs', st.fs);
}
function ponerCapo(k) { const id = slug(actual); k = Math.max(0, Math.min(9, k)); if (k) st.capo[id] = k; else delete st.capo[id]; guardar(); pintarHoja(); }
function ponerCifrado(c) { st.cif = c; guardar(); armarLista(); filtrar(); pintarMarcas(); }
function avisarError() {
  const c = actual, v = c.variants[ctx().iv];
  abrirPanel('Avisar un error', 'Contá qué acorde o qué palabra está mal y mandalo al grupo.', 'Cancionero: revisar «' + c.title + '» (' + c.sec + ' ' + c.n + ', versión en ' + v.key + ').\nQué vi: ');
}

// ---------- Imprimir (solo cuando la página está abierta como archivo propio) ----------
// La letra más grande con la que la canción entra en una hoja A4, entre 10,5 y 15 pt (cuenta renglones con y sin acordes)
function ptParaHoja(v) {
  let em = 0;
  for (const l of v.lines) em += l.t === 'b' ? 1.1 : l.t === 's' ? 1.2 : !l.s.some(x => x[0]) ? 1.55 : l.s.some(x => x[1]) ? 2.7 : 1.8;
  return Math.max(10.5, Math.min(15, Math.floor(1240 / em) / 2));
}
function imprimir(todaLaLista) {
  const im = $('impr'); im.textContent = '';
  const pagina = (c, v, n, rotulo) => {
    const p = el('section', 'pag song'); p.append(el('p', 'where', rotulo), el('h1', 'st', c.title), el('p', 'estado', 'Tono: ' + cifra(tonoDe(v, n))));
    const h = el('div', 'sheet'); armarHoja(h, v, n); h.style.fontSize = ptParaHoja(v) + 'pt'; p.append(h); im.append(p);
  };
  const faltan = todaLaLista ? st.dom.filter(e => porId[e.id].sin).length : 0;
  if (todaLaLista && faltan === st.dom.length) { avisar('Ninguna canción de la lista tiene acordes para imprimir.'); return; }
  if (todaLaLista) st.dom.forEach((e, i) => { if (!porId[e.id].sin) pagina(porId[e.id], varDe(e), e.t, 'Lista del domingo · ' + (i + 1) + ' de ' + st.dom.length); });
  else { const x = ctx(); pagina(actual, actual.variants[x.iv], x.n, actual.sec + ' · ' + actual.n); }
  document.body.classList.add('imp');
  try { window.print(); } catch (e) {}
  if (faltan) avisar(faltan === 1 ? 'Una canción de la lista no se imprime: todavía no tiene acordes.' : faltan + ' canciones de la lista no se imprimen: todavía no tienen acordes.');
}
addEventListener('afterprint', () => { document.body.classList.remove('imp'); $('impr').textContent = ''; });

// ---------- Pantalla siempre prendida ----------
// Primero se le pide al navegador (Wake Lock). Si no lo da, queda de respaldo un video mínimo en bucle, que en muchos celulares alcanza.
const VELA = 'data:video/mp4;base64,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';
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const luz = { api: null, pide: false, modo: '', espera: 0 };
const LUZ_TXT = {
  api: 'Activada: el navegador confirmó que mantiene la pantalla prendida mientras haya una canción abierta.',
  video: 'Activada, pero este navegador no confirma que funcione. Si igual se apaga, subí el «tiempo de espera de pantalla» en los ajustes del celular.',
  no: 'Este navegador no deja mantener la pantalla prendida. Subí el «tiempo de espera de pantalla» en los ajustes del celular.',
  '': 'Se activa al tocar la pantalla con una canción abierta.',
  off: 'Desactivada. Se prende y se apaga con el botón del sol, abajo.'
};
function pintarLuz(modo) {
  if (modo != null) luz.modo = modo;
  $('luz').setAttribute('aria-pressed', !!st.luz);
  $('luzTxt').textContent = LUZ_TXT[st.luz ? luz.modo : 'off'];
}
function prender(ev) {
  if (!st.luz || !actual || luz.api || document.visibilityState !== 'visible') return;
  const v = $('vela'), deToque = !!ev && ev.type === 'click';
  if (v.paused) {
    if (!v.src) v.src = VELA;
    v.muted = !IOS;   // en iPhone solo cuenta si no está silenciado (el audio del video es silencio)
    const p = v.play(); if (p) p.then(() => { if (!luz.api) pintarLuz('video'); }).catch(() => { if (!luz.api) pintarLuz(deToque ? 'no' : ''); });   // sin un toque previo algunos celulares no dejan: se reintenta en el próximo toque
  }
  if (navigator.wakeLock && !luz.pide && performance.now() >= luz.espera) {
    luz.pide = true;
    navigator.wakeLock.request('screen').then(w => {
      luz.pide = false;
      if (!st.luz || !actual) { w.release(); return; }
      luz.api = w; v.pause(); pintarLuz('api');
      w.addEventListener('release', () => { if (luz.api === w) { luz.api = null; pintarLuz(''); } });
    }).catch(() => { luz.pide = false; luz.espera = performance.now() + 30000; });   // si lo niega, no insiste en cada toque
  }
}
function apagar() {
  const w = luz.api; luz.api = null; try { w?.release(); } catch (e) {}
  try { $('vela').pause(); } catch (e) {}
  pintarLuz('');
}

// ---------- Bajar sola ----------
let auto = null, pausa = false;
const fondo = () => document.documentElement.scrollHeight - window.innerHeight;
function pintarAuto() {
  st.sp = Math.max(1, Math.min(9, Math.round(st.sp) || 4));
  $('vel').textContent = st.sp;
  const p = $('play'); p.setAttribute('aria-pressed', !!auto); p.classList.toggle('pausa', pausa && !auto);
  p.setAttribute('aria-label', auto ? 'Bajando. Tocá la hoja para pausar' : pausa ? 'En pausa. Seguir bajando' : 'Empezar a bajar la hoja sola');
  $('rot').textContent = auto ? 'Bajando' : pausa ? 'En pausa' : 'Bajar sola';
}
function paso(t) {
  if (!auto) return;
  const dt = Math.min(100, t - auto.t); auto.t = t;
  if (Math.abs(window.scrollY - auto.y) > 2) auto.y = window.scrollY;   // alguien movió la hoja a mano: sigue desde ahí
  auto.y += VEL[st.sp] * dt / 1000;
  window.scrollTo(0, auto.y);
  if (auto.y >= fondo()) { parar(); return; }
  auto.raf = requestAnimationFrame(paso);
}
function bajar() {
  if (auto) return;
  pausa = false;
  if (window.scrollY >= fondo() - 2) window.scrollTo(0, 0);              // si ya está al final, arranca de arriba
  auto = { y: window.scrollY, t: performance.now() };
  auto.raf = requestAnimationFrame(paso);
  pintarAuto();
}
function parar(enPausa) {
  if (auto) cancelAnimationFrame(auto.raf);
  auto = null; pausa = enPausa === true;
  pintarAuto();
}
function cambiarVelocidad(d) { st.sp = Math.max(1, Math.min(9, st.sp + d)); guardar(); pintarAuto(); }

// ---------- Navegación ----------
function ruta() {
  parar();
  const h = location.hash.slice(1);
  if (h.startsWith('lista-')) { cargarLista(h); location.replace('#domingo'); return; }   // enlace con la lista del domingo
  let c = porId[h] || null, pos = null;
  const m = h.match(/^domingo-(\d+)$/);
  if (m) { pos = +m[1] - 1; if (!st.dom[pos]) { location.replace('#domingo'); return; } c = porId[st.dom[pos].id]; }
  if (c) {
    if (!actual) { scrollLista = window.scrollY; origen = vista; }
    actual = c; enLista = pos;
    $('titulo').textContent = c.title;
    $('lista').hidden = true; $('cancion').hidden = false; document.body.classList.add('tocando');
    pintarHoja(); pintarLuz(); window.scrollTo(0, 0); prender();
  } else {
    const volvia = actual; actual = null; enLista = null; apagar();
    vista = h === 'domingo' || (!h && st.dom.length > 0) ? 'domingo' : 'todas';
    $('cancion').hidden = true; $('lista').hidden = false; document.body.classList.remove('tocando', 'alta');
    $('todas').hidden = vista !== 'todas'; $('domingo').hidden = vista !== 'domingo';
    for (const [id, v] of [['tabTodas', 'todas'], ['tabDom', 'domingo']]) { if (v === vista) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current'); }
    window.scrollTo(0, volvia && vista === 'todas' && origen === 'todas' ? scrollLista : 0);
  }
}

// ---------- Arranque ----------
async function empezar(previo) {
  leer();
  if (previo && typeof previo === 'object') { const { cod, ...resto } = previo; Object.assign(st, resto); if (cod) $('codigo').value = cod; }
  $('buscar').value = st.q || ''; pintarAuto();
  const guardado = $('datos');   // la copia para usar sin internet trae las canciones adentro
  const pedido = traerOficial();
  try {
    if (WEB) canciones = await WEB.canciones();
    else if (guardado) canciones = JSON.parse(guardado.textContent);
    else { const r = await fetch('canciones.json'); if (!r.ok) throw new Error(r.status); canciones = await r.json(); }
  } catch (e) {
    const av = $('aviso'); av.hidden = false;
    av.textContent = (e && e.aviso) || 'No se pudo cargar el cancionero. Revisá la conexión y volvé a abrir la página.';
    $('cuenta').textContent = '';
    return;
  }
  for (const c of canciones) {
    porId[slug(c)] = c;
    c.sin = !c.variants.some(v => v.lines.length);
    c.busca = plano(c.title + ' ' + c.variants.map(v => v.lines.map(l => l.t === 'l' ? l.s.map(s => s[1]).join('') : '').join(' ')).join(' '));
  }
  sanear();
  $('sinInternet').href = COPIA_WEB; $('offline').hidden = !!WEB || !!guardado;
  if (WEB) WEB.estado($('guardadoWeb'));
  oficial = armarOficial(await pedido);
  let reemplazada = null;
  if (oficial && st.ofi !== oficial.id) {            // lista nueva del cancionero: entra una sola vez en cada aparato
    if (st.dom.length && codigo() !== codigoDe(oficial.lista)) reemplazada = st.dom;
    st.dom = copiaOficial(); st.ofi = oficial.id; guardar();
  }
  const con = canciones.filter(c => !c.sin).length, faltan = canciones.length - con;
  $('cuenta').textContent = con + ' canciones con letra y acordes' + (faltan ? ' y ' + faltan + ' todavía sin acordes' : '') + (guardado ? '. Copia guardada el ' + (guardado.dataset.fecha || '') + ': funciona sin internet.' : '');
  armarLista(); filtrar(); pintarMarcas(); pintarLuz(); ruta();
  if (reemplazada) avisar('Se cargó la lista: ' + oficial.nombre + '.', { texto: 'Deshacer', hacer: () => reponer(reemplazada) });
}
$('buscar').addEventListener('input', e => { st.q = e.target.value; filtrar(); });
$('bajar').onclick = () => cambiarTono(-1);
$('subir').onclick = () => cambiarTono(1);
$('achicar').onclick = () => cambiarLetra(-1);
$('agrandar').onclick = () => cambiarLetra(1);
$('capoMenos').onclick = () => ponerCapo((st.capo[slug(actual)] || 0) - 1);
$('capoMas').onclick = () => ponerCapo((st.capo[slug(actual)] || 0) + 1);
$('capoSug').onclick = () => { const x = ctx(), k = cejillaSugerida(actual.variants[x.iv], x.n); ponerCapo(k); avisar(k ? 'Cejilla en el traste ' + k + ': así salen más acordes abiertos.' : 'Sin cejilla ya es lo más cómodo.'); };
$('cifAbc').onclick = () => ponerCifrado('abc');
$('cifLat').onclick = () => ponerCifrado('lat');
$('enDom').onclick = () => alternarDom(actual);
$('error').onclick = avisarError;
$('imprimir').onclick = () => imprimir(false);
$('domImprimir').onclick = () => imprimir(true);
$('domCompartir').onclick = () => abrirPanel('Compartir la lista', 'Copiá este mensaje y pegalo en el grupo. Quien abra el enlace ve las mismas canciones, en este orden y en estos tonos.', textoLista());
$('domVolver').onclick = () => { const antes = st.dom; st.dom = copiaOficial(); guardar(); pintarMarcas(); avisar('Lista repuesta: ' + oficial.nombre + '.', antes.length ? { texto: 'Deshacer', hacer: () => reponer(antes) } : null); };
$('domVaciar').onclick = () => { const antes = st.dom; st.dom = []; guardar(); pintarMarcas(); avisar('Lista vaciada.', { texto: 'Deshacer', hacer: () => reponer(antes) }); };
$('cargar').addEventListener('submit', e => {
  e.preventDefault();
  const ok = cargarLista($('codigo').value);
  $('domMsg').textContent = ok ? '' : 'No reconozco ese código. Tiene que ser como a6s2-d7-a12, o el enlace entero que te mandaron.';
  if (ok) $('codigo').value = '';
});
$('panelTxt').addEventListener('input', ponerWa);
$('panelCopiar').onclick = copiarPanel;
$('panelCerrar').onclick = cerrarPanel;
$('panel').addEventListener('click', e => { if (e.target === $('panel')) cerrarPanel(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('panel').hidden) cerrarPanel(); });
$('play').onclick = bajar;
$('stop').onclick = () => parar();
$('luz').onclick = e => { st.luz = !st.luz; guardar(); if (st.luz) { pintarLuz(''); luz.espera = 0; prender(e); } else apagar(); avisar(st.luz ? 'Pantalla siempre prendida: activada.' : 'Pantalla siempre prendida: desactivada.'); };
$('lento').onclick = () => cambiarVelocidad(-1);
$('rapido').onclick = () => cambiarVelocidad(1);
$('hoja').addEventListener('click', () => {            // tocar la hoja pausa y vuelve a arrancar, sin buscar el botón
  if (auto) { parar(true); avisar('En pausa. Tocá la hoja para seguir.'); }
  else if (pausa) bajar();
});
$('cancion').addEventListener('click', prender, true);
document.addEventListener('visibilitychange', prender);
addEventListener('hashchange', ruta);
window.claude?.hot?.snapshot?.(() => ({ q: st.q, cod: $('codigo').value, ...foto() }));
if (window.claude?.hot?.ready) window.claude.hot.ready(empezar); else empezar(window.claude?.hot?.data ?? {});

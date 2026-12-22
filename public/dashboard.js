/* Roll'n'Door – Ricsi összesítője (/dashboard) és a belépőlink oldala (/dashboard/be/{token}). */
(function () {
  'use strict';

  var app = document.getElementById('p-app');
  var GENERIC = 'Valami nem sikerült. Próbáld újra.';
  var belepoToken = (/^\/dashboard\/be\/([A-Za-z0-9_-]{40,64})\/?$/.exec(location.pathname) || [])[1] || null;

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) { return; }
      if (k === 'text') { el.textContent = v; }
      else if (k === 'class') { el.className = v; }
      else { el.setAttribute(k, v === true ? '' : v); }
    });
    (children || []).forEach(function (c) {
      if (c) { el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    });
    return el;
  }

  function clear() { app.textContent = ''; }

  async function api(method, path, body) {
    var opts = { method: method, headers: { Accept: 'application/json' }, credentials: 'same-origin', referrerPolicy: 'no-referrer' };
    if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    try {
      var res = await fetch('/api/dashboard' + path, opts);
      var j = null;
      try { j = await res.json(); } catch (_) { j = null; }
      if (!j || typeof j !== 'object') { j = { ok: false, hiba: GENERIC }; }
      if (j.ok === false && typeof j.hiba !== 'string') { j.hiba = GENERIC; }
      j.status = res.status;
      return j;
    } catch (_) {
      return { ok: false, status: 0, hiba: 'Nem sikerült a kapcsolat. Próbáld újra egy perc múlva.' };
    }
  }

  function gomb(text, cls, onClick) {
    var b = h('button', { type: 'button', class: 'p-btn ' + cls, text: text });
    b.addEventListener('click', async function () {
      if (b.disabled) { return; }
      b.disabled = true;
      b.setAttribute('aria-busy', 'true');
      try { await onClick(); } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
    });
    return b;
  }

  /* ---------- Belépés ---------- */
  function belepesKeres(uzenet) {
    clear();
    var err = h('p', { class: 'p-err', role: 'alert', text: uzenet || '' });
    var ok = h('p', { class: 'p-status', role: 'status' });
    app.appendChild(h('h1', { class: 'p-headline', text: 'Belépés' }));
    app.appendChild(h('p', { class: 'p-lead', text: 'A belépőlinket e-mailben küldjük a megszokott címedre. 15 percig érvényes.' }));
    app.appendChild(err);
    app.appendChild(ok);
    app.appendChild(h('div', { class: 'p-actions' }, [
      gomb('Belépőlink kérése', 'btn-primary p-btn--big', async function () {
        err.textContent = ''; ok.textContent = '';
        var r = await api('POST', '/link');
        if (r.ok) { ok.textContent = 'Elküldtük. Nézd meg a leveleidet, és nyomd meg benne a „Belépés” gombot.'; }
        else { err.textContent = r.hiba; }
      }),
    ]));
  }

  function belepoOldal() {
    clear();
    var err = h('p', { class: 'p-err', role: 'alert' });
    app.appendChild(h('h1', { class: 'p-headline', text: 'Belépés' }));
    app.appendChild(h('p', { class: 'p-lead', text: 'Nyomd meg a gombot a belépéshez. Ezen a készüléken bejelentkezve maradsz 60 napig.' }));
    app.appendChild(err);
    app.appendChild(h('div', { class: 'p-actions' }, [
      gomb('Belépés', 'btn-primary p-btn--big', async function () {
        err.textContent = '';
        var r = await api('POST', '/be', { token: belepoToken });
        if (r.ok) { history.replaceState(null, '', '/dashboard'); belepoToken = null; await betolt(); return; }
        if (r.status === 401) { history.replaceState(null, '', '/dashboard'); belepoToken = null; belepesKeres(r.hiba); return; }
        err.textContent = r.hiba;
      }),
    ]));
  }

  /* ---------- Lista ---------- */
  function napSzoveg(n) { return n > 0 ? n + ' napja áll itt' : 'Ma került ide'; }

  function kartya(e) {
    var meta = e.allomas + '. ' + e.allomas_nev + ' · ' + napSzoveg(e.napja);
    var badges = [];
    if (e.leiratkozott) { badges.push(h('span', { class: 'p-badge p-badge--warn', text: 'Nem kér levelet' })); }
    return h('li', { class: 'p-item' }, [
      h('a', { class: 'p-item-link', href: e.link, rel: 'noreferrer' }, [
        h('span', { class: 'p-item-name', text: '#' + e.id + ' ' + e.nev }),
        h('span', { class: 'p-item-todo', text: e.teendo }),
        h('span', { class: 'p-item-meta', text: meta }),
      ]),
      badges.length ? h('div', { class: 'p-badges p-item-badges' }, badges) : null,
      (e.telefon || e.email) ? h('div', { class: 'p-item-contact' }, [
        e.telefon ? h('a', { class: 'p-contact-btn', href: 'tel:' + String(e.telefon).replace(/[^\d+]/g, ''), text: '📞 ' + e.telefon }) : null,
        e.email ? h('a', { class: 'p-contact-btn', href: 'mailto:' + e.email, text: '✉ ' + e.email }) : null,
      ]) : null,
    ]);
  }

  /* ---------- Csempék: 4 nagy gomb, mögöttük az ügyek (#kulcs a címben, a Vissza gomb is működik) ---------- */
  var adat = null;
  var URES = { ram_var: 'Most nincs teendőd.', lezart: 'Nincs lezárt megrendelés.' };

  function csempek(d) {
    return d.csoportok.concat([{ kulcs: 'lezart', cim: 'Lezárt', elemek: d.lezartak || [] }]);
  }

  function csempe(c) {
    var n = c.elemek.length;
    var cls = 'p-tile p-tile--' + c.kulcs + (n ? '' : ' p-tile--empty');
    return h('a', { class: cls, href: '#' + c.kulcs, 'aria-label': c.cim + ': ' + n + ' megrendelés' }, [
      h('span', { class: 'p-tile-num', text: String(n) }),
      h('span', { class: 'p-tile-title', text: c.cim }),
    ]);
  }

  function csoportNezet(c) {
    clear();
    var vissza = h('a', { class: 'p-btn p-btn--ghost p-back', href: '#', text: '← Vissza' });
    app.appendChild(vissza);
    app.appendChild(h('h1', { class: 'p-headline', tabindex: '-1', text: c.cim + ' (' + c.elemek.length + ')' }));
    if (!c.elemek.length) {
      app.appendChild(h('p', { class: 'p-muted', text: URES[c.kulcs] || 'Nincs ilyen megrendelés.' }));
    } else {
      app.appendChild(h('ul', { class: 'p-list' }, c.elemek.map(kartya)));
    }
    app.querySelector('.p-headline').focus();
  }

  /* ---------- Mini ERP nézet: áttekintés (mutatók, folyamat, ütemterv, havi forgalom, események) és megrendelés-tábla ---------- */
  var HO = ['jan.', 'feb.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

  function ft(n) { return String(Math.trunc(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0Ft'; }
  function datum(iso) {
    var m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? HO[Number(m[1]) - 1] + ' ' + Number(m[2]) + '.' : '';
  }
  function mikor(n) { return n <= 0 ? 'ma' : n === 1 ? 'tegnap' : n + ' napja'; }

  function fulek(aktualis) {
    function ful(href, text, kulcs) {
      return h('a', { class: 'p-tab', href: href, text: text, 'aria-current': kulcs === aktualis ? 'page' : null });
    }
    return h('nav', { class: 'p-tabs', 'aria-label': 'Nézetek' }, [ful('#', 'Áttekintés', 'attekintes'), ful('#megrendelesek', 'Megrendelések', 'tabla')]);
  }

  function kpi(cim, ertek, megj) {
    return h('div', { class: 'p-kpi' }, [
      h('span', { class: 'p-kpi-label', text: cim }),
      h('span', { class: 'p-kpi-val', text: ertek }),
      megj ? h('span', { class: 'p-kpi-note', text: megj }) : null,
    ]);
  }

  function panel(cim, tartalom) {
    return h('section', { class: 'p-panel' }, [h('h2', { class: 'p-panel-title', text: cim }), tartalom]);
  }

  function folyamatPanel(erp) {
    var max = Math.max.apply(null, erp.folyamat.map(function (f) { return f.db; }).concat([1]));
    return panel('Folyamat: hol tartanak a megrendelések', h('ol', { class: 'p-flow' }, erp.folyamat.map(function (f) {
      return h('li', {}, [h('a', { class: 'p-flow-row', href: '#megrendelesek:' + f.n }, [
        h('span', { class: 'p-flow-name', text: f.n + '. ' + f.nev }),
        h('span', { class: 'p-flow-val', text: f.db + ' db' + (f.osszeg ? ' · ' + ft(f.osszeg) : '') }),
        h('span', { class: 'p-flow-bar', 'aria-hidden': 'true' }, [h('span', { style: 'width:' + Math.round(100 * f.db / max) + '%' })]),
      ])]);
    })));
  }

  function naptarPanel(erp) {
    if (!erp.naptar.length) { return panel('Közelgő beszerelések', h('p', { class: 'p-muted', text: 'Nincs beütemezett beszerelés.' })); }
    return panel('Közelgő beszerelések', h('ul', { class: 'p-feed' }, erp.naptar.map(function (e) {
      return h('li', {}, [h('a', { href: '#rendeles:' + e.id }, [
        h('span', { class: 'p-feed-when', text: datum(e.datum) }),
        h('span', { class: 'p-feed-text', text: '#' + e.id + ' ' + e.nev }),
      ])]);
    })));
  }

  function haviPanel(erp) {
    var max = Math.max.apply(null, erp.havi.map(function (r) { return r.erdeklodo; }).concat([1]));
    var oszlopok = erp.havi.map(function (r) {
      var ho = HO[Number(r.ho.slice(5)) - 1];
      return h('li', { class: 'p-chart-col', 'aria-label': ho + ': ' + r.erdeklodo + ' érdeklődő, ' + r.rendelt + ' rendelés' }, [
        h('span', { class: 'p-chart-nums', text: r.erdeklodo + ' / ' + r.rendelt }),
        h('span', { class: 'p-chart-bars', 'aria-hidden': 'true' }, [
          h('span', { class: 'p-chart-bar', style: 'height:' + Math.round(100 * r.erdeklodo / max) + '%' }),
          h('span', { class: 'p-chart-bar p-chart-bar--on', style: 'height:' + Math.round(100 * r.rendelt / max) + '%' }),
        ]),
        h('span', { class: 'p-chart-label', text: ho }),
      ]);
    });
    return panel('Érdeklődők havonta', h('div', {}, [
      h('ul', { class: 'p-chart' }, oszlopok),
      h('p', { class: 'p-legend' }, [
        h('span', { class: 'p-legend-dot' }), 'érdeklődő  ',
        h('span', { class: 'p-legend-dot p-legend-dot--on' }), 'rendelés (előleg megérkezett)',
      ]),
    ]));
  }

  function tevekenysegPanel(erp) {
    if (!erp.tevekenyseg.length) { return panel('Legutóbbi események', h('p', { class: 'p-muted', text: 'Még nincs esemény.' })); }
    return panel('Legutóbbi események', h('ul', { class: 'p-feed' }, erp.tevekenyseg.map(function (e) {
      return h('li', {}, [h('a', { href: '#rendeles:' + e.id }, [
        h('span', { class: 'p-feed-when', text: mikor(e.napja) }),
        h('span', { class: 'p-feed-text', text: '#' + e.id + ' ' + e.nev + ': ' + e.szoveg }),
      ])]);
    })));
  }

  /* ---------- Figyelmeztetések, állomás-sáv, egy megrendelés részletei ---------- */
  function figyelemPanel(erp) {
    if (!erp.figyelem.length) { return null; }
    var p = panel('Figyelem: ami késik vagy elakadt (' + erp.figyelem.length + ')', h('ul', { class: 'p-feed' }, erp.figyelem.map(function (e) {
      return h('li', {}, [h('a', { href: '#rendeles:' + e.id }, [
        h('span', { class: 'p-feed-when' + (e.sulyos ? '' : ' p-feed-when--soft'), text: e.sulyos ? 'Sürgős' : 'Figyelj' }),
        h('span', { class: 'p-feed-text', text: '#' + e.id + ' ' + e.nev + ': ' + e.szoveg }),
      ])]);
    })));
    p.className += ' p-panel--wide';
    return p;
  }

  function pontok(n) {
    var l = [];
    for (var i = 1; i <= 7; i++) { l.push(h('span', { class: 'p-dot' + (i < n ? ' p-dot--done' : i === n ? ' p-dot--now' : '') })); }
    return h('span', { class: 'p-dots', role: 'img', 'aria-label': n + '. állomás a 7-ből' }, l);
  }

  function dl(sorok) {
    return h('dl', { class: 'p-dl' }, sorok.reduce(function (a, s) { a.push(h('dt', { text: s[0] }), h('dd', { text: s[1] })); return a; }, []));
  }

  var IRANY = { be: 'Ügyfél', ki: 'Ricsi', megjegyzes: 'Megjegyzés', rendszer: 'Rendszer' };
  var FORRAS = { urlap: 'Ajánlatkérő űrlap', tervezo: 'Ajtótervező' };

  async function reszletNezet(id) {
    function vissza() { return h('a', { class: 'p-btn p-btn--ghost p-back', href: '#megrendelesek', text: '← Megrendelések' }); }
    clear();
    app.appendChild(vissza());
    app.appendChild(h('p', { class: 'p-loading', text: 'Betöltés…' }));
    var r = await api('GET', '/rendeles/' + id);
    if (location.hash !== '#rendeles:' + id) { return; }
    clear();
    app.appendChild(vissza());
    if (!r.ok) {
      if (r.status === 401) { belepesKeres(); return; }
      app.appendChild(h('p', { class: 'p-err', role: 'alert', text: r.hiba }));
      return;
    }

    app.appendChild(h('h1', { class: 'p-headline', tabindex: '-1', text: '#' + r.id + ' ' + r.nev }));
    app.appendChild(h('p', { class: 'p-item-todo', text: r.teendo }));
    if (r.leiratkozott) { app.appendChild(h('div', { class: 'p-badges' }, [h('span', { class: 'p-badge p-badge--warn', text: 'Nem kér levelet' })])); }
    app.appendChild(h('div', { class: 'p-item-contact p-detail-contact' }, [
      r.telefon ? h('a', { class: 'p-contact-btn', href: 'tel:' + String(r.telefon).replace(/[^\d+]/g, ''), text: '📞 ' + r.telefon }) : null,
      r.email ? h('a', { class: 'p-contact-btn', href: 'mailto:' + r.email, text: '✉ ' + r.email }) : null,
      h('a', { class: 'p-contact-btn', href: r.link, rel: 'noreferrer', text: 'Léptetés, válasz, feltöltés →' }),
    ]));

    var idovonal = h('ol', { class: 'p-tl' }, r.idovonal.map(function (a) {
      var cls = a.n < r.allomas ? 'p-tl-done' : a.n === r.allomas ? 'p-tl-now' : '';
      return h('li', { class: cls }, [h('span', { class: 'p-tl-name', text: a.n + '. ' + a.nev }), h('span', { class: 'p-tl-date', text: a.ido ? datum(a.ido) : '' })]);
    }));
    var fajlok = r.fajlok.length ? r.fajlok.map(function (f) { return f.db + ' ' + f.tipus; }).join(' · ') : 'Nincs feltöltött fájl';
    var uzenetek = r.uzenetek.length
      ? h('ul', { class: 'p-feed' }, r.uzenetek.map(function (u) {
        return h('li', { class: 'p-msg-row' }, [
          h('span', { class: 'p-feed-when', text: (IRANY[u.irany] || u.irany) + ' · ' + datum(u.ido) }),
          h('span', { class: 'p-feed-text p-msg-body', text: (u.targy ? u.targy + ': ' : '') + u.szoveg }),
        ]);
      }))
      : h('p', { class: 'p-muted', text: 'Még nincs üzenet.' });

    app.appendChild(h('div', { class: 'p-panels' }, [
      panel('Állomások', idovonal),
      panel('Pénz és határidők', dl([
        ['Ajánlat összege', r.osszeg ? ft(r.osszeg) : 'Még nincs'],
        ['Várható beszerelés', r.varhato_beszereles ? datum(r.varhato_beszereles) : 'Még nincs időpont'],
        ['Látványterv jóváhagyva', r.latvanyterv_jovahagyva ? datum(r.latvanyterv_jovahagyva) : 'Nem'],
        ['Állomáson', mikor(r.napja).replace('ma', 'ma érkezett')],
        ['Érkezett', datum(r.letrehozva) + ' · ' + (FORRAS[r.forras] || r.forras)],
      ])),
      panel('Mit kért', r.rendeles.length ? dl(r.rendeles.map(function (s) { return [s.cimke, s.ertek]; })) : h('p', { class: 'p-muted', text: 'Nincs megadott részlet.' })),
      panel('Üzenetek és fájlok', h('div', {}, [h('p', { class: 'p-muted p-files', text: fajlok }), uzenetek])),
    ]));
    app.querySelector('.p-headline').focus();
  }

  function tabla(d, szuro) {
    clear();
    var erp = d.erp;
    var sorok = d.csoportok.reduce(function (a, c) { return a.concat(c.elemek); }, []).concat(d.lezartak || [])
      .sort(function (a, b) { return b.id - a.id; });
    var lezartSzuro = szuro === 'lezart';
    var allomasSzuro = /^[1-7]$/.test(szuro) ? Number(szuro) : 0;
    var kereses = '';

    app.appendChild(h('h1', { class: 'p-headline', text: 'Megrendelések' }));
    app.appendChild(fulek('tabla'));

    var chips = [['', 'Mind']].concat(erp.folyamat.map(function (f) { return [String(f.n), f.n + '. ' + f.nev]; }), [['lezart', 'Lezárt']]);
    app.appendChild(h('div', { class: 'p-chips' }, chips.map(function (c) {
      return h('a', { class: 'p-chip', href: '#megrendelesek' + (c[0] ? ':' + c[0] : ''), text: c[1], 'aria-current': c[0] === (szuro || '') ? 'true' : null });
    })));

    var kereso = h('input', { class: 'p-search', type: 'search', placeholder: 'Keresés névre vagy számra', 'aria-label': 'Keresés névre vagy számra' });
    app.appendChild(kereso);
    var tbody = h('tbody', {});
    var ures = h('p', { class: 'p-muted', text: 'Nincs ilyen megrendelés.' });
    app.appendChild(h('div', { class: 'p-table-wrap' }, [h('table', { class: 'p-table' }, [
      h('thead', {}, [h('tr', {}, [
        h('th', { text: '#' }), h('th', { text: 'Név' }), h('th', { text: 'Állomás' }),
        h('th', { class: 'p-num', text: 'Ajánlat' }), h('th', { class: 'p-hide-sm', text: 'Idő az állomáson' }), h('th', { class: 'p-hide-sm', text: 'Teendő' }),
      ])]),
      tbody,
    ])]));
    app.appendChild(ures);

    function szur() {
      var q = kereses.trim().toLowerCase();
      var lista_ = sorok.filter(function (s) {
        if (lezartSzuro && s.statusz === 'aktiv') { return false; }
        if (allomasSzuro && (s.statusz !== 'aktiv' || s.allomas !== allomasSzuro)) { return false; }
        return !q || (s.nev + ' ' + s.id).toLowerCase().indexOf(q) !== -1;
      });
      tbody.textContent = '';
      lista_.forEach(function (s) {
        tbody.appendChild(h('tr', {}, [
          h('td', { text: String(s.id) }),
          h('td', {}, [h('a', { href: '#rendeles:' + s.id, text: s.nev })]),
          h('td', {}, s.statusz === 'aktiv' ? [h('span', { text: s.allomas + '. ' + s.allomas_nev }), pontok(s.allomas)] : [h('span', { text: s.teendo })]),
          h('td', { class: 'p-num', text: s.osszeg ? ft(s.osszeg) : '–' }),
          h('td', { class: 'p-hide-sm', text: mikor(s.napja) }),
          h('td', { class: 'p-hide-sm', text: s.statusz === 'aktiv' ? s.teendo : '' }),
        ]));
      });
      ures.hidden = lista_.length > 0;
    }
    kereso.addEventListener('input', function () { kereses = kereso.value; szur(); });
    szur();
  }

  function rajzol() {
    if (!adat) { return; }
    var kulcs = location.hash.slice(1);
    var rid = /^rendeles:(\d{1,9})$/.exec(kulcs);
    if (rid) { reszletNezet(rid[1]); return; }
    if (kulcs.indexOf('megrendelesek') === 0) { tabla(adat, kulcs.split(':')[1] || ''); return; }
    var c = csempek(adat).filter(function (x) { return x.kulcs === kulcs; })[0];
    if (c) { csoportNezet(c); } else { lista(adat); }
  }

  window.addEventListener('hashchange', rajzol);

  function lista(d) {
    clear();
    var erp = d.erp;
    var k = erp.kpi;
    var osszes = d.csoportok.reduce(function (s, c) { return s + c.elemek.length; }, 0);
    app.appendChild(h('h1', { class: 'p-headline', text: osszes ? osszes + ' futó megrendelés' : 'Nincs futó megrendelés' }));
    app.appendChild(fulek('attekintes'));
    app.appendChild(h('div', { class: 'p-tiles' }, csempek(d).map(csempe)));

    app.appendChild(h('div', { class: 'p-kpis' }, [
      kpi('Ajánlatban', ft(k.ajanlatban), 'Az ügyfél döntésére vár'),
      kpi('Megrendelve, gyártásban', ft(k.gyartasban), 'Előleg megérkezett, még nincs beszerelve'),
      kpi('Beszerelve (30 nap)', ft(k.kesz30.osszeg), k.kesz30.db + ' megrendelés'),
      kpi('Átlagos átfutás', k.atfutas_nap == null ? '–' : k.atfutas_nap + ' nap', 'Az igénytől a beszerelésig'),
      kpi('Rendelésig jutott', k.konverzio.erdeklodo ? Math.round(100 * k.konverzio.rendelt / k.konverzio.erdeklodo) + '%' : '–',
        k.konverzio.rendelt + ' / ' + k.konverzio.erdeklodo + ' érdeklődőből (6 hónap)'),
    ]));

    app.appendChild(h('div', { class: 'p-panels' }, [figyelemPanel(erp), folyamatPanel(erp), naptarPanel(erp), haviPanel(erp), tevekenysegPanel(erp)]));

    app.appendChild(h('div', { class: 'p-secondary' }, [
      gomb('Frissítés', 'p-btn--ghost', betolt),
      d.nyitott ? null : gomb('Kilépés', 'p-btn--ghost', async function () {
        await api('POST', '/ki');
        belepesKeres('Kiléptél.');
      }),
    ]));
  }

  async function betolt() {
    var r = await api('GET', '');
    if (r.ok) { adat = r; rajzol(); return; }
    if (r.status === 401) { belepesKeres(); return; }
    clear();
    app.appendChild(h('h1', { class: 'p-headline', text: 'Most nem sikerült betölteni.' }));
    app.appendChild(h('p', { class: 'p-err', role: 'alert', text: r.hiba }));
    app.appendChild(gomb('Újra', 'btn-primary', betolt));
  }

  if (belepoToken) { belepoOldal(); } else { betolt(); }
})();

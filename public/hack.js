/* IDEIGLENES VICC (Ricsinek): élesítés előtt törlendő (lásd docs/ATADAS.md). */
(function () {
  'use strict';

  var KOD = '1975';
  var NYITAS_MS = 22000;   // ennyi idő után jelenik meg a kódablak

  var HIBAK = [
    'HIBÁS KÓD.',
    'HIBÁS KÓD. Ez nem az az év.',
    'HIBÁS KÓD. A visszaszámláló nem vár.',
    'HIBÁS KÓD. Gondolkodj!',
    'HIBÁS KÓD. A számítógép nevet rajtad.',
    'HIBÁS KÓD. Fizethetsz is 10 000 EUR-t.',
    'HIBÁS KÓD. Az ajtó még mindig befelé nyílik.',
  ];
  var FIZETES = [
    'Fizetési hiba: az ajtó tolódik, nem nyílik.',
    'A pénztárcánk éppen fúrógépet vásárol.',
    'Készpénzt nem fogadunk el. Csak tölgyfa ajtólapot.',
    'A bankkártyás fizetés a dupla sínen akadt el.',
  ];
  var SOROK = [
    '> Kapcsolódás a rollndoor.hu szerverhez... OK',
    '> Jelszó kitalálva: 1234... (komolyan?) ... OK',
    '> Dupla sín kijátszva... OK',
    '> Tolóajtók átállítva befelé nyílóra... OK',
    '> Vasalatok titkosítása... OK',
    '> Ricsi kávéja elrejtve... OK',
  ];

  var EXTRA = [
    '> Ügyféllista letöltve... 3 név, mind Ricsi',
    '> Vasalat-katalógus titkosítva (jelszó: tolóajtó)',
    '> Kávéfőző átállítva decaf-ra... OK',
    '> Dupla sín: 2x biztonság, 0x esély',
    '> Ajtólapok beszkennelve: mind szép',
    '> Ricsi telefonja csörög (nem veszi fel)',
    '> Tölgy ajtólap lefoglalva váltságdíjként',
    '> Firewall: egy ajtó, kilincs nélkül... OK',
    '> Backup: nincs. Vagy mégis? ... OK',
    '> Anonymous Magyarország üdvözli a vevőt',
  ];
  var POPUPOK = [
    ['ACCESS DENIED', 'Ricsi, ez az oldal már nem a tiéd.'],
    ['SYSTEM COMPROMISED', 'Minden ajtó befelé nyílik.'],
    ['ÚJ ÜZENET (1)', 'Anonymous: fizess, vagy tolnak az ajtók.'],
    ['404', 'A kilincs nem található.'],
    ['FIGYELEM', 'Kávé hőmérséklete: kritikus.'],
    ['VASALAT.EXE', 'Fájlok titkosítása folyamatban...'],
    ['ROOT', 'sudo rm -rf /ajtók (csak vicc)'],
  ];

  var $ = function (id) { return document.getElementById(id); };
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- Mátrix-eső ---------- */
  var cv = $('rain');
  var ctx = cv.getContext('2d');
  var CH = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789ABCDEF€€$';
  var fs = 16, cols = [], far = [], fsFar = 10, gyors = false, boost = false, last = 0, frame = 0;

  function meretez() {
    fs = window.innerWidth < 600 ? 14 : 16;
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    cols = [];
    for (var i = 0; i < Math.ceil(cv.width / fs); i++) { cols.push((Math.random() * cv.height / fs) | 0); }
    far = [];
    for (var j = 0; j < Math.ceil(cv.width / fsFar); j++) { far.push((Math.random() * cv.height / fsFar) | 0); }
  }

  function ch() { return CH.charAt((Math.random() * CH.length) | 0); }

  function lep() {
    frame++;
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(0, 0, cv.width, cv.height);

    // Távoli réteg: kisebb, sötétebb, félsebességgel.
    if (frame % 2 === 0) {
      ctx.font = fsFar + 'px monospace';
      ctx.fillStyle = 'rgba(0,150,45,0.7)';
      for (var j = 0; j < far.length; j++) {
        ctx.fillText(ch(), j * fsFar, far[j] * fsFar);
        if (far[j] * fsFar > cv.height && Math.random() > 0.98) { far[j] = 0; } else { far[j]++; }
      }
    }

    // Közeli réteg: zöld csík, a fej fehéresen világít.
    ctx.font = fs + 'px monospace';
    for (var i = 0; i < cols.length; i++) {
      var y = cols[i] * fs;
      ctx.fillStyle = gyors ? '#b6ffc6' : '#00ff41';
      ctx.fillText(ch(), i * fs, y - fs);
      ctx.fillStyle = '#e6ffec';
      ctx.fillText(ch(), i * fs, y);
      if (y > cv.height && Math.random() > 0.975) { cols[i] = 0; } else { cols[i]++; }
    }
  }

  function kocka(t) {
    requestAnimationFrame(kocka);
    if (t - last < (gyors || boost ? 24 : 45)) { return; }
    last = t;
    lep();
  }

  function esoInditas() {
    meretez();
    window.addEventListener('resize', meretez);
    if (calm) { for (var k = 0; k < 40; k++) { lep(); } return; } // csökkentett mozgásnál egy álló kép
    requestAnimationFrame(kocka);
  }

  /* ---------- Oldalsó hexdump-oszlopok ---------- */
  function hexSorok() {
    var out = [];
    for (var n = 0; n < 60; n++) {
      var addr = ('0000' + (n * 16).toString(16)).slice(-4).toUpperCase();
      var bytes = [];
      for (var k = 0; k < 4; k++) { bytes.push(('0' + ((Math.random() * 256) | 0).toString(16)).slice(-2).toUpperCase()); }
      out.push(addr + ': ' + bytes.join(' '));
    }
    // kétszer, hogy a végtelenített görgetés ne ugorjon
    return '<span>' + out.join('\n') + '\n' + out.join('\n') + '</span>';
  }
  $('hexl').innerHTML = hexSorok();
  $('hexr').innerHTML = hexSorok();

  /* A nevetés 4 mp-enként 1,8 mp-ig kitör: gyorsabb billegés és tátogás, gyorsabb eső, HA-felhők. */
  var HAK = ['HA', 'HAHA', 'HÁ', 'HA HA HA', 'HEHE'];
  function haFelhok() {
    var box = $('has'), r = $('figure').getBoundingClientRect();
    for (var n = 0; n < 4; n++) {
      (function (n) {
        setTimeout(function () {
          var el = document.createElement('span');
          el.textContent = HAK[(Math.random() * HAK.length) | 0];
          el.style.left = (r.left + r.width * (0.25 + Math.random() * 0.5)) + 'px';
          el.style.top = (r.top + r.height * (0.1 + Math.random() * 0.45)) + 'px';
          el.style.fontSize = (1.4 + Math.random() * 1.8) + 'rem';
          el.style.setProperty('--rot', ((Math.random() * 30) - 15) + 'deg');
          box.appendChild(el);
          setTimeout(function () { el.remove(); }, 1800);
        }, n * 380);
      })(n);
    }
  }

  function nevetesKitores() {
    var f = $('figure');
    setInterval(function () {
      f.classList.add('burst');
      boost = true;
      haFelhok();
      nevet(true);
      setTimeout(function () { f.classList.remove('burst'); boost = false; }, 1800);
    }, 4000);
  }

  /* ---------- Szem-követés és paralaxis: az alak az egér felé néz, ha nincs egér, magától körülnéz ---------- */
  var utolsoEgér = 0;
  function nez(x, y) { // x, y: -1..1
    var svg = $('mask'), f = $('figure');
    svg.style.setProperty('--ex', (x * 6).toFixed(1) + 'px');
    svg.style.setProperty('--ey', (y * 4).toFixed(1) + 'px');
    f.style.setProperty('--px', (x * -14).toFixed(0) + 'px');
    f.style.setProperty('--py', (y * -8).toFixed(0) + 'px');
  }
  function szemInditas() {
    window.addEventListener('pointermove', function (e) {
      utolsoEgér = Date.now();
      nez((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    });
    setInterval(function () {
      if (Date.now() - utolsoEgér > 3000) { nez(Math.random() * 2 - 1, Math.random() * 1.6 - 0.8); }
    }, 1700);
  }

  /* ---------- Lebegő hamis értesítő-ablakok (csak széles képernyőn) ---------- */
  function popupInditas() {
    var box = $('pops'), db = 0;
    setInterval(function () {
      var p = POPUPOK[db++ % POPUPOK.length];
      var el = document.createElement('div');
      el.className = 'pop';
      var cim = document.createElement('i'); cim.textContent = '\u26A0 ' + p[0];
      var szoveg = document.createElement('span'); szoveg.textContent = p[1];
      el.appendChild(cim); el.appendChild(szoveg);
      // bal vagy jobb szél, hogy ne takarják a panelt
      var bal = Math.random() < 0.5;
      el.style.top = (8 + Math.random() * 70) + '%';
      if (bal) { el.style.left = (2 + Math.random() * 6) + '%'; } else { el.style.right = (2 + Math.random() * 6) + '%'; }
      box.appendChild(el);
      setTimeout(function () { el.remove(); }, 3700);
    }, 2600);
  }

  /* ---------- Hangjelzések (Web Audio, nincs külső fájl) ---------- */
  var actx = null;
  function hang() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { actx = null; } }
    if (actx && actx.state === 'suspended') { actx.resume(); }
    return actx;
  }
  function csipp(freq, mp, tipus, kesleltet, hangero) {
    var a = hang();
    if (!a) { return; }
    var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + (kesleltet || 0);
    o.type = tipus || 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(hangero || 0.06, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + mp);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + mp + 0.02);
  }

  /* ---------- Hang: saját videó (ha van), különben gépi nevetés ---------- */
  var vid = $('vid');
  var vanVideo = false;

  fetch('video/anon.mp4', { method: 'HEAD' }).then(function (r) {
    if (r.ok && /video/.test(r.headers.get('content-type') || '')) {
      vid.src = 'video/anon.mp4';
      vid.hidden = false;
      $('mask').style.display = 'none';
      $('figure').classList.remove('laugh');
      vanVideo = true;
    }
  }).catch(function () { /* nincs videó: marad a rajz */ });

  /* Szintetizált gonosz kacagás: fűrészfogú "hang" két formáns-szűrőn (a-hang), lélegző zajjal az elején,
     torzítással és kis teremhanggal. Egy "ha" 0,16 mp, a végén egy hosszú, vibrátós "haaa". */
  var mester = null;
  function mesterLanc(a) {
    if (mester) { return mester; }
    var be = a.createGain();
    var tor = a.createWaveShaper();
    var gorbe = new Float32Array(256);
    for (var i = 0; i < 256; i++) { var x = (i / 128) - 1; gorbe[i] = Math.tanh(x * 3.2); }
    tor.curve = gorbe;
    var szuro = a.createBiquadFilter(); szuro.type = 'lowpass'; szuro.frequency.value = 3800;
    var hossz = Math.floor(a.sampleRate * 1.4), ir = a.createBuffer(1, hossz, a.sampleRate), d = ir.getChannelData(0);
    for (var k = 0; k < hossz; k++) { d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / hossz, 2.6); }
    var terem = a.createConvolver(); terem.buffer = ir;
    var szaraz = a.createGain(); szaraz.gain.value = 0.8;
    var nedves = a.createGain(); nedves.gain.value = 0.35;
    be.connect(tor); tor.connect(szuro); szuro.connect(szaraz); szuro.connect(terem); terem.connect(nedves);
    szaraz.connect(a.destination); nedves.connect(a.destination);
    mester = be;
    return be;
  }

  function haSzotag(a, t0, f0, mp, hangero, vibrato) {
    var ki = mesterLanc(a);
    var o = a.createOscillator(), g = a.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.18, t0);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.78, t0 + mp);
    if (vibrato) {
      var lfo = a.createOscillator(), lg = a.createGain();
      lfo.frequency.value = 6.5; lg.gain.value = f0 * 0.05;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0); lfo.stop(t0 + mp + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(hangero, t0 + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + mp);
    [[760, 5, 1], [1180, 7, 0.55], [2600, 9, 0.2]].forEach(function (f) {
      var bp = a.createBiquadFilter(), fg = a.createGain();
      bp.type = 'bandpass'; bp.frequency.value = f[0]; bp.Q.value = f[1]; fg.gain.value = f[2];
      o.connect(bp); bp.connect(fg); fg.connect(g);
    });
    g.connect(ki);
    o.start(t0); o.stop(t0 + mp + 0.05);
    // "h": rövid, levegős zaj a szótag elején
    var zaj = a.createBufferSource(), zb = a.createBuffer(1, Math.floor(a.sampleRate * 0.08), a.sampleRate), zd = zb.getChannelData(0);
    for (var i = 0; i < zd.length; i++) { zd[i] = Math.random() * 2 - 1; }
    zaj.buffer = zb;
    var zf = a.createBiquadFilter(); zf.type = 'bandpass'; zf.frequency.value = 2200; zf.Q.value = 0.9;
    var zg = a.createGain();
    zg.gain.setValueAtTime(hangero * 0.5, t0 - 0.02 < a.currentTime ? a.currentTime : t0 - 0.02);
    zg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
    zaj.connect(zf); zf.connect(zg); zg.connect(ki);
    zaj.start(Math.max(a.currentTime, t0 - 0.02));
  }

  function nevet(rovid) {
    if (vanVideo) { return; }
    var a = hang();
    if (!a) { return; }
    var t = a.currentTime + 0.03;
    var db = rovid ? 2 : 4;
    for (var i = 0; i < db; i++) { haSzotag(a, t, 118 - i * 4, 0.17, 0.5 - i * 0.04, false); t += 0.25; }
    haSzotag(a, t, 100, rovid ? 0.55 : 1.1, 0.6, true);
  }

  /* ---------- Képernyő: gépelés, sáv, visszaszámláló ---------- */
  async function gepel() {
    var term = $('term');
    if (calm) { term.textContent = SOROK.join('\n'); return; }
    for (var i = 0; i < SOROK.length; i++) {
      for (var c = 0; c < SOROK[i].length; c++) { term.textContent += SOROK[i].charAt(c); await sleep(22); }
      term.textContent += '\n';
      await sleep(260);
    }
    // utána új sorok jönnek, a régiek felgörgetődnek
    var db = 0;
    setInterval(function () {
      var sorok = term.textContent.split('\n').filter(Boolean);
      sorok.push(EXTRA[db++ % EXTRA.length]);
      term.textContent = sorok.slice(-7).join('\n') + '\n';
    }, 1900);
  }

  function sav() {
    var n = 0, fill = $('barfill'), num = $('barnum');
    var t = setInterval(function () {
      n = Math.min(99, n + 1 + ((Math.random() * 3) | 0));
      fill.style.width = n + '%';
      num.textContent = 'Fájlok titkosítása: ' + n + '%';
      if (n >= 99) { clearInterval(t); }
    }, 180);
  }

  function visszaszamlal() {
    var vege = Date.now() + 72 * 3600 * 1000;
    var el = $('timer');
    function ir() {
      var s = Math.max(0, Math.floor((vege - Date.now()) / 1000));
      var p = function (x) { return (x < 10 ? '0' : '') + x; };
      var tized = Math.floor(((vege - Date.now()) % 1000) / 100);
      el.innerHTML = p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60) + '<small>.' + (tized < 0 ? 0 : tized) + '</small>';
    }
    ir();
    setInterval(ir, 100);
  }

  /* ---------- Fizetés gomb (csak poén) ---------- */
  var fizDb = 0;
  $('pay').addEventListener('click', function () {
    $('paymsg').textContent = FIZETES[fizDb++ % FIZETES.length];
    csipp(200, 0.2, 'square', 0, 0.07);
    nevet(true);
  });

  /* ---------- Kódablak ---------- */
  var box = $('codebox'), code = $('code'), msg = $('codemsg'), probalkozas = 0;

  function kodablakNyit() {
    $('screen').inert = true;
    box.hidden = false;
    code.focus();
  }

  code.addEventListener('input', function () { code.value = code.value.replace(/\D/g, ''); });

  $('codeform').addEventListener('submit', function (e) {
    e.preventDefault();
    if (code.value === KOD) { siker(); return; }
    // Minden rossz próbálkozásnál újra piros hibaüzenet jön, mindig más szöveggel.
    probalkozas++;
    msg.className = 'err';
    msg.textContent = HIBAK[(probalkozas - 1) % HIBAK.length] + (probalkozas >= 5 ? ' Tipp: négyjegyű évszám.' : '');
    $('tries').textContent = 'Próbálkozások: ' + probalkozas;
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
    code.value = '';
    code.focus();
    csipp(150, 0.28, 'sawtooth', 0, 0.09);
    csipp(110, 0.28, 'sawtooth', 0.12, 0.09);
    nevet(true);
  });

  function siker() {
    // A szerver jegyzi meg erről az IP-ről, hogy a kód helyes volt; csak utána jön be a valódi főoldal.
    fetch('/api/vicc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kod: code.value }) })
      .then(function (r) {
        if (!r.ok) { throw new Error('nem fogadta el'); }
        gyors = true;
        csipp(523, 0.18, 'triangle', 0, 0.1); csipp(659, 0.18, 'triangle', 0.14, 0.1); csipp(784, 0.4, 'triangle', 0.28, 0.1);
        msg.className = 'err ok';
        msg.textContent = 'ACCESS GRANTED. Üdv újra, főnök.';
        setTimeout(function () { location.replace('/'); }, 1800);
      })
      .catch(function () {
        msg.className = 'err';
        msg.textContent = 'A szerver nem válaszol. Próbáld újra.';
      });
  }

  /* ---------- Indítás: a gomb kell, hogy a böngésző engedje a hangot ---------- */
  $('enter').addEventListener('click', async function () {
    $('gate').hidden = true;
    $('screen').hidden = false;
    $('figure').classList.add('on');
    esoInditas();
    hang();
    if (!calm) { nevetesKitores(); szemInditas(); if (window.innerWidth >= 700) { popupInditas(); } }
    if (vanVideo) { vid.play().catch(function () { vid.muted = true; vid.play(); }); } else { nevet(false); }
    gepel();
    sav();
    visszaszamlal();
    await sleep(calm ? 2500 : NYITAS_MS);
    kodablakNyit();
  });
})();

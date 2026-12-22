// Ricsi összesítő oldala: /dashboard (felület) és /api/dashboard/* (API).
// Belépés: Ricsi a RICSI_EMAIL címére kér egy 15 percig élő, egyszer használható belépőlinket.
// A link nem léptet be magától (a levelezők linkellenőrzője megnyithatja): az oldal egy gombbal POST-olja.
// Belépés után HttpOnly süti tartja a munkamenetet. A tokeneket csak SHA-256 hash-ként tároljuk.
import type { Env } from "./env";
import { ALLOMASOK } from "./allomasok";
import { sendMail } from "./mail";
import { rendelesSorok, type Order } from "./megrendeles";
import { esc, formatDatum, hiba, json, nowIso, randomToken, readJson } from "./util";

const SUTI = "__Host-dashboard";
const BELEPO_PERC = 15;
const MUNKAMENET_NAP = 60;
const MAX_BELEPO_ORANKENT = 5;
const LEZART_LIMIT = 30;
const TOKEN_RE = /^[A-Za-z0-9_-]{40,64}$/;

const nemEngedett = () => hiba("Nem engedélyezett módszer.", 405);

async function sha256(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

function sutiErtek(request: Request): string | null {
  const c = request.headers.get("Cookie") ?? "";
  for (const part of c.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === SUTI) return part.slice(i + 1).trim();
  }
  return null;
}

function sutiFejlec(ertek: string, maxAge: number): string {
  return `${SUTI}=${ertek}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`;
}

async function munkamenetOk(request: Request, env: Env): Promise<boolean> {
  const t = sutiErtek(request);
  if (!t || !TOKEN_RE.test(t)) return false;
  const r = await env.DB.prepare(`SELECT 1 AS x FROM pult_munkamenet WHERE hash = ? AND lejar > ?`).bind(await sha256(t), nowIso()).first();
  return !!r;
}

export async function handleDashboard(request: Request, env: Env, _ctx: ExecutionContext, parts: string[]): Promise<Response> {
  // parts: ["dashboard", ...rest]
  const rest = parts.slice(1);
  const m = request.method;
  if (rest.length === 0) return m === "GET" ? lista(request, env) : nemEngedett();
  if (rest.length === 2 && rest[0] === "rendeles") return m === "GET" ? reszletek(request, env, rest[1]) : nemEngedett();
  if (rest.length === 1) {
    if (m !== "POST") return nemEngedett();
    switch (rest[0]) {
      case "link":
        return linkKeres(env);
      case "be":
        return belep(request, env);
      case "ki":
        return kilep(request, env);
    }
  }
  return hiba("Nem található.", 404);
}

/** Belépőlink küldése. A válasz mindig ugyanaz, a cím fix (RICSI_EMAIL), kívülről nem adható meg. */
async function linkKeres(env: Env): Promise<Response> {
  const most = new Date();
  const oraja = new Date(most.getTime() - 3600_000).toISOString();
  const c = await env.DB.prepare(`SELECT COUNT(*) AS n FROM pult_belepo WHERE letrehozva > ?`).bind(oraja).first<{ n: number }>();
  if ((c?.n ?? 0) >= MAX_BELEPO_ORANKENT) {
    return hiba("Most túl sok belépőlinket kértél. Várj egy órát, vagy használd a legutóbbi levelet.", 429);
  }
  // Takarítás: lejárt belépők és munkamenetek.
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM pult_belepo WHERE lejar < ?`).bind(oraja),
    env.DB.prepare(`DELETE FROM pult_munkamenet WHERE lejar < ?`).bind(most.toISOString()),
  ]);

  const token = randomToken();
  const lejar = new Date(most.getTime() + BELEPO_PERC * 60_000).toISOString();
  await env.DB.prepare(`INSERT INTO pult_belepo (hash, letrehozva, lejar) VALUES (?, ?, ?)`).bind(await sha256(token), most.toISOString(), lejar).run();

  const link = `${env.SITE_URL.replace(/\/+$/, "")}/dashboard/be/${token}`;
  const szoveg = `Belépés a megrendelések összesítőjéhez:\n${link}\n\nA link ${BELEPO_PERC} percig érvényes, és csak egyszer használható. Ha nem te kérted, ne nyisd meg, és ne küldd tovább.`;
  const r = await sendMail(env, {
    to: env.RICSI_EMAIL,
    subject: "Roll’n’Door – belépőlink a megrendelésekhez",
    text: szoveg,
    html:
      `<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.5;color:#222;max-width:560px">` +
      `<p>Belépés a megrendelések összesítőjéhez:</p>` +
      `<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;padding:14px 24px;background:#d4a373;color:#1c1c1c;text-decoration:none;border-radius:8px;font-weight:bold">Belépés</a></p>` +
      `<p style="color:#666">A link ${BELEPO_PERC} percig érvényes, és csak egyszer használható. Ha nem te kérted, ne nyisd meg, és ne küldd tovább.</p></div>`,
    replyTo: `belepes@${env.REPLY_DOMAIN}`,
    fromName: "Roll’n’Door",
  });
  if (!r.ok) return hiba("A levelet most nem sikerült elküldeni. Próbáld újra pár perc múlva.", 502);
  return json({ ok: true });
}

async function belep(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body.ok) return body.res;
  const t = body.value.token;
  const rossz = () => hiba("Ez a belépőlink lejárt vagy már felhasználták. Kérj újat.", 401);
  if (typeof t !== "string" || !TOKEN_RE.test(t)) return rossz();

  const most = nowIso();
  // Egyszer használható: csak az a kérés lép be, amelyik ténylegesen átállítja a felhasznalva mezőt.
  const r = await env.DB.prepare(`UPDATE pult_belepo SET felhasznalva = ? WHERE hash = ? AND felhasznalva IS NULL AND lejar > ?`)
    .bind(most, await sha256(t), most)
    .run();
  if (!r.meta.changes) return rossz();

  const munkamenet = randomToken();
  const lejar = new Date(Date.now() + MUNKAMENET_NAP * 86400_000).toISOString();
  await env.DB.prepare(`INSERT INTO pult_munkamenet (hash, letrehozva, lejar) VALUES (?, ?, ?)`).bind(await sha256(munkamenet), most, lejar).run();
  const res = json({ ok: true });
  res.headers.append("Set-Cookie", sutiFejlec(munkamenet, MUNKAMENET_NAP * 86400));
  return res;
}

async function kilep(request: Request, env: Env): Promise<Response> {
  const t = sutiErtek(request);
  if (t && TOKEN_RE.test(t)) await env.DB.prepare(`DELETE FROM pult_munkamenet WHERE hash = ?`).bind(await sha256(t)).run();
  const res = json({ ok: true });
  res.headers.append("Set-Cookie", sutiFejlec("", 0));
  return res;
}

// --- Összesítő lista ---

interface Sor {
  id: number;
  nev: string;
  telefon: string | null;
  email: string | null;
  ajanlat_osszeg: number | null;
  allomas: number;
  statusz: "aktiv" | "lezarva" | "nem_erdeklodik";
  leiratkozott: number;
  latvanyterv_jovahagyva: string | null;
  varhato_beszereles: string | null;
  allomas_valtas_ideje: string | null;
  letrehozva: string;
  ricsi_token: string;
  utolso_be: string | null;
  utolso_be_szoveg: string | null;
  utolso_reakcio: string | null;
}

type Csoport = "ram_var" | "keszul" | "ugyfelre_var";

const SOR_SQL = `
SELECT m.id, m.nev, m.telefon, m.email, m.ajanlat_osszeg, m.allomas, m.statusz, m.leiratkozott, m.latvanyterv_jovahagyva, m.varhato_beszereles,
       m.allomas_valtas_ideje, m.letrehozva, m.ricsi_token,
       (SELECT MAX(ido) FROM uzenet WHERE megrendeles_id = m.id AND irany = 'be') AS utolso_be,
       (SELECT szoveg FROM uzenet WHERE megrendeles_id = m.id AND irany = 'be' ORDER BY id DESC LIMIT 1) AS utolso_be_szoveg,
       (SELECT MAX(ido) FROM uzenet WHERE megrendeles_id = m.id AND irany IN ('ki', 'megjegyzes')) AS utolso_reakcio
FROM megrendeles m`;

/** Van-e olyan ügyfél-üzenet, amire Ricsi azóta nem reagált (válasz, megjegyzés vagy állomásváltás). */
function valaszraVar(s: Sor): boolean {
  if (!s.utolso_be) return false;
  const reakcio = [s.utolso_reakcio, s.allomas_valtas_ideje].filter((x): x is string => !!x).sort().pop();
  return !reakcio || s.utolso_be > reakcio;
}

function besorol(s: Sor): { csoport: Csoport; teendo: string } {
  // Az 1. állomáson az igény szövege maga is ügyfél-üzenet: ott mindig a hívás a teendő.
  if (s.allomas === 1) return { csoport: "ram_var", teendo: "Új igény: hívd fel" };
  if (valaszraVar(s)) {
    const sz = (s.utolso_be_szoveg ?? "").replace(/\s+/g, " ").trim();
    return { csoport: "ram_var", teendo: sz ? `Ügyfél: „${sz.length > 90 ? sz.slice(0, 89) + "…" : sz}”` : "Új üzenet az ügyféltől" };
  }
  switch (s.allomas) {
    case 2:
      return { csoport: "ram_var", teendo: "Ajánlatot kell küldeni" };
    case 3:
      return { csoport: "ugyfelre_var", teendo: "Az ajánlatra vár" };
    case 4:
      return { csoport: "ram_var", teendo: "Látványtervet kell feltölteni" };
    case 5:
      return s.latvanyterv_jovahagyva
        ? { csoport: "ram_var", teendo: "Jóváhagyta: indulhat a gyártás" }
        : { csoport: "ugyfelre_var", teendo: "A látványterv jóváhagyására vár" };
    case 6:
      return s.varhato_beszereles
        ? { csoport: "keszul", teendo: `Beszerelés: ${formatDatum(s.varhato_beszereles)}` }
        : { csoport: "keszul", teendo: "Még nincs beszerelési időpont" };
    default:
      return { csoport: "ugyfelre_var", teendo: "Beszerelve: véleményre vár, lezárható" };
  }
}

function napja(iso: string | null, most: number): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.floor((most - t) / 86400_000)) : 0;
}

/** Átmeneti nyitott mód (DASHBOARD_NYILT=1): nincs belépés, amíg csak próbaadat van. A kapcsoló törlésével újra kell a belépés. */
async function belepesKell(request: Request, env: Env): Promise<Response | null> {
  if (env.DASHBOARD_NYILT === "1" || (await munkamenetOk(request, env))) return null;
  return json({ ok: false, belepes: true, hiba: "Lépj be." }, 401);
}

const HONAPOK_ROVID = 6; // az érdeklődők havi grafikonja ennyi hónapot mutat
const TEVEKENYSEG_DB = 10;

/** Mini ERP-nézet: pénz, folyamat, ütemterv, havi forgalom, legutóbbi események. Csak a megrendelés-adatokból számol, új tábla nincs. */
async function erpAdat(env: Env, aktiv: Sor[], nevek: Map<number, string>, most: number) {
  const ma = new Date(most);
  const harmincNapja = new Date(most - 30 * 86400_000).toISOString();
  const kezdo = new Date(Date.UTC(ma.getUTCFullYear(), ma.getUTCMonth() - (HONAPOK_ROVID - 1), 1)).toISOString().slice(0, 10);

  const [havi, kesz, atfutas, allomasEsemeny, uzenetEsemeny] = await Promise.all([
    env.DB.prepare(
      `SELECT substr(letrehozva, 1, 7) AS ho, COUNT(*) AS erdeklodo,
              SUM(EXISTS (SELECT 1 FROM allomas_naplo n WHERE n.megrendeles_id = m.id AND n.allomas >= 4)) AS rendelt
       FROM megrendeles m WHERE letrehozva >= ? GROUP BY ho`,
    ).bind(kezdo).all<{ ho: string; erdeklodo: number; rendelt: number }>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS db, COALESCE(SUM(osszeg), 0) AS osszeg FROM
         (SELECT m.id, m.ajanlat_osszeg AS osszeg FROM allomas_naplo n JOIN megrendeles m ON m.id = n.megrendeles_id
          WHERE n.allomas = 7 AND n.ido >= ? GROUP BY m.id)`,
    ).bind(harmincNapja).first<{ db: number; osszeg: number }>(),
    env.DB.prepare(
      `SELECT AVG(julianday(x.ido) - julianday(m.letrehozva)) AS nap FROM megrendeles m
       JOIN (SELECT megrendeles_id, MIN(ido) AS ido FROM allomas_naplo WHERE allomas = 7 GROUP BY megrendeles_id) x ON x.megrendeles_id = m.id`,
    ).first<{ nap: number | null }>(),
    env.DB.prepare(
      `SELECT m.id, m.nev, m.ricsi_token, n.allomas, n.ido FROM allomas_naplo n JOIN megrendeles m ON m.id = n.megrendeles_id ORDER BY n.ido DESC LIMIT ?`,
    ).bind(TEVEKENYSEG_DB).all<{ id: number; nev: string; ricsi_token: string; allomas: number; ido: string }>(),
    env.DB.prepare(
      `SELECT m.id, m.nev, m.ricsi_token, u.ido FROM uzenet u JOIN megrendeles m ON m.id = u.megrendeles_id WHERE u.irany = 'be' ORDER BY u.ido DESC LIMIT ?`,
    ).bind(TEVEKENYSEG_DB).all<{ id: number; nev: string; ricsi_token: string; ido: string }>(),
  ]);

  const osszeg = (s: Sor) => s.ajanlat_osszeg ?? 0;
  const folyamat = [...nevek].map(([n, nev]) => {
    const sorok = aktiv.filter((s) => s.allomas === n);
    return { n, nev, db: sorok.length, osszeg: sorok.reduce((a, s) => a + osszeg(s), 0) };
  });
  const allomasOsszeg = (tol: number, ig: number) => aktiv.filter((s) => s.allomas >= tol && s.allomas <= ig).reduce((a, s) => a + osszeg(s), 0);

  // Hiányzó hónapok nullával, hogy a grafikon mindig HONAPOK_ROVID oszlop legyen.
  const hoMap = new Map(havi.results.map((r) => [r.ho, r]));
  const honapok = Array.from({ length: HONAPOK_ROVID }, (_, i) => {
    const ho = new Date(Date.UTC(ma.getUTCFullYear(), ma.getUTCMonth() - (HONAPOK_ROVID - 1 - i), 1)).toISOString().slice(0, 7);
    const r = hoMap.get(ho);
    return { ho, erdeklodo: r?.erdeklodo ?? 0, rendelt: r?.rendelt ?? 0 };
  });
  const erdeklodo = honapok.reduce((a, r) => a + r.erdeklodo, 0);
  const rendelt = honapok.reduce((a, r) => a + r.rendelt, 0);

  const tevekenyseg = [
    ...allomasEsemeny.results.map((r) => ({
      ido: r.ido, id: r.id, nev: r.nev, link: `/m/${r.ricsi_token}`,
      szoveg: r.allomas === 1 ? "Új igény érkezett" : `Állomás: ${nevek.get(r.allomas) ?? r.allomas}`,
    })),
    ...uzenetEsemeny.results.map((r) => ({ ido: r.ido, id: r.id, nev: r.nev, link: `/m/${r.ricsi_token}`, szoveg: "Üzenetet írt" })),
  ]
    .sort((a, b) => (a.ido < b.ido ? 1 : -1))
    .slice(0, TEVEKENYSEG_DB)
    .map((e) => ({ ...e, napja: napja(e.ido, most) }));

  // Figyelmeztetések: ami késik vagy elakadt. A küszöbök a TERV.md ígéreteiből jönnek (1 munkanapon belüli hívás, kb. 4 hét gyártás, 7. napi ajánlat-emlékeztető).
  const figyelem = aktiv
    .flatMap((s) => {
      const itt = napja(s.allomas_valtas_ideje ?? s.letrehozva, most);
      const ki: { szoveg: string; sulyos: boolean }[] = [];
      if (s.allomas === 1 && itt >= 1) ki.push({ szoveg: `Új igény ${itt} napja vár hívásra`, sulyos: true });
      if (valaszraVar(s) && s.utolso_be && napja(s.utolso_be, most) >= 2) ki.push({ szoveg: `Az ügyfél üzenetére ${napja(s.utolso_be, most)} napja nincs válasz`, sulyos: true });
      if (s.allomas === 3 && itt >= 7) ki.push({ szoveg: `Az ajánlatra ${itt} napja nincs válasz`, sulyos: false });
      if (s.allomas === 6 && !s.varhato_beszereles) ki.push({ szoveg: "Nincs beszerelési időpont", sulyos: false });
      if (s.allomas === 6 && itt > 28) ki.push({ szoveg: `${itt} napja gyártás alatt (kb. 4 hét a terv)`, sulyos: false });
      return ki.map((k) => ({ id: s.id, nev: s.nev, ...k }));
    })
    .sort((a, b) => Number(b.sulyos) - Number(a.sulyos) || a.id - b.id)
    .slice(0, 8);

  return {
    figyelem,
    kpi: {
      aktiv: aktiv.length,
      ajanlatban: allomasOsszeg(3, 3),
      gyartasban: allomasOsszeg(4, 6),
      kesz30: { db: kesz?.db ?? 0, osszeg: kesz?.osszeg ?? 0 },
      atfutas_nap: atfutas?.nap == null ? null : Math.round(atfutas.nap),
      konverzio: { erdeklodo, rendelt },
    },
    folyamat,
    naptar: aktiv
      .filter((s) => s.allomas === 6 && s.varhato_beszereles)
      .sort((a, b) => (a.varhato_beszereles! < b.varhato_beszereles! ? -1 : 1))
      .map((s) => ({ id: s.id, nev: s.nev, datum: s.varhato_beszereles, link: `/m/${s.ricsi_token}` })),
    havi: honapok,
    tevekenyseg,
  };
}

async function lista(request: Request, env: Env): Promise<Response> {
  const tiltva = await belepesKell(request, env);
  if (tiltva) return tiltva;
  const nyitott = env.DASHBOARD_NYILT === "1";

  const [aktiv, lezart] = await Promise.all([
    env.DB.prepare(`${SOR_SQL} WHERE m.statusz = 'aktiv'`).all<Sor>(),
    env.DB.prepare(`${SOR_SQL} WHERE m.statusz <> 'aktiv' ORDER BY m.id DESC LIMIT ?`).bind(LEZART_LIMIT).all<Sor>(),
  ]);
  const most = Date.now();
  const nevek = new Map(ALLOMASOK.map((a) => [a.n, a.nev]));
  const erp = await erpAdat(env, aktiv.results, nevek, most);
  const elem = (s: Sor, teendo: string) => ({
    id: s.id,
    nev: s.nev,
    telefon: s.telefon,
    email: s.email,
    osszeg: s.ajanlat_osszeg,
    allomas: s.allomas,
    allomas_nev: nevek.get(s.allomas) ?? String(s.allomas),
    napja: napja(s.allomas_valtas_ideje ?? s.letrehozva, most),
    teendo,
    statusz: s.statusz,
    leiratkozott: s.leiratkozott === 1,
    link: `/m/${s.ricsi_token}`,
  });

  const csoportok: Record<Csoport, ReturnType<typeof elem>[]> = { ram_var: [], keszul: [], ugyfelre_var: [] };
  for (const s of aktiv.results) {
    const b = besorol(s);
    csoportok[b.csoport].push(elem(s, b.teendo));
  }
  // A legrégebb óta álló legyen elöl.
  for (const k of Object.keys(csoportok) as Csoport[]) csoportok[k].sort((a, b) => b.napja - a.napja || a.id - b.id);

  return json({
    ok: true,
    nyitott,
    erp,
    csoportok: [
      { kulcs: "ram_var", cim: "Rám vár", elemek: csoportok.ram_var },
      { kulcs: "keszul", cim: "Készül", elemek: csoportok.keszul },
      { kulcs: "ugyfelre_var", cim: "Ügyfélre vár", elemek: csoportok.ugyfelre_var },
    ],
    lezartak: lezart.results.map((s) => elem(s, s.statusz === "lezarva" ? "Lezárva" : "Nem érdeklődik")),
  });
}

// --- Egy megrendelés részletei ---

const FAJL_CIMKE: Record<string, string> = { nyilas: "nyílásfotó", latvanyterv: "látványterv", kesz: "kész fotó", csatolmany: "csatolmány" };

async function reszletek(request: Request, env: Env, idSzoveg: string): Promise<Response> {
  const tiltva = await belepesKell(request, env);
  if (tiltva) return tiltva;
  if (!/^\d{1,9}$/.test(idSzoveg)) return hiba("Nem található.", 404);
  const id = Number(idSzoveg);

  const [sor, extra, naplo, uzenetek, fajlok] = await Promise.all([
    env.DB.prepare(`${SOR_SQL} WHERE m.id = ?`).bind(id).first<Sor>(),
    env.DB.prepare(`SELECT forras, uzenet, igeny_json FROM megrendeles WHERE id = ?`).bind(id).first<Pick<Order, "forras" | "uzenet" | "igeny_json">>(),
    env.DB.prepare(`SELECT allomas, MIN(ido) AS ido FROM allomas_naplo WHERE megrendeles_id = ? GROUP BY allomas`).bind(id).all<{ allomas: number; ido: string }>(),
    env.DB.prepare(`SELECT irany, targy, substr(COALESCE(szoveg, ''), 1, 400) AS szoveg, ido FROM uzenet WHERE megrendeles_id = ? ORDER BY id DESC LIMIT 8`)
      .bind(id)
      .all<{ irany: string; targy: string | null; szoveg: string; ido: string }>(),
    env.DB.prepare(`SELECT tipus, COUNT(*) AS db FROM fajl WHERE megrendeles_id = ? GROUP BY tipus`).bind(id).all<{ tipus: string; db: number }>(),
  ]);
  if (!sor || !extra) return hiba("Nem található.", 404);

  const most = Date.now();
  const nevek = new Map(ALLOMASOK.map((a) => [a.n, a.nev]));
  const elertIdo = new Map(naplo.results.map((r) => [r.allomas, r.ido]));
  return json({
    ok: true,
    id: sor.id,
    nev: sor.nev,
    email: sor.email,
    telefon: sor.telefon,
    forras: extra.forras,
    statusz: sor.statusz,
    leiratkozott: sor.leiratkozott === 1,
    allomas: sor.allomas,
    allomas_nev: nevek.get(sor.allomas) ?? String(sor.allomas),
    napja: napja(sor.allomas_valtas_ideje ?? sor.letrehozva, most),
    teendo: sor.statusz === "aktiv" ? besorol(sor).teendo : sor.statusz === "lezarva" ? "Lezárva" : "Nem érdeklődik",
    osszeg: sor.ajanlat_osszeg,
    varhato_beszereles: sor.varhato_beszereles,
    latvanyterv_jovahagyva: sor.latvanyterv_jovahagyva,
    letrehozva: sor.letrehozva,
    link: `/m/${sor.ricsi_token}`,
    rendeles: rendelesSorok(extra as Order),
    idovonal: [...nevek].map(([n, nev]) => ({ n, nev, ido: elertIdo.get(n) ?? null })),
    uzenetek: uzenetek.results,
    fajlok: fajlok.results.map((f) => ({ tipus: FAJL_CIMKE[f.tipus] ?? f.tipus, db: f.db })),
  });
}

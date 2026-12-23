// IDEIGLENES VICC (Ricsinek): a főoldal addig a „megtámadott” oldalt mutatja, amíg az IP-címről nem érkezik helyes kód.
// Élesítés előtt törölni (lásd docs/ATADAS.md): ez a fájl, az index.ts két sora, a wrangler.jsonc két útvonala, a vicc_ip tábla.
import type { Env } from "./env";
import { hiba, json, nowIso, readJson, str } from "./util";

const KOD = "1975";

// Az IP-t csak sózott SHA-256 hash-ként tároljuk, nyers cím nem kerül az adatbázisba.
async function ipHash(request: Request): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "helyi";
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`vicc|${ip}`)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Igaz, ha erről az IP-ről már beírták a helyes kódot. Adatbázis-hibánál a valódi oldal látszik (inkább ne törjön el semmi). */
export async function ipFeloldva(request: Request, env: Env): Promise<boolean> {
  try {
    const r = await env.DB.prepare(`SELECT 1 AS x FROM vicc_ip WHERE hash = ?`).bind(await ipHash(request)).first();
    return !!r;
  } catch {
    return true;
  }
}

export async function handleVicc(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return hiba("Nem engedélyezett módszer.", 405);
  const body = await readJson(request);
  if (!body.ok) return body.res;
  if (str(body.value.kod, 16) !== KOD) return json({ ok: false }, 403);
  await env.DB.prepare(`INSERT OR IGNORE INTO vicc_ip (hash, feloldva) VALUES (?, ?)`).bind(await ipHash(request), nowIso()).run();
  return json({ ok: true });
}

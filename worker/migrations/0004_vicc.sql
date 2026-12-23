-- IDEIGLENES VICC (Ricsinek): az IP-címenkénti feloldás. Élesítés előtt: DROP TABLE vicc_ip; (lásd docs/ATADAS.md)
-- Helyben:  node node_modules/wrangler/bin/wrangler.js d1 execute rollndoor --local  --file=worker/migrations/0004_vicc.sql
-- Élesben:  node node_modules/wrangler/bin/wrangler.js d1 execute rollndoor --remote --file=worker/migrations/0004_vicc.sql
-- Az IP-t csak sózott SHA-256 hash-ként tároljuk.

CREATE TABLE IF NOT EXISTS vicc_ip (
  hash TEXT PRIMARY KEY,
  feloldva TEXT NOT NULL
);

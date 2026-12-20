// Menyiapkan database MySQL: buat database & tabel, trigger append-only, akun demo, dan data simulasi.
// Jalankan: npm run db:setup              (buat bila belum ada, isi data bila tabel paket masih kosong)
//           npm run db:setup -- --reset   (hapus semua tabel lalu buat ulang)
//           npm run db:setup -- --total=300

import { config } from "dotenv";
config({ path: ".env.local" });

import { readFileSync } from "node:fs";
import mysql, { type Connection, type RowDataPacket } from "mysql2/promise";
import { generateSeed } from "../src/lib/seed/generate";
import { KELURAHAN } from "../src/lib/seed/kelurahan";
import { DEMO_USERS, demoEmail } from "../src/lib/seed/users";
import { hashPassword } from "../src/lib/server/auth";
import { disputeToRow, locationToRow, logToRow, packageToRow } from "../src/lib/server/repo";

const TABLES = ["photos", "access_logs", "dispute_messages", "disputes", "anomalies", "handover_logs", "recipient_locations", "packages", "users", "kelurahan", "meta"];

function fail(msg: string): never {
  console.error(`\n${msg}\n`);
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? "";
if (!url) fail("DATABASE_URL belum diisi di .env.local, contoh: mysql://root@127.0.0.1:3306/sampai");
const salt = process.env.LOOKUP_SALT ?? "";
if (salt.length < 16) fail("LOOKUP_SALT minimal 16 karakter acak.");
const password = process.env.DEMO_PASSWORD ?? "";
if (password.length < 8) fail("DEMO_PASSWORD minimal 8 karakter.");

const reset = process.argv.includes("--reset");
const totalArg = process.argv.find((a) => a.startsWith("--total="));
const total = totalArg ? Math.max(50, Number(totalArg.split("=")[1]) || 2000) : 2000;

async function bulkInsert(c: Connection, table: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((r) => cols.map((k) => r[k] ?? null));
    await c.query(`INSERT INTO ${table} (${cols.map((k) => `\`${k}\``).join(", ")}) VALUES ?`, [chunk]);
  }
}

async function main() {
  const u = new URL(url);
  const dbName = decodeURIComponent(u.pathname.replace(/^\//, "")) || "sampai";
  const serverUrl = new URL(url);
  serverUrl.pathname = "/";
  const c = await mysql.createConnection({
    uri: serverUrl.toString(),
    multipleStatements: true,
    charset: "utf8mb4",
  }).catch((e: Error) => fail(`Tidak bisa terhubung ke MySQL di ${u.hostname}:${u.port || 3306} (${e.message}). Pastikan MySQL berjalan (Laragon: Start All).`));

  await c.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await c.query(`USE \`${dbName}\``);
  if (reset) {
    for (const t of TABLES) await c.query(`DROP TABLE IF EXISTS \`${t}\``);
    console.log("Tabel lama dihapus.");
  }
  if (!reset) {
    const [old] = await c.query<RowDataPacket[]>("SHOW TABLES LIKE 'packages'");
    if (old.length) {
      const [cols] = await c.query<RowDataPacket[]>("SHOW COLUMNS FROM packages LIKE 'home_lat'");
      if (cols.length) fail("Skema lama terdeteksi (lokasi rumah masih di tabel paket). Jalankan: npm run db:setup -- --reset");
    }
  }
  await c.query(readFileSync("sql/schema.sql", "utf8"));
  console.log(`Skema siap di database \`${dbName}\` (termasuk trigger append-only).`);

  for (let i = 0; i < KELURAHAN.length; i++) {
    const k = KELURAHAN[i];
    await c.query(
      "INSERT IGNORE INTO kelurahan (id, name, kecamatan, office_lat, office_lng, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
      [k.id, k.name, k.kecamatan, k.office.lat, k.office.lng, i + 1],
    );
  }
  console.log(`Daftar kelurahan dasar siap (${KELURAHAN.length} entri, entri tambahan tetap dipertahankan).`);

  for (const user of DEMO_USERS) {
    await c.query(
      "INSERT INTO users (uid, email, name, role, kelurahan, password_hash) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE email = VALUES(email), name = VALUES(name), role = VALUES(role), kelurahan = VALUES(kelurahan), password_hash = VALUES(password_hash)",
      [user.uid, demoEmail(user.uid), user.name, user.role, user.kelurahan, await hashPassword(password)],
    );
  }
  console.log(`${DEMO_USERS.length} akun demo siap (email: <uid dengan titik>@sampai.test, kata sandi: DEMO_PASSWORD).`);

  const [cnt] = await c.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM packages");
  if (Number(cnt[0].n) > 0) {
    console.log(`Tabel paket sudah berisi ${cnt[0].n} baris; data simulasi tidak ditimpa. Pakai --reset untuk membuat ulang.`);
  } else {
    const data = await generateSeed({ total, now: Date.now(), salt });
    await bulkInsert(c, "packages", data.packages.map((p) => packageToRow(p, 1)));
    await bulkInsert(c, "handover_logs", data.logs.map((l) => logToRow(l, 1)));
    await bulkInsert(c, "disputes", data.disputes.map((d) => disputeToRow(d, 1)));
    await bulkInsert(c, "recipient_locations", data.locations.map((l) => locationToRow(l, 1)));
    await c.query("UPDATE meta SET v = 1 WHERE k = 'seq'");
    console.log(`Data simulasi: ${data.packages.length} paket, ${data.locations.length} lokasi rumah, ${data.logs.length} log serah terima, ${data.disputes.length} sanggah.`);
  }
  await c.end();
}

main().then(
  () => process.exit(0),
  (e) => fail(`Setup gagal: ${(e as Error).message}`),
);

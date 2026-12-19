// Memastikan kata yang dilarang project tidak muncul di UI, kode, komentar, dan data seed,
// serta tidak ada em dash di kode sumber (aturan antislop R-02 untuk teks UI).
// Daftar kata disusun dari potongan agar file ini sendiri tidak memuatnya secara utuh.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const WORDS = [
  ["hil", "ang"],
  ["ter", "tahan"],
  ["selun", "dup"],
  ["wak", "il"],
].map((p) => p.join(""));
const OTP = ["O", "T", "P"].join("");

const patterns = [
  ...WORDS.map((w) => ({ label: w, re: new RegExp(w, "i") })),
  { label: OTP, re: new RegExp(`\\b${OTP}\\b`, "i") },
  { label: "em dash", re: /—/ },
];

const ROOTS = ["src", "mobile/src", "mobile/App.tsx", "mobile-warga/src", "mobile-warga/App.tsx", "scripts", "public", "firestore.rules", "README.md"];
const EXT = /\.(ts|tsx|js|mjs|json|css|md|rules|webmanifest|html)$/;
const SELF = join("scripts", "check-kata.mjs");

function walk(p, out) {
  let st;
  try {
    st = statSync(p);
  } catch {
    return;
  }
  if (st.isDirectory()) {
    for (const f of readdirSync(p)) walk(join(p, f), out);
  } else if ((EXT.test(p) || p.endsWith(".rules")) && p !== SELF) {
    out.push(p);
  }
}

const files = [];
for (const r of ROOTS) walk(r, files);

let problems = 0;
for (const f of files) {
  const lines = readFileSync(f, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const { label, re } of patterns) {
      if (re.test(line)) {
        problems++;
        console.log(`${f}:${i + 1}  [${label}]  ${line.trim().slice(0, 120)}`);
      }
    }
  });
}

if (problems) {
  console.error(`\n${problems} temuan. Ganti kata/karakter di atas.`);
  process.exit(1);
}
console.log(`Cek kata lulus (${files.length} berkas).`);

import { readFile } from "node:fs/promises";

const [,, file] = process.argv;
if (!file) {
  console.error("usage: node scripts/apply-sql.mjs <sql-file>");
  process.exit(1);
}

const token = (await readFile(process.env.TEMP + "/sb-mgmt-token.txt", "utf8")).trim();
const query = await readFile(file, "utf8");

const res = await fetch(
  "https://api.supabase.com/v1/projects/lbwwriudfloititrlzae/database/query",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  }
);

const text = await res.text();
console.log(`HTTP ${res.status}`);
console.log(text.slice(0, 4000));
process.exit(res.ok ? 0 : 1);

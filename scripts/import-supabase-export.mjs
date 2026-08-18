import fs from "node:fs";
import process from "node:process";
import { Pool } from "pg";

const dataFile = process.argv[2] ?? "attached_assets/user_data_rows_1787095013678.sql";
const usersFile = process.argv[3] ?? "attached_assets/0_users_rows_1787095350403.sql";

function parseSqlLiteral(token) {
  const value = token.trim();
  if (value.toLowerCase() === "null") return null;
  if (value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replaceAll("''", "'");
  }
  if (/^(?:true|false|-?\d+(?:\.\d+)?)$/i.test(value)) return value;
  throw new Error(`Unsupported SQL literal: ${value.slice(0, 80)}`);
}

function parseTuples(sql) {
  const valuesIndex = sql.indexOf(" VALUES ");
  if (valuesIndex < 0 || !sql.trimEnd().endsWith(";")) {
    throw new Error("Expected a single INSERT ... VALUES statement");
  }

  const tuples = [];
  let cursor = valuesIndex + " VALUES ".length;
  while (cursor < sql.length) {
    while (/\s|,/.test(sql[cursor] ?? "")) cursor += 1;
    if (sql[cursor] === ";") break;
    if (sql[cursor] !== "(") throw new Error(`Expected tuple at offset ${cursor}`);
    const start = ++cursor;
    let inString = false;
    let end = -1;
    for (; cursor < sql.length; cursor += 1) {
      const char = sql[cursor];
      if (char === "'") {
        if (inString && sql[cursor + 1] === "'") {
          cursor += 1;
        } else {
          inString = !inString;
        }
      } else if (char === ")" && !inString) {
        end = cursor;
        break;
      }
    }
    if (end < 0 || inString) throw new Error("Unterminated SQL tuple");

    const fields = [];
    let fieldStart = start;
    inString = false;
    for (let i = start; i < end; i += 1) {
      const char = sql[i];
      if (char === "'") {
        if (inString && sql[i + 1] === "'") {
          i += 1;
        } else {
          inString = !inString;
        }
      } else if (char === "," && !inString) {
        fields.push(parseSqlLiteral(sql.slice(fieldStart, i)));
        fieldStart = i + 1;
      }
    }
    fields.push(parseSqlLiteral(sql.slice(fieldStart, end)));
    tuples.push(fields);
    cursor = end + 1;
  }
  return tuples;
}

function parseInsert(filePath, expectedTarget) {
  const sql = fs.readFileSync(filePath, "utf8");
  if (!sql.trimStart().startsWith(expectedTarget)) {
    throw new Error(`${filePath} is not the expected ${expectedTarget} export`);
  }
  return parseTuples(sql);
}

function parseJson(value, label) {
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${error.message}`);
  }
}

const userTuples = parseInsert(usersFile, 'INSERT INTO "auth"."users"');
const dataTuples = parseInsert(dataFile, 'INSERT INTO "public"."user_data"');

const users = userTuples.map((row, index) => {
  if (row.length !== 35) throw new Error(`auth.users row ${index + 1} has ${row.length} fields, expected 35`);
  const [, id, , , email, passwordHash, emailConfirmedAt, , , , , , , , , lastSignInAt, , rawUserMetadata, , createdAt, updatedAt] = row;
  if (!id || !email || !passwordHash) throw new Error(`auth.users row ${index + 1} is missing id, email, or password`);
  if (!/^\$2[aby]\$\d{2}\$/.test(passwordHash)) {
    throw new Error(`auth.users row ${index + 1} does not contain a bcrypt password hash`);
  }
  const metadata = rawUserMetadata ? parseJson(rawUserMetadata, `auth.users row ${index + 1}`) : {};
  return {
    id,
    email: email.trim().toLowerCase(),
    passwordHash,
    name: typeof metadata.name === "string" && metadata.name.trim() ? metadata.name.trim() : email.split("@")[0],
    createdAt,
    updatedAt,
    lastSignInAt: lastSignInAt ?? updatedAt ?? createdAt,
    emailConfirmedAt,
  };
});

const dataRows = dataTuples.map((row, index) => {
  if (row.length !== 3) throw new Error(`user_data row ${index + 1} has ${row.length} fields, expected 3`);
  const [userId, rawData, updatedAt] = row;
  if (!userId || !rawData) throw new Error(`user_data row ${index + 1} is missing data`);
  const data = parseJson(rawData, `user_data row ${index + 1}`);
  if (data.userId && data.userId !== userId) throw new Error(`user_data row ${index + 1} has mismatched userId`);
  return { userId, data, updatedAt };
});

const userIds = new Set(users.map((user) => user.id));
const emails = new Set(users.map((user) => user.email));
if (userIds.size !== users.length) throw new Error("Duplicate auth user IDs in export");
if (emails.size !== users.length) throw new Error("Duplicate auth user emails in export");
for (const row of dataRows) {
  if (!userIds.has(row.userId)) throw new Error(`No auth.users record for data user ${row.userId}`);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  const ids = [...userIds];
  const emailList = [...emails];
  const existing = await client.query(
    "SELECT id, email FROM app_users WHERE id = ANY($1::text[]) OR email = ANY($2::text[])",
    [ids, emailList],
  );
  for (const row of existing.rows) {
    const imported = users.find((user) => user.id === row.id || user.email === row.email);
    if (!imported || imported.id !== row.id || imported.email !== row.email) {
      throw new Error(`Existing app user conflicts with imported identity: ${row.id}`);
    }
  }

  for (const user of users) {
    await client.query(
      `INSERT INTO app_users
         (id, email, password_hash, name, role, created_at, updated_at, last_sign_in_at)
       VALUES ($1, $2, $3, $4, 'user', COALESCE($5::timestamptz, NOW()), COALESCE($6::timestamptz, NOW()), COALESCE($7::timestamptz, NOW()))
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         password_hash = EXCLUDED.password_hash,
         name = EXCLUDED.name,
         updated_at = EXCLUDED.updated_at,
         last_sign_in_at = EXCLUDED.last_sign_in_at`,
      [user.id, user.email, user.passwordHash, user.name, user.createdAt, user.updatedAt, user.lastSignInAt],
    );
  }

  for (const row of dataRows) {
    await client.query(
      `INSERT INTO app_user_data (user_id, data, updated_at)
       VALUES ($1, $2::jsonb, COALESCE($3::timestamptz, NOW()))
       ON CONFLICT (user_id) DO UPDATE SET
         data = EXCLUDED.data,
         updated_at = EXCLUDED.updated_at`,
      [row.userId, JSON.stringify(row.data), row.updatedAt],
    );
  }

  await client.query("COMMIT");
  console.log(`Imported ${users.length} users and ${dataRows.length} user data records.`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
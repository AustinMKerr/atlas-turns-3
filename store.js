"use strict";

const fs = require("fs/promises");
const path = require("path");

function mapPgRow(row) {
  return {
    id: Number(row.id),
    nameKey: row.name_key,
    familyName: row.family_name,
    attending: row.attending === true,
    adults: Number(row.adults),
    kids: Number(row.kids),
    kidsNames: row.kids_names || "",
    contact: row.contact || "",
    note: row.note || "",
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function useSsl(connectionString) {
  if (/sslmode=disable/i.test(connectionString)) return false;
  if (/sslmode=require/i.test(connectionString)) return true;
  return /render\.com/i.test(connectionString);
}

function createPgStore(connectionString) {
  const { Pool } = require("pg");
  const pool = new Pool({
    connectionString,
    ssl: useSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });
  pool.on("error", (err) => {
    console.error("database pool error", err.message);
  });

  const writeParams = (input) => [
    input.nameKey,
    input.familyName,
    input.attending,
    input.adults,
    input.kids,
    input.kidsNames,
    input.contact,
    input.note,
  ];

  return {
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS rsvps (
          id BIGSERIAL PRIMARY KEY,
          name_key TEXT NOT NULL UNIQUE,
          family_name TEXT NOT NULL,
          attending BOOLEAN NOT NULL,
          adults INTEGER NOT NULL,
          kids INTEGER NOT NULL,
          kids_names TEXT NOT NULL DEFAULT '',
          contact TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    },
    async ping() {
      await pool.query("SELECT 1");
    },
    async upsert(input) {
      const existing = await pool.query(
        "SELECT id FROM rsvps WHERE name_key = $1",
        [input.nameKey]
      );
      if (existing.rowCount > 0) {
        const updated = await pool.query(
          `UPDATE rsvps
             SET family_name = $2,
                 attending = $3,
                 adults = $4,
                 kids = $5,
                 kids_names = $6,
                 contact = $7,
                 note = $8,
                 updated_at = NOW()
           WHERE name_key = $1
           RETURNING *`,
          writeParams(input)
        );
        return { updated: true, rsvp: mapPgRow(updated.rows[0]) };
      }
      try {
        const inserted = await pool.query(
          `INSERT INTO rsvps
             (name_key, family_name, attending, adults, kids, kids_names, contact, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          writeParams(input)
        );
        return { updated: false, rsvp: mapPgRow(inserted.rows[0]) };
      } catch (err) {
        if (err.code !== "23505") throw err;
        const updated = await pool.query(
          `UPDATE rsvps
             SET family_name = $2,
                 attending = $3,
                 adults = $4,
                 kids = $5,
                 kids_names = $6,
                 contact = $7,
                 note = $8,
                 updated_at = NOW()
           WHERE name_key = $1
           RETURNING *`,
          writeParams(input)
        );
        return { updated: true, rsvp: mapPgRow(updated.rows[0]) };
      }
    },
    async list() {
      const result = await pool.query(
        "SELECT * FROM rsvps ORDER BY family_name ASC, id ASC"
      );
      return result.rows.map(mapPgRow);
    },
    async remove(id) {
      await pool.query("DELETE FROM rsvps WHERE id = $1", [id]);
    },
    async close() {
      await pool.end();
    },
  };
}

function createFileStore(file) {
  let tail = Promise.resolve();
  const lock = (fn) => {
    const run = tail.then(fn, fn);
    tail = run.then(
      () => {},
      () => {}
    );
    return run;
  };

  async function read() {
    try {
      const text = await fs.readFile(file, "utf8");
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.rsvps)) return { nextId: 1, rsvps: [] };
      return data;
    } catch (err) {
      if (err.code === "ENOENT") return { nextId: 1, rsvps: [] };
      throw err;
    }
  }

  async function write(data) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data));
    await fs.rename(tmp, file);
  }

  return {
    async init() {
      await lock(async () => {
        const data = await read();
        await write(data);
      });
    },
    async ping() {},
    async upsert(input) {
      return lock(async () => {
        const data = await read();
        const now = new Date().toISOString();
        const index = data.rsvps.findIndex((row) => row.nameKey === input.nameKey);
        if (index >= 0) {
          const previous = data.rsvps[index];
          const rsvp = {
            ...previous,
            familyName: input.familyName,
            attending: input.attending,
            adults: input.adults,
            kids: input.kids,
            kidsNames: input.kidsNames,
            contact: input.contact,
            note: input.note,
            updatedAt: now,
          };
          data.rsvps[index] = rsvp;
          await write(data);
          return { updated: true, rsvp };
        }
        const rsvp = {
          id: data.nextId,
          nameKey: input.nameKey,
          familyName: input.familyName,
          attending: input.attending,
          adults: input.adults,
          kids: input.kids,
          kidsNames: input.kidsNames,
          contact: input.contact,
          note: input.note,
          createdAt: now,
          updatedAt: now,
        };
        data.nextId += 1;
        data.rsvps.push(rsvp);
        await write(data);
        return { updated: false, rsvp };
      });
    },
    async list() {
      return lock(async () => {
        const data = await read();
        return data.rsvps
          .slice()
          .sort((a, b) => a.familyName.localeCompare(b.familyName, "en", { sensitivity: "base" }) || a.id - b.id);
      });
    },
    async remove(id) {
      return lock(async () => {
        const data = await read();
        data.rsvps = data.rsvps.filter((row) => row.id !== id);
        await write(data);
      });
    },
    async close() {},
  };
}

function createStoreFromEnv() {
  const url = process.env.DATABASE_URL;
  if (url && String(url).trim()) return createPgStore(String(url).trim());
  const file = process.env.RSVP_FILE || path.join(process.cwd(), "data", "rsvps.json");
  return createFileStore(file);
}

module.exports = {
  createPgStore,
  createFileStore,
  createStoreFromEnv,
};

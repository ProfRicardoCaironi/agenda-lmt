import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { aparelhos, salas } from "../src/dados/mockData.js";

const databasePath = process.env.DATABASE_PATH || "./data/sesi.db";
fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
const database = new Database(databasePath);

database.pragma("foreign_keys = ON");
database.pragma("journal_mode = WAL");
database.pragma("busy_timeout = 5000");

database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rf TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    role TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    is_dev INTEGER NOT NULL DEFAULT 0,
    requested_admin_role TEXT,
    email_verified INTEGER NOT NULL DEFAULT 1,
    password_updated_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    kind TEXT NOT NULL,
    block TEXT NOT NULL DEFAULT 'A' CHECK (block IN ('A', 'B', 'C', 'D'))
  );

  CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    type TEXT NOT NULL,
    brand TEXT NOT NULL,
    total INTEGER NOT NULL CHECK (total >= 0),
    available INTEGER NOT NULL CHECK (available >= 0 AND available <= total),
    tone TEXT NOT NULL DEFAULT 'blue',
    icon TEXT NOT NULL DEFAULT '▣',
    location TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    device_id INTEGER NOT NULL REFERENCES devices(id),
    responsible TEXT NOT NULL,
    qty INTEGER NOT NULL CHECK (qty > 0),
    room_id TEXT NOT NULL REFERENCES rooms(id),
    department TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    return_time TEXT NOT NULL,
    due_at TEXT,
    status TEXT NOT NULL CHECK (status IN ('Pendente', 'Em uso', 'Devolvido', 'Recusado')),
    returned_at TEXT,
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER REFERENCES users(id),
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS loan_reminder_emails (
    loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    reminder_type TEXT NOT NULL CHECK (reminder_type IN ('due-soon', 'overdue')),
    sent_at TEXT NOT NULL,
    PRIMARY KEY (loan_id, reminder_type)
  );

  CREATE INDEX IF NOT EXISTS loans_owner_status ON loans(owner_id, status);
  CREATE INDEX IF NOT EXISTS loans_device_status ON loans(device_id, status);
  CREATE INDEX IF NOT EXISTS activity_log_created ON activity_log(created_at);
`);

const userColumns = database.prepare("PRAGMA table_info(users)").all();
const hasRfColumn = userColumns.some((column) => column.name === "rf");
const hasLegacyRmColumn = userColumns.some((column) => column.name === "rm");
if (!hasRfColumn && hasLegacyRmColumn) {
  database.exec("ALTER TABLE users RENAME COLUMN rm TO rf");
}

const loanColumns = database.prepare("PRAGMA table_info(loans)").all();
if (!loanColumns.some((column) => column.name === "due_at")) {
  database.exec("ALTER TABLE loans ADD COLUMN due_at TEXT");
}

const roomColumns = database.prepare("PRAGMA table_info(rooms)").all();
if (!roomColumns.some((column) => column.name === "block")) {
  database.exec("ALTER TABLE rooms ADD COLUMN block TEXT NOT NULL DEFAULT 'A'");
}
const roomSchema = database.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'rooms'").get()?.sql || "";
if (roomSchema.includes("'A', 'B'") && !roomSchema.includes("'C'")) {
  database.pragma("foreign_keys = OFF");
  try {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE rooms_replacement (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          kind TEXT NOT NULL,
          block TEXT NOT NULL DEFAULT 'A' CHECK (block IN ('A', 'B', 'C', 'D'))
        );
        INSERT INTO rooms_replacement (id, name, kind, block)
          SELECT id, name, kind, block FROM rooms;
        DROP TABLE rooms;
        ALTER TABLE rooms_replacement RENAME TO rooms;
      `);
    })();
  } finally {
    database.pragma("foreign_keys = ON");
  }
}

if (!userColumns.some((column) => column.name === "is_dev")) {
  database.exec("ALTER TABLE users ADD COLUMN is_dev INTEGER NOT NULL DEFAULT 0");
}
if (!userColumns.some((column) => column.name === "requested_admin_role")) {
  database.exec("ALTER TABLE users ADD COLUMN requested_admin_role TEXT");
}
if (!userColumns.some((column) => column.name === "avatar")) {
  database.exec("ALTER TABLE users ADD COLUMN avatar TEXT");
}
if (!userColumns.some((column) => column.name === "email_verified")) {
  database.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1");
}
database.prepare("UPDATE users SET email_verified = 1 WHERE email_verified <> 1").run();
database.exec("DROP TABLE IF EXISTS email_verifications");
if (!userColumns.some((column) => column.name === "password_updated_at")) {
  database.exec("ALTER TABLE users ADD COLUMN password_updated_at TEXT");
}
const currentUserColumns = database.prepare("PRAGMA table_info(users)").all();
if (
  currentUserColumns.some((column) => column.name === "rf") &&
  currentUserColumns.some((column) => column.name === "rm")
) {
  const conflictingIdentifiers = database.prepare(`
    SELECT COUNT(*) AS count FROM users
    WHERE rf IS NOT NULL AND rf <> '' AND rf <> rm
  `).get().count;
  if (conflictingIdentifiers > 0) {
    throw new Error("Cannot migrate users: some records have conflicting RF and legacy RM values.");
  }

  database.pragma("foreign_keys = OFF");
  try {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE users_rf_migration (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          rf TEXT NOT NULL UNIQUE COLLATE NOCASE,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          role TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 1,
          is_dev INTEGER NOT NULL DEFAULT 0,
          requested_admin_role TEXT,
          email_verified INTEGER NOT NULL DEFAULT 1,
          password_updated_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_rf_migration (
          id, rf, name, email, role, password_hash, active, is_dev,
          requested_admin_role, email_verified, password_updated_at, created_at
        )
        SELECT
          id, COALESCE(NULLIF(rf, ''), rm), name, email, role, password_hash,
          active, is_dev, requested_admin_role, email_verified, password_updated_at, created_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_rf_migration RENAME TO users;
      `);
    })();
  } finally {
    database.pragma("foreign_keys = ON");
  }
  if (database.pragma("foreign_key_check").length > 0) {
    throw new Error("User identifier migration left invalid database references.");
  }
}
database.prepare(`
  DELETE FROM sessions
  WHERE user_id IN (SELECT id FROM users WHERE password_updated_at IS NULL)
`).run();

const previousRoomNames = new Map([
  ["lab-01", "Lab. 01"],
  ["lab-02", "Lab. 02"],
  ["lab-03", "Lab. 03"],
  ["lab-04", "Lab. 04"],
  ["sala-08", "Sala 08"],
  ["sala-12", "Sala 12"],
  ["biblioteca", "Biblioteca"],
  ["auditorio", "Auditório"],
]);
const oldSeedRoomNames = new Map(salas.map((room, index) => {
  const oldBlock = index < 12 ? "A" : "B";
  const oldNumber = (index % 12) + 1;
  return [room.id, `Sala ${String(oldNumber).padStart(2, "0")} - Bloco ${oldBlock}`];
}));
const previousLayoutRoomNames = new Map(salas.map((room, index) => {
  const oldBlockName = index < 3 ? "Kids A" : index < 6 ? "Kids B" : index < 8 ? "C" : "D";
  const oldNumber = index < 3 ? index + 1 : index < 6 ? index - 2 : index < 8 ? index - 5 : index - 7;
  return [room.id, `Sala ${String(oldNumber).padStart(2, "0")} - Bloco ${oldBlockName}`];
}));
const updateLegacyRoom = database.prepare(`
  UPDATE rooms SET name = ?, kind = ?, block = ?
  WHERE id = ? AND name = ?
`);
const insertRoom = database.prepare(
  "INSERT OR IGNORE INTO rooms (id, name, kind, block) VALUES (?, ?, ?, ?)",
);
const seedRooms = database.transaction(() => {
  for (const room of salas) {
    const current = database.prepare("SELECT name FROM rooms WHERE id = ?").get(room.id);
    if (current && (
      current.name === oldSeedRoomNames.get(room.id) ||
      current.name === previousLayoutRoomNames.get(room.id) ||
      current.name === previousRoomNames.get(room.id)
    )) {
      database.prepare("UPDATE rooms SET name = ? WHERE id = ?").run(`__migrating_${room.id}`, room.id);
    }
  }
  for (const room of salas) {
    const previousName = previousRoomNames.get(room.id);
    if (previousName) {
      updateLegacyRoom.run(room.name, room.kind, room.block, room.id, previousName);
    }
    const current = database.prepare("SELECT name FROM rooms WHERE id = ?").get(room.id);
    if (current?.name === `__migrating_${room.id}`) {
      database.prepare("UPDATE rooms SET name = ?, kind = ?, block = ? WHERE id = ?")
        .run(room.name, room.kind, room.block, room.id);
    } else if (current) {
      database.prepare("UPDATE rooms SET block = ? WHERE id = ?").run(room.block, room.id);
    }
    insertRoom.run(room.id, room.name, room.kind, room.block);
  }
  for (const id of ["sala-b-09", "sala-b-10", "sala-b-11", "sala-b-12", "sala-a-09", "sala-a-10"]) {
    const current = database.prepare("SELECT name FROM rooms WHERE id = ?").get(id);
    if (!current) continue;
    const hasLoans = database.prepare("SELECT EXISTS(SELECT 1 FROM loans WHERE room_id = ?) AS value").get(id).value;
    if (hasLoans) throw new Error(`Cannot remove excess room ${id}: it has loan history.`);
    database.prepare("DELETE FROM rooms WHERE id = ?").run(id);
  }
});
seedRooms();
database.prepare("UPDATE rooms SET kind = 'Sala de aula' WHERE kind <> 'Sala de aula'").run();

const insertDevice = database.prepare(`
  INSERT OR IGNORE INTO devices
    (name, type, brand, total, available, tone, icon, location)
  VALUES
    (@name, @type, @brand, @total, @available, @tone, @icon, @location)
`);
const migrateLegacyDevices = database.transaction(() => {
  const migrationName = "cleanup-example-devices-v1";
  if (database.prepare("SELECT 1 FROM app_migrations WHERE name = ?").get(migrationName)) return;

  const findDevice = database.prepare("SELECT id FROM devices WHERE name = ?");
  const renameLegacyDevice = database.prepare(
    "UPDATE devices SET name = ?, brand = ? WHERE name = ? AND brand = ?",
  );
  for (const [oldName, newName] of [["Lenovo - A", "Dell - A"], ["Lenovo - B", "Dell - B"]]) {
    if (findDevice.get(oldName) && !findDevice.get(newName)) {
      renameLegacyDevice.run(newName, "Dell", oldName, "Lenovo");
    }
  }

  const removeUnusedExampleDevice = database.prepare(`
    DELETE FROM devices
    WHERE id = ? AND NOT EXISTS (
      SELECT 1 FROM loans WHERE loans.device_id = devices.id
    )
  `);
  for (const name of [
    "Dell Latitude 5420",
    "Lenovo ThinkPad E14",
    "Motorola Moto G84",
    "Samsung Book 2",
    "Samsung Galaxy A54",
    "Samsung Galaxy S23 FE",
  ]) {
    const device = findDevice.get(name);
    if (device) removeUnusedExampleDevice.run(device.id);
  }

  database.prepare("INSERT INTO app_migrations (name, applied_at) VALUES (?, ?)")
    .run(migrationName, new Date().toISOString());
});
migrateLegacyDevices();

const retiredDeviceNames = [
  "Dell Latitude 5420",
  "Lenovo ThinkPad E14",
  "Samsung Galaxy A54",
];
const removeRetiredDevices = database.transaction(() => {
  const migrationName = "remove-retired-device-records-v1";
  if (database.prepare("SELECT 1 FROM app_migrations WHERE name = ?").get(migrationName)) return;

  const placeholders = retiredDeviceNames.map(() => "?").join(", ");
  const devices = database.prepare(
    `SELECT id FROM devices WHERE name IN (${placeholders})`,
  ).all(...retiredDeviceNames);
  const deleteLoans = database.prepare("DELETE FROM loans WHERE device_id = ?");
  const deleteDevice = database.prepare("DELETE FROM devices WHERE id = ?");
  for (const { id } of devices) {
    deleteLoans.run(id);
    deleteDevice.run(id);
  }

  database.prepare("INSERT INTO app_migrations (name, applied_at) VALUES (?, ?)")
    .run(migrationName, new Date().toISOString());
});
removeRetiredDevices();

for (const device of aparelhos) insertDevice.run(device);
const migrateSeededDeviceLocations = database.transaction(() => {
  const migrationName = "sync-seeded-device-locations-v1";
  if (database.prepare("SELECT 1 FROM app_migrations WHERE name = ?").get(migrationName)) return;

  const updateLocation = database.prepare("UPDATE devices SET location = ? WHERE name = ?");
  for (const device of aparelhos) {
    updateLocation.run(device.location, device.name);
  }
  database.prepare("INSERT INTO app_migrations (name, applied_at) VALUES (?, ?)")
    .run(migrationName, new Date().toISOString());
});
migrateSeededDeviceLocations();
database.prepare(`
  UPDATE devices
  SET location = CASE
    WHEN lower(location) LIKE '%lmt%' THEN 'LMT'
    WHEN lower(location) LIKE '%maker%' THEN 'Maker'
    ELSE location
  END
  WHERE location NOT IN ('LMT', 'Maker')
`).run();
const unclassifiedDevices = database.prepare(
  "SELECT COUNT(*) AS count FROM devices WHERE location NOT IN ('LMT', 'Maker')",
).get().count;
if (unclassifiedDevices > 0) {
  console.warn(
    `${unclassifiedDevices} device(s) still have an unrecognized acervo location. Update them to LMT or Maker in Administration.`,
  );
}

const adminRoles = new Set([
  "Diretoria",
  "Secretaria",
  "Orientador de Educação Digital",
]);
const emailPattern = /^[^\s@]+@senaisp\.edu\.br$/i;
const rfPattern = /^\d{7}$/;
function configuredIdentifier(primaryName, legacyName) {
  const primaryValue = process.env[primaryName]?.trim();
  const legacyValue = process.env[legacyName]?.trim();
  if (primaryValue && legacyValue && primaryValue !== legacyValue) {
    throw new Error(`${primaryName} and legacy ${legacyName} must contain the same value when both are configured.`);
  }
  return primaryValue || legacyValue || "";
}

const developerRf = configuredIdentifier("DEV_ADMIN_RF", "DEV_ADMIN_RM");
const developerAccessEnabled =
  process.env.NODE_ENV !== "production" && /^\d{4}$/.test(developerRf);

function isValidPassword(password) {
  return typeof password === "string" &&
    password.length >= 12 &&
    Buffer.byteLength(password, "utf8") <= 72;
}
const publicRoles = new Set([
  "Professor(a)",
  "Estagiário(a)",
  "Técnico(a) de laboratório",
  "Outro",
]);

database.prepare(`
  UPDATE users
  SET role = 'Orientador de Educação Digital'
  WHERE role IN ('Orientador de Estudos Digitais', 'Orientador de Educação Digital')
`).run();

if (developerRf) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Developer admin access must not be configured in production.");
  }
  if (!/^\d{4}$/.test(developerRf)) {
    throw new Error("DEV_ADMIN_RF must contain exactly 4 digits.");
  }

  const name = `Desenvolvedor ${developerRf}`;
  const email = `dev-${developerRf}@senaisp.edu.br`;
  const existingDeveloper = database.prepare(
    "SELECT id, is_dev FROM users WHERE rf = ? COLLATE NOCASE",
  ).get(developerRf);
  if (existingDeveloper && !existingDeveloper.is_dev) {
    throw new Error("DEV_ADMIN_RF is already assigned to a non-developer account.");
  }

  const passwordHash = bcrypt.hashSync(randomBytes(32).toString("hex"), 12);
  if (existingDeveloper) {
    database.prepare(`
      UPDATE users SET name = ?, email = ?, role = 'Diretoria',
        password_hash = ?, active = 1, password_updated_at = ?
      WHERE id = ? AND is_dev = 1
    `).run(name, email, passwordHash, new Date().toISOString(), existingDeveloper.id);
  } else {
    database.prepare(`
      INSERT INTO users (rf, name, email, role, password_hash, is_dev, password_updated_at)
      VALUES (?, ?, ?, 'Diretoria', ?, 1, ?)
    `).run(developerRf, name, email, passwordHash, new Date().toISOString());
  }
}

const activeAdministratorCount = database.prepare(`
  SELECT COUNT(*) AS count
  FROM users
  WHERE is_dev = 0 AND active = 1 AND role IN (?, ?, ?)
`).get(...adminRoles).count;

if (activeAdministratorCount === 0) {
  const configuredBootstrapRf = configuredIdentifier("BOOTSTRAP_ADMIN_RF", "BOOTSTRAP_ADMIN_RM");
  const {
    BOOTSTRAP_ADMIN_NAME,
    BOOTSTRAP_ADMIN_EMAIL,
    BOOTSTRAP_ADMIN_PASSWORD,
    BOOTSTRAP_ADMIN_ROLE,
  } = process.env;
  const bootstrapValues = [
    configuredBootstrapRf,
    BOOTSTRAP_ADMIN_NAME,
    BOOTSTRAP_ADMIN_EMAIL,
    BOOTSTRAP_ADMIN_PASSWORD,
  ];
  const hasBootstrapConfiguration = bootstrapValues.every((value) => value?.trim());
  const isProduction = process.env.NODE_ENV === "production";

  if (!hasBootstrapConfiguration) {
    const message = "No active administrator exists. Set BOOTSTRAP_ADMIN_RF, BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD.";
    if (isProduction) throw new Error(message);
    console.warn(message);
  } else {
    const rf = configuredBootstrapRf.trim();
    const name = BOOTSTRAP_ADMIN_NAME.trim();
    const email = BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase();
    const role = BOOTSTRAP_ADMIN_ROLE?.trim() || "Diretoria";

    if (!rfPattern.test(rf)) {
      throw new Error("BOOTSTRAP_ADMIN_RF must contain exactly 7 digits.");
    }
    if (!name || name.length > 120) {
      throw new Error("BOOTSTRAP_ADMIN_NAME must contain between 1 and 120 characters.");
    }
    if (email.length > 254 || !emailPattern.test(email)) {
      throw new Error("BOOTSTRAP_ADMIN_EMAIL must use the @senaisp.edu.br domain and be at most 254 characters.");
    }
    if (!isValidPassword(BOOTSTRAP_ADMIN_PASSWORD)) {
      throw new Error("BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 characters and no more than 72 UTF-8 bytes.");
    }
    if (!adminRoles.has(role)) {
      throw new Error("BOOTSTRAP_ADMIN_ROLE must be Diretoria, Secretaria or Orientador de Educação Digital.");
    }

    const existingAccount = database.prepare(`
      SELECT 1 FROM users WHERE rf = ? COLLATE NOCASE OR email = ? COLLATE NOCASE
    `).get(rf, email);
    if (existingAccount) {
      throw new Error("The bootstrap administrator's RF or email is already assigned to another account.");
    }

    const passwordHash = bcrypt.hashSync(BOOTSTRAP_ADMIN_PASSWORD, 12);
    database.prepare(`
      INSERT INTO users (rf, name, email, role, password_hash, password_updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(rf, name, email, role, passwordHash, new Date().toISOString());
    console.info(`Initial ${role} account created from environment configuration.`);
  }
}

export {
  adminRoles,
  database,
  databasePath,
  developerAccessEnabled,
  emailPattern,
  publicRoles,
  rfPattern,
};

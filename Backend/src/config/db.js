const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
const mysql = require("mysql2/promise");

const dbConfig = {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
};

const parseJsonObject = (value) => {
  if (value && typeof value === "object") return value;
  if (typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const backfillCalendarEventCodes = async (forceUpdate = false) => {
  const [owners] = await pool.query(
    `SELECT DISTINCT u.user_id, u.username, u.name, s.shop_prefix, s.code_separator, s.codes
     FROM calendar_events e
     JOIN users u ON BINARY u.user_id = BINARY e.user_id
     LEFT JOIN code_settings s ON BINARY s.user_id = BINARY u.user_id AND s.scope = 'admin'`
  );

  for (const owner of owners) {
    const [events] = await pool.query(
      "SELECT id, event_code FROM calendar_events WHERE user_id = ? ORDER BY id ASC",
      [owner.user_id]
    );
    const storedCodes = parseJsonObject(owner.codes);
    const calendarCode = storedCodes.calendar || {};
    const loginPrefix = String(owner.username || owner.name || "LL")
      .replace(/[^A-Z0-9]/gi, "")
      .slice(0, 2)
      .toUpperCase() || "LL";
    const shopPrefix = String(owner.shop_prefix || loginPrefix)
      .replace(/[^A-Z0-9]/gi, "")
      .slice(0, 10)
      .toUpperCase() || "LL";
    const typePrefix = String(calendarCode.prefix || "CAL")
      .replace(/[^A-Z0-9]/gi, "")
      .slice(0, 12)
      .toUpperCase() || "CAL";
    const digits = Math.min(8, Math.max(1, Number(calendarCode.digits) || 3));
    const separator = ["-", "_", "/"].includes(owner.code_separator) ? owner.code_separator : "-";

    for (const event of events) {
      const currentSuffix = String(event.event_code || "").match(/(\d+)$/);
      if (event.event_code && !forceUpdate && Number(currentSuffix?.[1]) === Number(event.id)) continue;
      const eventCode = [shopPrefix, typePrefix, String(event.id).padStart(digits, "0")].join(separator);
      await pool.query(
        "UPDATE calendar_events SET event_code = ? WHERE id = ? AND user_id = ?",
        [eventCode, event.id, owner.user_id]
      );
    }
  }

  const [unownedEvents] = await pool.query(
    "SELECT id, event_code FROM calendar_events WHERE user_id IS NULL"
  );
  for (const event of unownedEvents) {
    const currentSuffix = String(event.event_code || "").match(/(\d+)$/);
    if (event.event_code && !forceUpdate && Number(currentSuffix?.[1]) === Number(event.id)) continue;
    const eventCode = `LL-CAL-${String(event.id).padStart(3, "0")}`;
    await pool.query("UPDATE calendar_events SET event_code = ? WHERE id = ?", [eventCode, event.id]);
  }
};

const createDatabaseIfMissing = async () => {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_USER || !DB_NAME) {
    throw new Error("MySQL env variables are not configured.");
  }

  if (process.env.DB_CREATE_IF_MISSING !== "true") {
    return;
  }

  const baseConnection = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true,
  });

  try {
    await baseConnection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  } finally {
    await baseConnection.end();
  }
};

const pool = mysql.createPool(dbConfig);

const ensureColumn = async (tableName, columnName, columnDefinition) => {
  const [result] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = ?
       AND column_name = ?`,
    [tableName, columnName]
  );

  if (result[0].columnCount > 0) {
    return;
  }

  await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`);
};

const migrateCalendarEventIds = async () => {
  const [idColumns] = await pool.query(
    `SELECT data_type, extra FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'calendar_events' AND column_name = 'id'`
  );
  if (!idColumns.length) throw new Error("Calendar events table is missing its id column.");

  const idColumn = idColumns[0];
  const numericTypes = ["tinyint", "smallint", "mediumint", "int", "integer", "bigint"];
  if (numericTypes.includes(String(idColumn.data_type).toLowerCase())) {
    if (!String(idColumn.extra || "").toLowerCase().includes("auto_increment")) {
      const [primaryIndexes] = await pool.query("SHOW INDEX FROM calendar_events WHERE Key_name = 'PRIMARY'");
      const primaryAction = primaryIndexes.length ? "" : ", ADD PRIMARY KEY (id)";
      const idType = String(idColumn.data_type).toUpperCase() === "INTEGER"
        ? "INT"
        : String(idColumn.data_type).toUpperCase();
      await pool.query(
        `ALTER TABLE calendar_events MODIFY COLUMN id ${idType} NOT NULL AUTO_INCREMENT${primaryAction}`
      );
      return true;
    }
    return false;
  }

  const [migrationColumns] = await pool.query(
    `SELECT COUNT(*) AS columnCount FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'calendar_events' AND column_name = 'id_numeric_migration'`
  );
  if (Number(migrationColumns[0].columnCount) === 0) {
    await pool.query(
      "ALTER TABLE calendar_events ADD COLUMN id_numeric_migration INT NOT NULL AUTO_INCREMENT UNIQUE"
    );
  }

  const [relatedEventColumns] = await pool.query(
    `SELECT COUNT(*) AS columnCount FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'calendar_reminders' AND column_name = 'related_event'`
  );
  if (Number(relatedEventColumns[0].columnCount) > 0) {
    await pool.query(
      `UPDATE calendar_reminders AS reminder_row
       JOIN calendar_events AS calendar_event
        ON CAST(reminder_row.related_event AS BINARY) = CAST(calendar_event.id AS BINARY)
       SET reminder_row.related_event = CAST(calendar_event.id_numeric_migration AS CHAR)`
    );
  }

  const [primaryIndexes] = await pool.query("SHOW INDEX FROM calendar_events WHERE Key_name = 'PRIMARY'");
  const alterActions = [];
  if (primaryIndexes.length) alterActions.push("DROP PRIMARY KEY");
  alterActions.push(
    "CHANGE COLUMN id legacy_event_id VARCHAR(64) NULL",
    "CHANGE COLUMN id_numeric_migration id INT NOT NULL AUTO_INCREMENT",
    "ADD PRIMARY KEY (id)"
  );
  await pool.query(`ALTER TABLE calendar_events ${alterActions.join(", ")}`);
  return true;
};

const migrateAppLockUserIds = async () => {
  const tableDefinitions = [
    { name: "app_lock_settings", primaryColumns: ["user_id"], indexes: ["idx_app_lock_enabled"] },
    { name: "app_lock_challenges", primaryColumns: ["user_id", "purpose"], indexes: [] },
    { name: "app_lock_sessions", primaryColumns: ["token_hash"], indexes: ["idx_app_lock_session_owner"] },
  ];

  for (const definition of tableDefinitions) {
    const [columns] = await pool.query(
      `SELECT data_type FROM information_schema.columns
       WHERE table_schema = DATABASE() AND table_name = ? AND column_name = 'user_id'`,
      [definition.name]
    );
    if (!columns.length) continue;

    if (String(columns[0].data_type).toLowerCase() === "varchar") {
      await pool.query(
        `UPDATE \`${definition.name}\` lock_row
         JOIN users u ON u.id = CAST(lock_row.user_id AS UNSIGNED)
         SET lock_row.user_id = u.user_id
         WHERE lock_row.user_id REGEXP '^[0-9]+$'`
      );
      const [unmappedNumericRows] = await pool.query(
        `SELECT COUNT(*) AS unmappedCount FROM \`${definition.name}\`
         WHERE user_id REGEXP '^[0-9]+$'`
      );
      if (Number(unmappedNumericRows[0]?.unmappedCount) > 0) {
        if (definition.name === "app_lock_settings") {
          throw new Error("Cannot migrate App Lock settings: a numeric user ID has no matching users row.");
        }
        await pool.query(
          `DELETE FROM \`${definition.name}\` WHERE user_id REGEXP '^[0-9]+$'`
        );
      }
      continue;
    }

    const migrationColumn = "app_lock_user_id_migration";
    await ensureColumn(definition.name, migrationColumn, "VARCHAR(50) NULL");
    await pool.query(
      `UPDATE \`${definition.name}\` lock_row
       JOIN users u ON u.id = lock_row.user_id
       SET lock_row.\`${migrationColumn}\` = u.user_id
       WHERE lock_row.\`${migrationColumn}\` IS NULL`
    );

    const [unmappedRows] = await pool.query(
      `SELECT COUNT(*) AS unmappedCount FROM \`${definition.name}\`
       WHERE \`${migrationColumn}\` IS NULL OR \`${migrationColumn}\` = ''`
    );
    if (Number(unmappedRows[0]?.unmappedCount) > 0) {
      if (definition.name === "app_lock_settings") {
        throw new Error("Cannot migrate App Lock settings: a settings row has no matching users.user_id.");
      }
      await pool.query(
        `DELETE FROM \`${definition.name}\`
         WHERE \`${migrationColumn}\` IS NULL OR \`${migrationColumn}\` = ''`
      );
    }

    const [indexes] = await pool.query(`SHOW INDEX FROM \`${definition.name}\``);
    const userIdIndexes = [...new Set(indexes
      .filter((index) => index.Column_name === "user_id" && index.Key_name !== "PRIMARY")
      .map((index) => index.Key_name))];
    for (const indexName of userIdIndexes) {
      await pool.query(`ALTER TABLE \`${definition.name}\` DROP INDEX \`${indexName}\``);
    }

    const primaryUsesOldUserId = indexes.some(
      (index) => index.Key_name === "PRIMARY" && index.Column_name === "user_id"
    );
    if (primaryUsesOldUserId) {
      await pool.query(`ALTER TABLE \`${definition.name}\` DROP PRIMARY KEY`);
    }
    await pool.query(
      `ALTER TABLE \`${definition.name}\`
       DROP COLUMN user_id,
       CHANGE COLUMN \`${migrationColumn}\` user_id VARCHAR(50) NOT NULL`
    );

    if (definition.primaryColumns.includes("user_id")) {
      await pool.query(
        `ALTER TABLE \`${definition.name}\` ADD PRIMARY KEY (${definition.primaryColumns.join(", ")})`
      );
    }
    if (definition.name === "app_lock_settings") {
      await pool.query("ALTER TABLE app_lock_settings ADD KEY idx_app_lock_enabled (user_id, enabled)");
    }
    if (definition.name === "app_lock_sessions") {
      await pool.query("ALTER TABLE app_lock_sessions ADD KEY idx_app_lock_session_owner (user_id, expires_at)");
    }
  }
};

const initializeDatabase = async () => {
  await createDatabaseIfMissing();

  const schemaStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) UNIQUE,
      username VARCHAR(100) UNIQUE,
      name VARCHAR(100),
      email VARCHAR(255) UNIQUE,
      phone VARCHAR(50),
      role VARCHAR(50) DEFAULT 'Customer',
      status VARCHAR(20) DEFAULT 'Active',
      password VARCHAR(255),
      street_address TEXT,
      city VARCHAR(100),
      district VARCHAR(100),
      state VARCHAR(100),
      country VARCHAR(100) DEFAULT 'India',
      zip_code VARCHAR(50),
      monthly_budget DECIMAL(12,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS app_lock_settings (
      user_id VARCHAR(50) PRIMARY KEY,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      method VARCHAR(20) NOT NULL DEFAULT 'pin',
      credential_hash VARCHAR(255) NULL,
      lock_on_hidden TINYINT(1) NOT NULL DEFAULT 1,
      idle_timeout_minutes SMALLINT NOT NULL DEFAULT 5,
      biometric_enabled TINYINT(1) NOT NULL DEFAULT 0,
      webauthn_credential_id VARCHAR(512) NULL,
      webauthn_public_key TEXT NULL,
      webauthn_counter BIGINT UNSIGNED NOT NULL DEFAULT 0,
      webauthn_transports JSON NULL,
      failed_attempts INT NOT NULL DEFAULT 0,
      locked_until DATETIME NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_app_lock_enabled (user_id, enabled)
    )`,
    `CREATE TABLE IF NOT EXISTS app_lock_challenges (
      user_id VARCHAR(50) NOT NULL,
      purpose VARCHAR(20) NOT NULL,
      challenge VARCHAR(255) NOT NULL,
      expires_at DATETIME NOT NULL,
      PRIMARY KEY (user_id, purpose)
    )`,
    `CREATE TABLE IF NOT EXISTS app_lock_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      KEY idx_app_lock_session_owner (user_id, expires_at)
    )`,
    `CREATE TABLE IF NOT EXISTS code_settings (
      user_id VARCHAR(50) NOT NULL,
      scope VARCHAR(20) NOT NULL DEFAULT 'admin',
      shop_prefix VARCHAR(10) NOT NULL,
      code_separator VARCHAR(3) NOT NULL DEFAULT '-',
      codes JSON NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, scope),
      CONSTRAINT fk_code_settings_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50),
      catId VARCHAR(50),
      name VARCHAR(120),
      description TEXT,
      status VARCHAR(20) DEFAULT 'Active',
      catType VARCHAR(50) DEFAULT 'Expensive',
      subcategory JSON,
      images JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS income (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NULL,
      title VARCHAR(255) NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      remaining_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      monthly_budget DECIMAL(12,2) NOT NULL DEFAULT 0,
      category VARCHAR(100) NOT NULL,
      income_date DATE NOT NULL,
      payment_method VARCHAR(100),
      notes TEXT,
      recurring ENUM('Yes', 'No') NOT NULL DEFAULT 'No',
      attachment TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS transfers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NULL,
      title VARCHAR(255) NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      remaining_amount DECIMAL(12,2) DEFAULT NULL,
      source_income_id INT NULL,
      parent_transfer_id INT NULL,
      category VARCHAR(100) NOT NULL,
      transfer_from VARCHAR(100) NOT NULL,
      transfer_to VARCHAR(100) NOT NULL,
      transfer_date DATE NOT NULL,
      payment_method VARCHAR(100),
      notes TEXT,
      receipt VARCHAR(500) NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_allocations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      transfer_id INT NOT NULL,
      previous_amount DECIMAL(12,2) NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      remaining_amount DECIMAL(12,2) NOT NULL,
      purpose VARCHAR(120) NOT NULL,
      reason TEXT NULL,
      transfer_date DATE NOT NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_transfer_allocation_owner (transfer_id, user_id, transfer_date)
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_adjustments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      transfer_id INT NOT NULL,
      income_id INT NOT NULL,
      previous_amount DECIMAL(12,2) NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      total_amount DECIMAL(12,2) NOT NULL,
      purpose VARCHAR(120) NOT NULL,
      reason TEXT NULL,
      transfer_date DATE NOT NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_transfer_adjustment_owner (transfer_id, income_id, user_id, transfer_date)
    )`,
    `CREATE TABLE IF NOT EXISTS transfer_returns (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      transfer_id INT NOT NULL,
      income_id INT NOT NULL,
      amount DECIMAL(12,2) NOT NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_transfer_return_owner (transfer_id, income_id, user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS expenses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NULL,
      title VARCHAR(255) NOT NULL,
      expense_amount DECIMAL(12,2) NOT NULL,
      transfer_amount DECIMAL(12,2) DEFAULT NULL,
      transfer_id INT NULL,
      remaining_amount DECIMAL(12,2) DEFAULT NULL,
      category VARCHAR(100) NOT NULL,
      payment_method VARCHAR(100) DEFAULT 'Cash',
      expense_date DATE NOT NULL,
      expense_time TIME NULL,
      notes TEXT,
      location VARCHAR(255) NULL,
      recurring ENUM('Yes', 'No') NOT NULL DEFAULT 'No',
      attachment TEXT,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS memories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      category_id INT NULL,
      category_name VARCHAR(120) NULL,
      category_color VARCHAR(30) DEFAULT '#8B5CF6',
      memory_date DATE NOT NULL,
      location VARCHAR(255) NULL,
      mood VARCHAR(80) DEFAULT 'Happy',
      tags JSON NULL,
      status ENUM('published', 'draft') DEFAULT 'published',
      is_favorite BOOLEAN DEFAULT FALSE,
      media_url VARCHAR(500) NULL,
      media_gallery JSON NULL,
      media_type VARCHAR(50) DEFAULT 'image',
      voice_note TEXT NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_memory_user_date (user_id, memory_date),
      KEY idx_memory_category (category_id),
      CONSTRAINT fk_memory_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      CONSTRAINT fk_memory_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )`,
    `CREATE TABLE IF NOT EXISTS calendar_events (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      event_code VARCHAR(64) NULL,
      user_id VARCHAR(50) NULL,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      start_date DATE NOT NULL,
      start_time TIME NULL,
      end_date DATE NULL,
      end_time TIME NULL,
      all_day BOOLEAN DEFAULT FALSE,
      location VARCHAR(255) NULL,
      description TEXT NULL,
      priority VARCHAR(20) DEFAULT 'Medium',
      color VARCHAR(30) DEFAULT '#7C3AED',
      reminder VARCHAR(80) DEFAULT '15 minutes before',
      repeat_option VARCHAR(20) DEFAULT 'None',
      attachment VARCHAR(500) NULL,
      status VARCHAR(30) DEFAULT 'Upcoming',
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_calendar_event_user (user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS calendar_reminders (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(50) NULL,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      reminder_date DATE NOT NULL,
      reminder_time TIME NULL,
      priority VARCHAR(20) DEFAULT 'Medium',
      notes TEXT NULL,
      related_event VARCHAR(64) NULL,
      notification_enabled BOOLEAN DEFAULT TRUE,
      repeat_option VARCHAR(20) DEFAULT 'None',
      status VARCHAR(30) DEFAULT 'Pending',
      completed_at TIMESTAMP NULL,
      snoozed_at TIMESTAMP NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_calendar_reminder_user_date (user_id, reminder_date)
    )`,

    `CREATE TABLE IF NOT EXISTS diary_entries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      content LONGTEXT NOT NULL,
      category_id INT NULL,
      category_name VARCHAR(120) NULL,
      mood VARCHAR(50) DEFAULT 'Normal',
      tags JSON NULL,
      location VARCHAR(255) NULL,
      entry_date DATE NOT NULL,
      entry_time TIME NULL,
      status ENUM('published', 'draft') DEFAULT 'published',
      is_favorite BOOLEAN DEFAULT FALSE,
      is_private BOOLEAN DEFAULT FALSE,
      is_locked BOOLEAN DEFAULT FALSE,
      image_path VARCHAR(500) NULL,
      video_path VARCHAR(500) NULL,
      audio_path VARCHAR(500) NULL,
      file_path VARCHAR(500) NULL,
      media_files JSON NULL,
      created_by VARCHAR(50) NULL,
      updated_by VARCHAR(50) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_diary_user_date (user_id, entry_date),
      KEY idx_diary_category (category_id),
      CONSTRAINT fk_diary_entry_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      CONSTRAINT fk_diary_entry_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    )`,
    `CREATE TABLE IF NOT EXISTS todo_tasks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      amount DECIMAL(12,2) NULL,
      status ENUM('Pending', 'In Progress', 'Completed') NOT NULL DEFAULT 'Pending',
      priority ENUM('High', 'Medium', 'Low') NOT NULL DEFAULT 'Medium',
      due_date DATE NULL,
      reminder_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_todo_user_status_due_date (user_id, status, due_date),
      CONSTRAINT fk_todo_task_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS media_files (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(50) NOT NULL,
      memory_id INT NULL,
      diary_id INT NULL,
      file_name VARCHAR(255) NOT NULL,
      stored_name VARCHAR(255) NOT NULL,
      original_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(500) NOT NULL,
      file_url VARCHAR(500) NOT NULL,
      file_type VARCHAR(50) NOT NULL,
      media_type VARCHAR(20) NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      file_size BIGINT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_media_user (user_id),
      KEY idx_media_memory (memory_id),
      KEY idx_media_diary (diary_id),
      KEY idx_media_type (file_type),
      CONSTRAINT fk_media_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
      CONSTRAINT fk_media_memory FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
      CONSTRAINT fk_media_diary FOREIGN KEY (diary_id) REFERENCES diary_entries(id) ON DELETE CASCADE
    )`
  ];

  for (const statement of schemaStatements) {
    await pool.query(statement);
  }

  const calendarIdsMigrated = await migrateCalendarEventIds();
  await migrateAppLockUserIds();

  try {
    const [categoryIndexes] = await pool.query(
      "SHOW INDEX FROM categories WHERE Column_name = 'catId' AND Non_unique = 0"
    );

    for (const index of categoryIndexes) {
      if (index.Key_name !== "PRIMARY") {
        await pool.query(`ALTER TABLE categories DROP INDEX \`${index.Key_name}\``);
      }
    }
  } catch (error) {
    console.error("Category ID index migration failed:", error.message);
  }

  try {
    const [memoryTable] = await pool.query("SHOW CREATE TABLE memories");
    const createSql = memoryTable[0]?.["Create Table"] || "";

    if (createSql && createSql.includes("REFERENCES `memory_categories`")) {
      await pool.query("SET FOREIGN_KEY_CHECKS = 0");
      try {
        await pool.query("ALTER TABLE memories DROP FOREIGN KEY fk_memory_category");
      } catch (error) {
        // Ignore missing foreign key during migration.
      }

      try {
        await pool.query("ALTER TABLE memories DROP INDEX idx_memory_category");
      } catch (error) {
        // Ignore missing index during migration.
      }

      await pool.query("ALTER TABLE memories MODIFY COLUMN category_id INT NULL");
      await pool.query("ALTER TABLE memories ADD CONSTRAINT fk_memory_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL");
      await pool.query("ALTER TABLE memories ADD INDEX idx_memory_category (category_id)");
      await pool.query("SET FOREIGN_KEY_CHECKS = 1");
    }
  } catch (error) {
    // Ignore if the table does not exist yet.
  }

  await ensureColumn("users", "monthly_budget", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await ensureColumn("todo_tasks", "amount", "DECIMAL(12,2) NULL");
  await ensureColumn("memories", "media_gallery", "JSON NULL");
  await ensureColumn("memories", "media_type", "VARCHAR(50) DEFAULT 'image'");
  await ensureColumn("memories", "voice_note", "TEXT NULL");
  await ensureColumn("memories", "category_name", "VARCHAR(120) NULL");
  await ensureColumn("memories", "category", "VARCHAR(100) NULL");
  await ensureColumn("memories", "category_color", "VARCHAR(30) DEFAULT '#8B5CF6'");
  await ensureColumn("media_files", "stored_name", "VARCHAR(255) NULL");
  await ensureColumn("media_files", "media_type", "VARCHAR(20) NULL");
  await pool.query(
    `UPDATE media_files
     SET stored_name = COALESCE(NULLIF(stored_name, ''), file_name),
         media_type = COALESCE(NULLIF(media_type, ''), file_type)
     WHERE stored_name IS NULL OR stored_name = '' OR media_type IS NULL OR media_type = ''`
  );
  await pool.query("ALTER TABLE media_files MODIFY COLUMN stored_name VARCHAR(255) NOT NULL");
  await pool.query("ALTER TABLE media_files MODIFY COLUMN media_type VARCHAR(20) NOT NULL");
  await pool.query(
    `UPDATE media_files
     SET file_url = CONCAT('/api/media/', id)
     WHERE file_path IS NOT NULL AND file_path <> ''
       AND file_url <> CONCAT('/api/media/', id)`
  );
  await ensureColumn("income", "user_id", "VARCHAR(50) NULL");
  await ensureColumn("income", "monthly_budget", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await ensureColumn("income", "created_by", "VARCHAR(50) NULL");
  await ensureColumn("income", "updated_by", "VARCHAR(50) NULL");
  await ensureColumn("expenses", "user_id", "VARCHAR(50) NULL");
  await ensureColumn("expenses", "transfer_id", "INT NULL");
  await ensureColumn("expenses", "expense_time", "TIME NULL");
  await ensureColumn("expenses", "from", "VARCHAR(255) NULL");
  await ensureColumn("expenses", "to", "VARCHAR(255) NULL");
  await ensureColumn("expenses", "location", "VARCHAR(255) NULL");
  await ensureColumn("expenses", "created_by", "VARCHAR(50) NULL");
  await ensureColumn("expenses", "updated_by", "VARCHAR(50) NULL");
  await ensureColumn("expenses", "updated_at", "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
  await ensureColumn("transfers", "user_id", "VARCHAR(50) NULL");
  await ensureColumn("transfers", "parent_transfer_id", "INT NULL");
  await ensureColumn("transfers", "created_by", "VARCHAR(50) NULL");
  await ensureColumn("transfers", "updated_by", "VARCHAR(50) NULL");
  await ensureColumn("transfers", "updated_at", "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
  await ensureColumn("transfers", "remaining_amount", "DECIMAL(12,2) DEFAULT NULL");
  await ensureColumn("transfers", "receipt", "VARCHAR(500) NULL");
  await ensureColumn("calendar_events", "user_id", "VARCHAR(50) NULL");
  await ensureColumn("calendar_events", "event_code", "VARCHAR(64) NULL");
  await ensureColumn("calendar_events", "created_by", "VARCHAR(50) NULL");
  await ensureColumn("calendar_events", "updated_by", "VARCHAR(50) NULL");
  await ensureColumn("calendar_events", "created_at", "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP");
  await ensureColumn("calendar_events", "updated_at", "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
  await backfillCalendarEventCodes(calendarIdsMigrated);


  await pool.query(
    "UPDATE income SET created_by = user_id WHERE created_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE income SET updated_by = user_id WHERE updated_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE expenses SET created_by = user_id WHERE created_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE expenses SET updated_by = user_id WHERE updated_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE expenses SET expense_time = TIME(created_at) WHERE expense_time IS NULL AND created_at IS NOT NULL"
  );
  await pool.query(
    "UPDATE transfers SET created_by = user_id WHERE created_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE transfers SET updated_by = user_id WHERE updated_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE calendar_events SET created_by = user_id WHERE created_by IS NULL AND user_id IS NOT NULL"
  );
  await pool.query(
    "UPDATE calendar_events SET updated_by = user_id WHERE updated_by IS NULL AND user_id IS NOT NULL"
  );


  const [incomeBalanceColumn] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'income'
       AND column_name = 'remaining_amount'`
  );

  if (incomeBalanceColumn[0].columnCount === 0) {
    await pool.query(
      "ALTER TABLE income ADD COLUMN remaining_amount DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER amount"
    );
  }

  await pool.query(
    "UPDATE income SET remaining_amount = amount WHERE remaining_amount IS NULL OR remaining_amount = 0"
  );

  const [transferSourceColumn] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'transfers'
       AND column_name = 'source_income_id'`
  );

  if (transferSourceColumn[0].columnCount === 0) {
    await pool.query(
      "ALTER TABLE transfers ADD COLUMN source_income_id INT NULL AFTER amount"
    );
  }

  const [categoryStatusColumn] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'categories'
       AND column_name = 'status'`
  );

  if (categoryStatusColumn[0].columnCount === 0) {
    await pool.query(
      "ALTER TABLE categories ADD COLUMN status VARCHAR(20) DEFAULT 'Active' AFTER description"
    );
  }

  const [categoryTypeColumn] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'categories'
       AND column_name = 'catType'`
  );

  if (categoryTypeColumn[0].columnCount === 0) {
    await pool.query(
      "ALTER TABLE categories ADD COLUMN catType VARCHAR(50) DEFAULT 'Expensive' AFTER status"
    );
  }

  const [transferPaymentColumn] = await pool.query(
    `SELECT COUNT(*) AS columnCount
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'transfers'
       AND column_name = 'payment_method'`
  );

  if (transferPaymentColumn[0].columnCount === 0) {
    await pool.query(
      "ALTER TABLE transfers ADD COLUMN payment_method VARCHAR(100) AFTER transfer_date"
    );
  }

  try {
    const [diaryEntryTable] = await pool.query("SHOW CREATE TABLE diary_entries");
    const createSql = diaryEntryTable[0]?.['Create Table'] || "";
    if (createSql && createSql.includes("REFERENCES `diary_categories`")) {
      await pool.query("ALTER TABLE diary_entries DROP FOREIGN KEY fk_diary_entry_category");
      await pool.query("ALTER TABLE diary_entries DROP INDEX idx_diary_category");
      await pool.query("ALTER TABLE diary_entries MODIFY COLUMN category_id INT NULL");
      const [orphanCategories] = await pool.query(
        `SELECT COUNT(*) AS orphanCount FROM diary_entries d
         LEFT JOIN categories c ON c.id = d.category_id
         WHERE d.category_id IS NOT NULL AND c.id IS NULL`
      );
      if (Number(orphanCategories[0]?.orphanCount) === 0) {
        await pool.query("ALTER TABLE diary_entries ADD CONSTRAINT fk_diary_entry_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL");
      }
      await pool.query("ALTER TABLE diary_entries ADD INDEX idx_diary_category (category_id)");
    }

    await ensureColumn("diary_entries", "category_name", "VARCHAR(120) NULL");
    await ensureColumn("diary_entries", "category", "VARCHAR(100) NULL");
    await ensureColumn("diary_entries", "image_path", "VARCHAR(500) NULL");
    await ensureColumn("diary_entries", "video_path", "VARCHAR(500) NULL");
    await ensureColumn("diary_entries", "audio_path", "VARCHAR(500) NULL");
    await ensureColumn("diary_entries", "file_path", "VARCHAR(500) NULL");
    await ensureColumn("diary_entries", "media_files", "JSON NULL");
  } catch (error) {
    // Ignore if diary table does not exist yet; the initial CREATE TABLE handles it.
  }

  const auditTables = [
    { table: 'users', columns: [
      ['status', 'VARCHAR(20) DEFAULT \'Active\''],
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['created_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'categories', columns: [
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'income', columns: [
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'transfers', columns: [
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'expenses', columns: [
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'memories', columns: [
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'diary_entries', columns: [
      ['user_id', 'VARCHAR(50) NULL'],
      ['created_by', 'VARCHAR(50) NULL'],
      ['updated_by', 'VARCHAR(50) NULL'],
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] },
    { table: 'media_files', columns: [
      ['updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP']
    ] }
  ];

  for (const { table, columns } of auditTables) {
    for (const [columnName, columnDefinition] of columns) {
      await ensureColumn(table, columnName, columnDefinition);
    }
  }

  try {
    await pool.query("UPDATE memories SET category = category_name WHERE (category IS NULL OR category = '') AND category_name IS NOT NULL");
    await pool.query("UPDATE diary_entries SET category = category_name WHERE (category IS NULL OR category = '') AND category_name IS NOT NULL");
  } catch (error) {
    // Ignore if column update fails
  }

  return pool;
};

module.exports = pool;
module.exports.initializeDatabase = initializeDatabase;
module.exports.migrateAppLockUserIds = migrateAppLockUserIds;
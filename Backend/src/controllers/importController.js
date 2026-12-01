const crypto = require("crypto");
const bcrypt = require("bcrypt");
const db = require("../config/db");

const requireAdmin = (req, res, next) => {
  if (String(req.user?.role || "").trim().toLowerCase() !== "admin") {
    return res.status(403).json({ message: "Administrator access required." });
  }
  return next();
};

exports.requireAdmin = requireAdmin;

exports.importCustomers = async (req, res) => {
  const rows = req.body?.rows;
  const userId = req.user?.user_id;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 2000) {
    return res.status(400).json({ message: "Provide between 1 and 2,000 customer rows." });
  }

  const results = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] || {};
    const sourceRow = Number(row.source_row);
    const rowNumber = Number.isSafeInteger(sourceRow) && sourceRow >= 2 ? sourceRow : index + 2;
    const username = String(row.username || "").trim();
    const name = String(row.name || username).trim();
    const email = String(row.email || "").trim().toLowerCase();
    const password = String(row.initial_password || "");
    const phone = String(row.phone || "").trim();
    const role = String(row.role || "Customer").trim();
    const status = String(row.status || "Active").trim();

    const issues = [];
    if (!username || username.length > 100) issues.push("username is required and must be 100 characters or fewer");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) issues.push("email must be valid and 255 characters or fewer");
    if (password.length < 8 || password.length > 72) issues.push("initial_password must be 8 to 72 characters");
    if (name.length > 100) issues.push("name must be 100 characters or fewer");
    if (phone.length > 50) issues.push("phone must be 50 characters or fewer");
    if (role.toLowerCase() !== "customer") issues.push("role can only be Customer");
    if (!["Active", "Inactive"].includes(status)) issues.push("status must be Active or Inactive");
    for (const [field, limit] of [["street_address", 16000], ["city", 100], ["district", 100], ["state", 100], ["country", 100], ["zip_code", 50]]) {
      if (String(row[field] || "").length > limit) issues.push(`${field} must be ${limit} characters or fewer`);
    }

    if (issues.length) {
      results.push({ row: rowNumber, status: "invalid", message: issues.join("; ") });
      continue;
    }

    let connection;
    try {
      connection = await db.getConnection();
      const passwordHash = await bcrypt.hash(password, 10);
      await connection.beginTransaction();
      const [duplicates] = await connection.query(
        "SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1 FOR UPDATE",
        [username, email]
      );
      if (duplicates.length) {
        await connection.rollback();
        results.push({ row: rowNumber, status: "duplicate", message: "username or email already exists" });
        continue;
      }

      const generatedUserId = `USR${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
      await connection.query(
        `INSERT INTO users (
          user_id, username, name, email, phone, role, status, password,
          street_address, city, district, state, country, zip_code, created_by, updated_by
        ) VALUES (?, ?, ?, ?, ?, 'Customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generatedUserId,
          username,
          name || username,
          email,
          phone || null,
          status,
          passwordHash,
          String(row.street_address || "").trim() || null,
          String(row.city || "").trim() || null,
          String(row.district || "").trim() || null,
          String(row.state || "").trim() || null,
          String(row.country || "India").trim() || "India",
          String(row.zip_code || "").trim() || null,
          userId || null,
          userId || null,
        ]
      );
      await connection.commit();
      results.push({ row: rowNumber, status: "imported", username, email });
    } catch (error) {
      if (connection) await connection.rollback();
      if (error.code === "ER_DUP_ENTRY") {
        results.push({ row: rowNumber, status: "duplicate", message: "username or email already exists" });
      } else {
        console.error("Customer import row failed:", error.message);
        results.push({ row: rowNumber, status: "failed", message: "Database rejected this customer row." });
      }
    } finally {
      connection?.release();
    }
  }

  const summary = results.reduce((counts, result) => {
    counts[result.status] = (counts[result.status] || 0) + 1;
    return counts;
  }, {});
  return res.status(200).json({ total: rows.length, summary, results });
};

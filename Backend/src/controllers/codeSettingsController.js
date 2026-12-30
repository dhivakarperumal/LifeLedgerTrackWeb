const db = require("../config/db");

const CODE_TYPES = {
  admin: ["expense", "income", "transfer", "customer", "category", "diary", "memory", "todo", "calendar"],
  superadmin: ["branch", "customer", "material", "sale"],
};

const getLoginPrefix = (user) => {
  const prefix = String(user?.username || user?.name || "LL")
    .replace(/[^A-Z0-9]/gi, "")
    .slice(0, 2)
    .toUpperCase();
  return prefix || "LL";
};

const getDefaults = (scope, user) => ({
  shopPrefix: getLoginPrefix(user),
  separator: "-",
  codes: Object.fromEntries(
    (CODE_TYPES[scope] || CODE_TYPES.admin).map((key) => [
      key,
      { prefix: key.slice(0, 3).toUpperCase(), digits: 3 },
    ])
  ),
});

const parseJson = (value, fallback) => {
  if (!value) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const mergeDefaults = (scope, user, saved) => {
  const defaults = getDefaults(scope, user);
  const savedObject = parseJson(saved, {});
  return {
    shopPrefix: String(savedObject.shopPrefix || defaults.shopPrefix).trim().toUpperCase(),
    separator: ["-", "_", "/"].includes(savedObject.separator) ? savedObject.separator : "-",
    codes: Object.fromEntries(
      (CODE_TYPES[scope] || CODE_TYPES.admin).map((key) => {
        const code = savedObject.codes?.[key] || defaults.codes[key];
        return [key, {
          prefix: String(code.prefix || defaults.codes[key].prefix).trim().toUpperCase(),
          digits: Math.min(8, Math.max(1, Number(code.digits) || 3)),
        }];
      })
    ),
  };
};

const normalizePayload = (scope, user, body) => {
  const normalized = mergeDefaults(scope, user, body);
  const shopPrefix = String(normalized.shopPrefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  if (!shopPrefix) return { error: "Life Ledger prefix is required." };
  if (!["-", "_", "/"].includes(normalized.separator)) return { error: "Invalid code separator." };

  const codes = {};
  for (const key of CODE_TYPES[scope] || CODE_TYPES.admin) {
    const code = normalized.codes[key];
    const prefix = String(code?.prefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const digits = Number(code?.digits);
    if (!prefix) return { error: `A type code is required for ${key}.` };
    if (!Number.isInteger(digits) || digits < 1 || digits > 8) {
      return { error: `Number length for ${key} must be between 1 and 8.` };
    }
    codes[key] = { prefix, digits };
  }

  return { value: { shopPrefix, separator: normalized.separator, codes } };
};

const getScope = (req) => {
  const scope = String(req.params.scope || req.query.scope || "admin").trim().toLowerCase();
  return ["admin", "superadmin"].includes(scope) ? scope : null;
};

const canManageScope = (req, scope) => {
  const role = String(req.user?.role || "").trim().toLowerCase();
  if (scope === "superadmin") return role === "superadmin";
  return role === "admin" || role === "superadmin";
};

exports.getSettings = async (req, res) => {
  try {
    const scope = getScope(req);
    if (!scope) return res.status(400).json({ message: "Invalid code settings scope." });
    if (!canManageScope(req, scope)) return res.status(403).json({ message: "Administrator access required." });

    const [rows] = await db.query(
      "SELECT shop_prefix, code_separator, codes FROM code_settings WHERE user_id = ? AND scope = ?",
      [req.user.user_id, scope]
    );

    const settings = mergeDefaults(scope, req.user, rows[0] ? {
      shopPrefix: rows[0].shop_prefix,
      separator: rows[0].code_separator,
      codes: rows[0].codes,
    } : null);

    res.json({ settings });
  } catch (error) {
    console.error("Get code settings error:", error);
    res.status(500).json({ message: "Failed to load code settings." });
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const scope = getScope(req);
    if (!scope) return res.status(400).json({ message: "Invalid code settings scope." });
    if (!canManageScope(req, scope)) return res.status(403).json({ message: "Administrator access required." });

    const normalized = normalizePayload(scope, req.user, req.body);
    if (normalized.error) return res.status(400).json({ message: normalized.error });
    const value = normalized.value;

    await db.query(
      `INSERT INTO code_settings (user_id, scope, shop_prefix, code_separator, codes)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE shop_prefix = VALUES(shop_prefix), code_separator = VALUES(code_separator), codes = VALUES(codes)`,
      [req.user.user_id, scope, value.shopPrefix, value.separator, JSON.stringify(value.codes)]
    );

    res.json({ message: "Code settings updated successfully.", settings: value });
  } catch (error) {
    console.error("Update code settings error:", error);
    res.status(500).json({ message: "Failed to save code settings." });
  }
};

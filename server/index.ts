import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import connectPgSimple from "connect-pg-simple";
import express, { type NextFunction, type Request, type Response } from "express";
import session from "express-session";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";

declare module "express-session" {
  interface SessionData {
    administratorId?: string;
  }
}

type Administrator = {
  id: string;
  email: string;
  name: string;
  role: "founder" | "admin";
  allowed_site_ids: string[];
  permissions: string[];
  active: boolean;
};

const port = Number(process.env.PORT ?? 3001);
const databaseUrl = process.env.DATABASE_URL;
const sessionSecret = process.env.SESSION_SECRET;
const founderEmail = process.env.FOUNDER_EMAIL?.trim().toLowerCase();
const initialPassword = process.env.INITIAL_ADMIN_PASSWORD;
if (!databaseUrl || !sessionSecret || sessionSecret.length < 32 || !founderEmail || !initialPassword || initialPassword.length < 16) {
  throw new Error("Set DATABASE_URL, a 32+ character SESSION_SECRET, FOUNDER_EMAIL and a 16+ character INITIAL_ADMIN_PASSWORD.");
}

const pool = new Pool({ connectionString: databaseUrl, ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined });
const app = express();
const PgSessionStore = connectPgSimple(session);
const sessionStore = new PgSessionStore({ pool, createTableIfMissing: true, tableName: "user_sessions" });

app.disable("x-powered-by");
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);
app.use(helmet());
app.use(express.json({ limit: "32kb", strict: true }));
app.use(session({
  name: "kanglei.sid",
  secret: sessionSecret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 1000 * 60 * 60 * 8,
  },
}));

app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    const host = req.get("host");
    let originUrl: URL | undefined;
    try {
      if (origin) originUrl = new URL(origin);
    } catch {
      originUrl = undefined;
    }
    if (!originUrl || !host || originUrl.origin !== `${req.protocol}://${host}`) {
      res.status(403).json({ error: "Request origin is not allowed." });
      return;
    }
  }
  next();
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Try again later." },
});

async function ensureSchema() {
  await pool.query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
  const schema = await readFile(path.resolve(process.cwd(), "server/schema.sql"), "utf8");
  await pool.query(schema);
}

async function bootstrapFounder() {
  const passwordHash = await bcrypt.hash(initialPassword!, 12);
  const result = await pool.query<Administrator>(
    `INSERT INTO administrators (email, name, role, password_hash)
     VALUES ($1, 'Rakesh Irom', 'founder', $2)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id, email, name, role, allowed_site_ids, permissions, active`,
    [founderEmail, passwordHash],
  );
  if (result.rows[0]?.role !== "founder") {
    throw new Error("FOUNDER_EMAIL is already assigned to a non-founder account.");
  }
}

async function getAdministrator(id: string): Promise<Administrator | undefined> {
  const result = await pool.query<Administrator>(
    "SELECT id, email, name, role, allowed_site_ids, permissions, active FROM administrators WHERE id = $1 AND active = TRUE",
    [id],
  );
  return result.rows[0];
}

declare global {
  namespace Express {
    interface Request {
      administrator?: Administrator;
    }
  }
}

async function authenticate(req: Request, res: Response, next: NextFunction) {
  if (!req.session.administratorId) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  try {
    const administrator = await getAdministrator(req.session.administratorId);
    if (!administrator) {
      req.session.destroy((error) => {
        if (error) return next(error);
        res.status(401).json({ error: "Authentication required." });
      });
      return;
    }
    req.administrator = administrator;
    next();
  } catch (error) {
    next(error);
  }
}

function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const admin = req.administrator;
    if (!admin || (admin.role !== "founder" && !admin.permissions.includes(permission))) {
      res.status(403).json({ error: "You are not authorized to perform this action." });
      return;
    }
    next();
  };
}

function accessibleSiteIds(admin: Administrator) {
  return admin.role === "founder" ? null : admin.allowed_site_ids;
}

const loginBody = z.object({
  email: z.string().email().max(254).transform((value) => value.toLowerCase()).optional(),
  password: z.string().min(1).max(256),
});
const passwordChangeBody = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(16).max(256),
});
const userUpdateBody = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  status: z.string().trim().min(1).max(40),
});
const siteBody = z.object({
  name: z.string().trim().min(1).max(100),
  url: z.string().trim().min(3).max(253),
  category: z.enum(["Website", "E-commerce", "Web application", "Digital product", "Online service"]),
});
const userCountBody = z.object({
  userCount: z.number().int().min(0).max(2_147_483_647).nullable(),
});
const monthlyReportBody = z.object({
  revenue: z.number().finite().min(0).max(999_999_999_999.99)
    .refine((value) => Number(value.toFixed(2)) === value, "Use at most two decimal places.")
    .nullable().optional(),
  investment: z.number().finite().min(0).max(999_999_999_999.99)
    .refine((value) => Number(value.toFixed(2)) === value, "Use at most two decimal places.")
    .nullable().optional(),
  transactions: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
  currency: z.enum(["INR", "USD", "EUR", "GBP"]).optional(),
  registrations: z.number().int().min(0).max(2_147_483_647).nullable().optional(),
}).strict()
  .refine((fields) => fields.revenue !== undefined || fields.investment !== undefined || fields.transactions !== undefined || fields.registrations !== undefined)
  .refine((fields) => fields.currency === undefined || fields.revenue !== undefined || fields.investment !== undefined);
const widgetIds = [
  "websites", "users", "revenue", "investments", "transactions", "activeSites",
  "offlineSites", "serverMonitoring", "apiMonitoring", "websiteTraffic",
  "recentActivities", "notifications", "financialAnalytics", "systemPerformance",
] as const;
const customizationBody = z.object({
  name: z.string().trim().min(1).max(64),
  preset: z.enum(["Executive Overview", "Financial Dashboard", "Technical Monitoring", "Website Operations", "Minimal Dashboard", "Custom Layout"]),
  layout: z.enum(["grid", "list"]),
  theme: z.enum(["light", "dark"]),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fontSize: z.number().int().min(12).max(18),
  borderRadius: z.number().int().min(0).max(24),
  typography: z.enum(["DM Sans", "Manrope", "system"]),
  iconStyle: z.enum(["line", "bold"]),
  shadow: z.boolean(),
  animations: z.boolean(),
  glass: z.boolean(),
  sidebarPosition: z.enum(["left", "right"]),
  sidebarCollapsed: z.boolean(),
  widgets: z.array(z.object({
    id: z.enum(widgetIds),
    visible: z.boolean(),
    size: z.enum(["small", "medium", "large"]),
  })).max(widgetIds.length).refine((widgets) => new Set(widgets.map((widget) => widget.id)).size === widgets.length),
  filters: z.object({ siteIds: z.array(z.string().uuid()).max(100).refine((siteIds) => new Set(siteIds).size === siteIds.length) }),
  preferences: z.object({
    language: z.enum(["en", "fr", "hi", "mni"]),
    timeZone: z.string().min(1).max(80).refine((value) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }),
    dateFormat: z.enum(["MMM d, yyyy", "dd/MM/yyyy", "yyyy-MM-dd"]),
    currency: z.enum(["USD", "INR", "EUR", "GBP"]),
    refreshInterval: z.enum(["off", "30", "60", "300"]),
    tableDensity: z.enum(["comfortable", "compact"]),
    chartPeriod: z.enum(["7d", "30d", "90d", "12m"]),
    defaultLanding: z.enum(["Overview", "All websites", "Users", "Finance", "Infrastructure", "Notifications", "Settings", "Customization"]),
    notifySecurity: z.boolean(),
    notifyDowntime: z.boolean(),
    notifyRevenue: z.boolean(),
    reducedMotion: z.boolean(),
    highContrast: z.boolean(),
  }),
  navigationGroups: z.array(z.string().trim().min(1).max(32)).max(8)
    .refine((groups) => new Set(groups.map((group) => group.toLowerCase())).size === groups.length),
  navigation: z.array(z.object({
    id: z.string().min(1).max(40),
    label: z.string().trim().min(1).max(40),
    target: z.enum(["Overview", "All websites", "Users", "Finance", "Infrastructure", "Notifications", "Settings", "Customization"]),
    icon: z.enum(["overview", "websites", "users", "finance", "infrastructure", "notifications", "settings", "custom"]),
    group: z.string().trim().min(1).max(32),
    visible: z.boolean(),
  })).max(16).refine((items) => new Set(items.map((item) => item.id)).size === items.length),
});
const createWorkspaceBody = z.object({
  name: z.string().trim().min(1).max(48),
  preset: customizationBody.shape.preset,
});

function canAccessCustomization(admin: Administrator, workspaceKey: string) {
  if (!/^(global|main|custom:[a-z0-9-]{1,48}|site:[0-9a-f-]{36})$/.test(workspaceKey)) return false;
  if (workspaceKey === "global") return admin.role === "founder";
  if (workspaceKey.startsWith("site:")) {
    const siteId = workspaceKey.slice(5);
    return admin.role === "founder" || admin.allowed_site_ids.includes(siteId);
  }
  return true;
}

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/auth/login", loginLimiter, async (req, res, next) => {
  try {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a valid email address and password." });
      return;
    }
    const { password } = parsed.data;
    const email = parsed.data.email ?? founderEmail!;
    const result = await pool.query<Administrator & { password_hash: string }>(
      `SELECT id, email, name, role, password_hash, allowed_site_ids, permissions, active
       FROM administrators WHERE email = $1`,
      [email],
    );
    const admin = result.rows[0];
    const valid = admin?.active ? await bcrypt.compare(password, admin.password_hash) : false;
    await pool.query(
      `INSERT INTO login_activity (administrator_id, email, succeeded, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [valid && admin ? admin.id : null, email, valid, req.ip, req.get("user-agent")?.slice(0, 500) ?? null],
    );
    if (!valid || !admin) {
      res.status(401).json({ error: parsed.data.email ? "Email or password is incorrect." : "Password is incorrect." });
      return;
    }
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.administratorId = admin.id;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.json({ user: { name: admin.name, email: admin.email, role: admin.role, permissions: admin.permissions } });
      });
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/session", authenticate, (req, res) => {
  const admin = req.administrator!;
  res.json({ user: { name: admin.name, email: admin.email, role: admin.role, permissions: admin.permissions } });
});

app.post("/api/auth/logout", authenticate, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("kanglei.sid", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" });
    res.status(204).end();
  });
});

app.patch("/api/auth/password", authenticate, requirePermission("security:write"), async (req, res, next) => {
  const parsed = passwordChangeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter your current password and a new password of at least 16 characters." });
    return;
  }
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const result = await client.query<{ password_hash: string }>(
      "SELECT password_hash FROM administrators WHERE id = $1 AND active = TRUE FOR UPDATE",
      [req.administrator!.id],
    );
    if (!result.rows[0] || !(await bcrypt.compare(parsed.data.currentPassword, result.rows[0].password_hash))) {
      await client.query("ROLLBACK");
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await client.query("UPDATE administrators SET password_hash = $1 WHERE id = $2", [passwordHash, req.administrator!.id]);
    await client.query(
      "DELETE FROM user_sessions WHERE sess->>'administratorId' = $1 AND sid <> $2",
      [req.administrator!.id, req.sessionID],
    );
    await client.query("COMMIT");
    res.status(204).end();
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        next(rollbackError);
        return;
      }
    }
    next(error);
  } finally {
    client?.release();
  }
});

app.get("/api/auth/activity", authenticate, requirePermission("security:read"), async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT email, succeeded, ip_address, user_agent, created_at
       FROM login_activity ORDER BY created_at DESC LIMIT 100`,
    );
    res.json({ events: result.rows });
  } catch (error) {
    next(error);
  }
});

app.get("/api/sites", authenticate, requirePermission("sites:read"), async (req, res, next) => {
  try {
    const siteIds = accessibleSiteIds(req.administrator!);
    const result = await pool.query(
      `SELECT id, name, url, category, state,
              reported_user_count AS "userCount",
              reported_user_count_updated_at AS "userCountUpdatedAt"
       FROM websites
       WHERE ($1::uuid[] IS NULL OR id = ANY($1::uuid[])) ORDER BY created_at DESC`,
      [siteIds],
    );
    res.json({ sites: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post("/api/sites", authenticate, requirePermission("sites:write"), async (req, res, next) => {
  try {
    const parsed = siteBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Provide a website name, URL and category." });
      return;
    }
    const rawUrl = parsed.data.url.includes("://") ? parsed.data.url : `https://${parsed.data.url}`;
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: "Enter a valid website URL." });
      return;
    }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      res.status(400).json({ error: "Only public HTTP or HTTPS website URLs are supported." });
      return;
    }
    const result = await pool.query(
      `INSERT INTO websites (name, url, category, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, url, category, state,
                 reported_user_count AS "userCount",
                 reported_user_count_updated_at AS "userCountUpdatedAt"`,
      [parsed.data.name, url.origin + url.pathname.replace(/\/$/, ""), parsed.data.category, req.administrator!.id],
    );
    res.status(201).json({ site: result.rows[0] });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "This website URL is already registered." });
      return;
    }
    next(error);
  }
});

app.patch("/api/sites/:id", authenticate, requirePermission("sites:write"), async (req, res, next) => {
  try {
    const parsed = siteBody.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      res.status(400).json({ error: "Provide valid website fields to update." });
      return;
    }
    const allowed = accessibleSiteIds(req.administrator!);
    if (allowed && !allowed.includes(req.params.id)) {
      res.status(404).json({ error: "Website not found." });
      return;
    }
    const fields = parsed.data;
    let normalizedUrl: string | null = null;
    if (fields.url) {
      const rawUrl = fields.url.includes("://") ? fields.url : `https://${fields.url}`;
      let url: URL;
      try {
        url = new URL(rawUrl);
      } catch {
        res.status(400).json({ error: "Enter a valid website URL." });
        return;
      }
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        res.status(400).json({ error: "Only public HTTP or HTTPS website URLs are supported." });
        return;
      }
      normalizedUrl = url.origin + url.pathname.replace(/\/$/, "");
    }
    const result = await pool.query(
      `UPDATE websites SET
         name = COALESCE($2, name),
         url = COALESCE($3, url),
         category = COALESCE($4, category),
         updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, url, category, state,
                 reported_user_count AS "userCount",
                 reported_user_count_updated_at AS "userCountUpdatedAt"`,
      [req.params.id, fields.name ?? null, normalizedUrl, fields.category ?? null],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Website not found." });
      return;
    }
    res.json({ site: result.rows[0] });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "This website URL is already registered." });
      return;
    }
    next(error);
  }
});

app.patch("/api/sites/:id/user-count", authenticate, requirePermission("sites:write"), async (req, res, next) => {
  const parsed = userCountBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a whole-number user count of zero or greater, or leave it blank to clear the report." });
    return;
  }
  const siteId = z.string().uuid().safeParse(req.params.id);
  if (!siteId.success) {
    res.status(400).json({ error: "A valid website ID is required." });
    return;
  }
  try {
    const allowed = accessibleSiteIds(req.administrator!);
    const result = await pool.query(
      `UPDATE websites
       SET reported_user_count = $2,
           reported_user_count_updated_at = CASE WHEN $2::integer IS NULL THEN NULL ELSE NOW() END,
           reported_user_count_updated_by = CASE WHEN $2::integer IS NULL THEN NULL ELSE $3::uuid END,
           updated_at = NOW()
       WHERE id = $1 AND ($4::uuid[] IS NULL OR id = ANY($4::uuid[]))
       RETURNING id, name, url, category, state,
                 reported_user_count AS "userCount",
                 reported_user_count_updated_at AS "userCountUpdatedAt"`,
      [siteId.data, parsed.data.userCount, req.administrator!.id, allowed],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Website not found or access denied." });
      return;
    }
    res.json({ site: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/sites/:id", authenticate, requirePermission("sites:write"), async (req, res, next) => {
  try {
    const allowed = accessibleSiteIds(req.administrator!);
    if (allowed && !allowed.includes(req.params.id)) {
      res.status(404).json({ error: "Website not found." });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("DELETE FROM websites WHERE id = $1", [req.params.id]);
      if (!result.rowCount) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Website not found." });
        return;
      }
      await client.query(
        "UPDATE administrators SET allowed_site_ids = array_remove(allowed_site_ids, $1::uuid) WHERE $1::uuid = ANY(allowed_site_ids)",
        [req.params.id],
      );
      const websiteWorkspaceKey = `site:${req.params.id}`;
      await client.query("DELETE FROM workspace_customizations WHERE workspace_key = $1", [websiteWorkspaceKey]);
      await client.query("DELETE FROM workspace_customization_history WHERE workspace_key = $1", [websiteWorkspaceKey]);
      await client.query(
        `UPDATE workspace_customizations
         SET config = jsonb_set(
           config,
           '{filters,siteIds}',
           COALESCE((
             SELECT jsonb_agg(item.site_id)
             FROM jsonb_array_elements(config->'filters'->'siteIds') AS item(site_id)
             WHERE item.site_id #>> '{}' <> $1
           ), '[]'::jsonb)
         ),
         updated_at = NOW()
         WHERE config->'filters'->'siteIds' @> jsonb_build_array($1::text)`,
        [req.params.id],
      );
      await client.query("COMMIT");
      res.status(204).end();
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

app.get("/api/users", authenticate, requirePermission("users:read"), async (req, res, next) => {
  try {
    const siteIds = accessibleSiteIds(req.administrator!);
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, w.name AS website, u.created_at, u.status
       FROM platform_users u
       JOIN websites w ON w.id = u.website_id
       WHERE ($1::uuid[] IS NULL OR u.website_id = ANY($1::uuid[]))
       ORDER BY u.created_at DESC LIMIT 500`,
      [siteIds],
    );
    res.json({ users: result.rows.map((row) => ({ ...row, createdAt: row.created_at })) });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/users/:id", authenticate, requirePermission("users:write"), async (req, res, next) => {
  const parsed = userUpdateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid user name, email and status." });
    return;
  }
  const userId = z.string().uuid().safeParse(req.params.id);
  if (!userId.success) {
    res.status(400).json({ error: "A valid user ID is required." });
    return;
  }
  try {
    const siteIds = accessibleSiteIds(req.administrator!);
    const result = await pool.query(
      `WITH updated AS (
         UPDATE platform_users AS u
         SET name = $2, email = $3, status = $4
         WHERE u.id = $1 AND ($5::uuid[] IS NULL OR u.website_id = ANY($5::uuid[]))
         RETURNING u.id, u.name, u.email, u.website_id, u.created_at, u.status
       )
       SELECT updated.id, updated.name, updated.email, w.name AS website, updated.created_at, updated.status
       FROM updated JOIN websites w ON w.id = updated.website_id`,
      [userId.data, parsed.data.name, parsed.data.email, parsed.data.status, siteIds],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "User not found or access denied." });
      return;
    }
    const row = result.rows[0];
    res.json({ user: { ...row, createdAt: row.created_at } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/monthly-reports", authenticate, async (req, res, next) => {
  const admin = req.administrator!;
  const canReadRevenue = admin.role === "founder" || admin.permissions.includes("finance:read") || admin.permissions.includes("finance:write");
  const canReadRegistrations = admin.role === "founder" || admin.permissions.includes("users:read") || admin.permissions.includes("users:write");
  if (!canReadRevenue && !canReadRegistrations) {
    res.status(403).json({ error: "You are not authorized to view monthly reports." });
    return;
  }
  try {
    const result = await pool.query(
      `SELECT r.website_id AS "siteId", w.name AS website,
              TO_CHAR(r.report_month, 'YYYY-MM') AS month,
              CASE WHEN $2::boolean THEN r.monthly_revenue::text ELSE NULL END AS revenue,
              CASE WHEN $2::boolean THEN r.monthly_investment::text ELSE NULL END AS "monthlyInvestment",
              CASE WHEN $2::boolean THEN r.monthly_transactions ELSE NULL END AS "monthlyTransactions",
              CASE WHEN $2::boolean THEN r.currency ELSE NULL END AS currency,
              CASE WHEN $3::boolean THEN r.monthly_registrations ELSE NULL END AS "monthlyRegistrations",
              r.updated_at AS "updatedAt"
       FROM website_monthly_reports r
       JOIN websites w ON w.id = r.website_id
       WHERE ($1::uuid[] IS NULL OR r.website_id = ANY($1::uuid[]))
       ORDER BY r.report_month DESC, w.name ASC`,
      [accessibleSiteIds(admin), canReadRevenue, canReadRegistrations],
    );
    res.json({ reports: result.rows });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/sites/:id/monthly-reports/:month", authenticate, async (req, res, next) => {
  const parsed = monthlyReportBody.safeParse(req.body);
  const siteId = z.string().uuid().safeParse(req.params.id);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide at least one valid monthly financial or registration value." });
    return;
  }
  if (!siteId.success) {
    res.status(400).json({ error: "A valid website ID is required." });
    return;
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(req.params.month)) {
    res.status(400).json({ error: "Choose a valid report month." });
    return;
  }
  const admin = req.administrator!;
  const canReadRevenue = admin.role === "founder" || admin.permissions.includes("finance:read") || admin.permissions.includes("finance:write");
  const canReadRegistrations = admin.role === "founder" || admin.permissions.includes("users:read") || admin.permissions.includes("users:write");
  const hasRevenue = parsed.data.revenue !== undefined;
  const hasInvestment = parsed.data.investment !== undefined;
  const hasTransactions = parsed.data.transactions !== undefined;
  const hasRegistrations = parsed.data.registrations !== undefined;
  if ((hasRevenue || hasInvestment || hasTransactions) && admin.role !== "founder" && !admin.permissions.includes("finance:write")) {
    res.status(403).json({ error: "You are not authorized to edit monthly financial reports." });
    return;
  }
  if (hasRegistrations && admin.role !== "founder" && !admin.permissions.includes("users:write")) {
    res.status(403).json({ error: "You are not authorized to edit monthly registrations." });
    return;
  }
  let client: PoolClient | undefined;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    const site = await client.query(
      `SELECT id, name FROM websites
       WHERE id = $1 AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))
       FOR UPDATE`,
      [siteId.data, accessibleSiteIds(admin)],
    );
    if (!site.rowCount) {
      await client.query("ROLLBACK");
      transactionOpen = false;
      res.status(404).json({ error: "Website not found or access denied." });
      return;
    }
    const previousResult = await client.query(
      `SELECT monthly_revenue, monthly_investment, monthly_transactions, currency, monthly_registrations
       FROM website_monthly_reports WHERE website_id = $1 AND report_month = $2::date
       FOR UPDATE`,
      [siteId.data, `${req.params.month}-01`],
    );
    const previous = previousResult.rows[0] as {
      monthly_revenue: string | null;
      monthly_investment: string | null;
      monthly_transactions: number | null;
      currency: string;
      monthly_registrations: number | null;
    } | undefined;
    const revenue = hasRevenue ? parsed.data.revenue! : previous?.monthly_revenue ?? null;
    const investment = hasInvestment ? parsed.data.investment! : previous?.monthly_investment ?? null;
    const transactions = hasTransactions ? parsed.data.transactions! : previous?.monthly_transactions ?? null;
    const hasCurrencyAmount = (hasRevenue && parsed.data.revenue !== null) || (hasInvestment && parsed.data.investment !== null);
    const currency = hasCurrencyAmount
      ? parsed.data.currency ?? previous?.currency ?? "INR"
      : previous?.currency ?? "INR";
    const registrations = hasRegistrations ? parsed.data.registrations! : previous?.monthly_registrations ?? null;
    const savedResult = await client.query(
      `INSERT INTO website_monthly_reports
         (website_id, report_month, monthly_revenue, monthly_investment, monthly_transactions, currency, monthly_registrations, updated_by)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (website_id, report_month) DO UPDATE SET
         monthly_revenue = EXCLUDED.monthly_revenue,
         monthly_investment = EXCLUDED.monthly_investment,
         monthly_transactions = EXCLUDED.monthly_transactions,
         currency = EXCLUDED.currency,
         monthly_registrations = EXCLUDED.monthly_registrations,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING monthly_revenue, monthly_investment, monthly_transactions, currency, monthly_registrations, updated_at`,
      [siteId.data, `${req.params.month}-01`, revenue, investment, transactions, currency, registrations, admin.id],
    );
    await client.query(
      `INSERT INTO website_monthly_report_history
         (website_id, report_month, previous_revenue, new_revenue, previous_investment, new_investment,
          previous_transactions, new_transactions, previous_currency, new_currency,
          previous_registrations, new_registrations, changed_by)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        siteId.data, `${req.params.month}-01`,
        previous?.monthly_revenue ?? null, savedResult.rows[0].monthly_revenue,
        previous?.monthly_investment ?? null, savedResult.rows[0].monthly_investment,
        previous?.monthly_transactions ?? null, savedResult.rows[0].monthly_transactions,
        previous?.currency ?? null, savedResult.rows[0].currency,
        previous?.monthly_registrations ?? null, savedResult.rows[0].monthly_registrations,
        admin.id,
      ],
    );
    await client.query("COMMIT");
    transactionOpen = false;
    const saved = savedResult.rows[0];
    res.json({
      report: {
        siteId: siteId.data,
        website: site.rows[0].name,
        month: req.params.month,
        revenue: canReadRevenue ? saved.monthly_revenue : null,
        monthlyInvestment: canReadRevenue ? saved.monthly_investment : null,
        monthlyTransactions: canReadRevenue ? saved.monthly_transactions : null,
        currency: canReadRevenue ? saved.currency : null,
        monthlyRegistrations: canReadRegistrations ? saved.monthly_registrations : null,
        updatedAt: saved.updated_at,
      },
    });
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        next(rollbackError);
        return;
      }
    }
    next(error);
  } finally {
    client?.release();
  }
});

app.get("/api/customization/:workspaceKey", authenticate, requirePermission("customization:read"), async (req, res, next) => {
  try {
    const admin = req.administrator!;
    if (!canAccessCustomization(admin, req.params.workspaceKey)) {
      res.status(403).json({ error: "You cannot access customization for this workspace." });
      return;
    }
    const result = await pool.query(
      "SELECT config, updated_at FROM workspace_customizations WHERE administrator_id = $1 AND workspace_key = $2",
      [admin.id, req.params.workspaceKey],
    );
    res.json({ config: result.rows[0]?.config ?? null, updatedAt: result.rows[0]?.updated_at ?? null });
  } catch (error) {
    next(error);
  }
});

app.put("/api/customization/:workspaceKey", authenticate, requirePermission("customization:write"), async (req, res, next) => {
  try {
    const admin = req.administrator!;
    if (!canAccessCustomization(admin, req.params.workspaceKey)) {
      res.status(403).json({ error: "You cannot change customization for this workspace." });
      return;
    }
    const parsed = customizationBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Customization settings are invalid. Review the selected options and try again." });
      return;
    }
    const requestedSiteIds = parsed.data.filters.siteIds;
    const permittedSiteIds = accessibleSiteIds(admin);
    if (permittedSiteIds && requestedSiteIds.some((siteId) => !permittedSiteIds.includes(siteId))) {
      res.status(403).json({ error: "Workspace filters may only include websites assigned to your account." });
      return;
    }
    if (requestedSiteIds.length) {
      const existingSites = await pool.query("SELECT id FROM websites WHERE id = ANY($1::uuid[])", [requestedSiteIds]);
      if (existingSites.rowCount !== requestedSiteIds.length) {
        res.status(400).json({ error: "A selected website filter no longer exists." });
        return;
      }
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        "SELECT config FROM workspace_customizations WHERE administrator_id = $1 AND workspace_key = $2 FOR UPDATE",
        [admin.id, req.params.workspaceKey],
      );
      if (current.rows[0]) {
        await client.query(
          "INSERT INTO workspace_customization_history (administrator_id, workspace_key, config) VALUES ($1, $2, $3)",
          [admin.id, req.params.workspaceKey, current.rows[0].config],
        );
      }
      const saved = await client.query(
        `INSERT INTO workspace_customizations (administrator_id, workspace_key, config)
         VALUES ($1, $2, $3)
         ON CONFLICT (administrator_id, workspace_key)
         DO UPDATE SET config = EXCLUDED.config, updated_at = NOW()
         RETURNING config, updated_at`,
        [admin.id, req.params.workspaceKey, parsed.data],
      );
      await client.query(
        `DELETE FROM workspace_customization_history
         WHERE administrator_id = $1 AND workspace_key = $2
           AND id NOT IN (
             SELECT id FROM workspace_customization_history
             WHERE administrator_id = $1 AND workspace_key = $2
             ORDER BY created_at DESC LIMIT 20
           )`,
        [admin.id, req.params.workspaceKey],
      );
      await client.query("COMMIT");
      res.json({ config: saved.rows[0].config, updatedAt: saved.rows[0].updated_at });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

app.get("/api/customization/:workspaceKey/history", authenticate, requirePermission("customization:read"), async (req, res, next) => {
  try {
    const admin = req.administrator!;
    if (!canAccessCustomization(admin, req.params.workspaceKey)) {
      res.status(403).json({ error: "You cannot access customization for this workspace." });
      return;
    }
    const result = await pool.query(
      `SELECT id, config, created_at FROM workspace_customization_history
       WHERE administrator_id = $1 AND workspace_key = $2 ORDER BY created_at DESC LIMIT 20`,
      [admin.id, req.params.workspaceKey],
    );
    res.json({ history: result.rows });
  } catch (error) {
    next(error);
  }
});

app.get("/api/workspaces", authenticate, requirePermission("customization:read"), async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT workspace_key AS id, name, preset FROM custom_workspaces WHERE administrator_id = $1 ORDER BY created_at",
      [req.administrator!.id],
    );
    res.json({ workspaces: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post("/api/workspaces", authenticate, requirePermission("customization:write"), async (req, res, next) => {
  try {
    const parsed = createWorkspaceBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Provide a workspace name and valid layout preset." });
      return;
    }
    const workspaceKey = `custom:${parsed.data.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${randomUUID().slice(0, 8)}`;
    const result = await pool.query(
      `INSERT INTO custom_workspaces (administrator_id, workspace_key, name, preset)
       VALUES ($1, $2, $3, $4) RETURNING workspace_key AS id, name, preset`,
      [req.administrator!.id, workspaceKey, parsed.data.name, parsed.data.preset],
    );
    res.status(201).json({ workspace: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/workspaces/:workspaceKey", authenticate, requirePermission("customization:write"), async (req, res, next) => {
  try {
    if (!req.params.workspaceKey.startsWith("custom:")) {
      res.status(400).json({ error: "Only custom workspaces can be renamed." });
      return;
    }
    const parsed = createWorkspaceBody.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      res.status(400).json({ error: "Provide a valid workspace name or preset." });
      return;
    }
    const result = await pool.query(
      `UPDATE custom_workspaces SET
         name = COALESCE($3, name), preset = COALESCE($4, preset)
       WHERE administrator_id = $1 AND workspace_key = $2
       RETURNING workspace_key AS id, name, preset`,
      [req.administrator!.id, req.params.workspaceKey, parsed.data.name ?? null, parsed.data.preset ?? null],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: "Workspace not found." });
      return;
    }
    res.json({ workspace: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/workspaces/:workspaceKey", authenticate, requirePermission("customization:write"), async (req, res, next) => {
  try {
    if (!req.params.workspaceKey.startsWith("custom:")) {
      res.status(400).json({ error: "Only custom workspaces can be deleted." });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "DELETE FROM custom_workspaces WHERE administrator_id = $1 AND workspace_key = $2",
        [req.administrator!.id, req.params.workspaceKey],
      );
      if (!result.rowCount) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Workspace not found." });
        return;
      }
      await client.query("DELETE FROM workspace_customizations WHERE administrator_id = $1 AND workspace_key = $2", [req.administrator!.id, req.params.workspaceKey]);
      await client.query("DELETE FROM workspace_customization_history WHERE administrator_id = $1 AND workspace_key = $2", [req.administrator!.id, req.params.workspaceKey]);
      await client.query("COMMIT");
      res.status(204).end();
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("API request failed", error);
  res.status(500).json({ error: "The request could not be completed." });
});

async function start() {
  await ensureSchema();
  await bootstrapFounder();
  app.listen(port, () => console.info(`Kanglei API listening on port ${port}`));
}

start().catch((error: unknown) => {
  console.error("Kanglei API failed to start", error);
  process.exitCode = 1;
});

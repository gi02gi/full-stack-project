"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { URL } = require("node:url");

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const UNITS_PATH = path.join(DATA_DIR, "units.json");
const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.AURA_ADMIN_TOKEN || "demo-admin";
const BODY_LIMIT = 1024 * 1024;
const BOOKING_SLOTS = new Set(["10:30", "12:00", "14:30", "17:00"]);
const LEAD_STATUSES = new Set(["new", "contacted", "qualified", "closed"]);
const BOOKING_STATUSES = new Set(["scheduled", "confirmed", "completed", "cancelled"]);

if (process.env.NODE_ENV === "production" && (!process.env.AURA_ADMIN_TOKEN || ADMIN_TOKEN === "demo-admin" || ADMIN_TOKEN.trim().length < 32)) {
  throw new Error("Set AURA_ADMIN_TOKEN to a strong, unique value before starting in production.");
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function now() {
  return new Date().toISOString();
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_PATH)) {
    const emptyDb = {
      units: JSON.parse(fs.readFileSync(UNITS_PATH, "utf8")),
      leads: [],
      bookings: [],
      audit: [],
      updatedAt: now()
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(emptyDb, null, 2), "utf8");
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, "utf8");
  const db = JSON.parse(raw);
  db.units ||= [];
  db.leads ||= [];
  db.bookings ||= [];
  db.audit ||= [];
  return db;
}

function writeDb(db) {
  db.updatedAt = now();
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function sendError(res, statusCode, message, details = undefined) {
  sendJson(res, statusCode, { ok: false, message, details });
}

function sendStatic(req, res, pathname) {
  const publicFile =
    pathname === "/" ? "index.html" :
    pathname === "/index.html" ? "index.html" :
    pathname === "/admin.html" ? "admin.html" :
    pathname === "/app.js" ? "app.js" :
    pathname.startsWith("/assets/") ? path.join("assets", path.basename(pathname.slice("/assets/".length))) :
    null;

  if (!publicFile) {
    sendError(res, 404, "გვერდი ვერ მოიძებნა");
    return;
  }

  const absolute = path.resolve(ROOT, publicFile);
  const relative = path.relative(ROOT, absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    sendError(res, 403, "წვდომა აკრძალულია");
    return;
  }

  fs.readFile(absolute, (error, buffer) => {
    if (error) {
      sendError(res, error.code === "ENOENT" ? 404 : 500, "ფაილი ვერ ჩაიტვირთა");
      return;
    }

    const ext = path.extname(absolute).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" || ext === ".js" ? "no-store" : "public, max-age=3600"
    });
    res.end(buffer);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > BODY_LIMIT) {
        reject(Object.assign(new Error("payload too large"), { statusCode: 413 }));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        const payload = JSON.parse(body);
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          reject(Object.assign(new Error("request body must be a JSON object"), { statusCode: 400 }));
          return;
        }
        resolve(payload);
      } catch {
        reject(Object.assign(new Error("invalid json"), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function clean(value, max = 180) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

function cleanLong(value, max = 1200) {
  return String(value ?? "").trim().slice(0, max);
}

function digits(value) {
  return clean(value, 80).replace(/\D/g, "");
}

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function publicUnit(unit) {
  return {
    id: unit.id,
    building: unit.building,
    floor: unit.floor,
    rooms: unit.rooms,
    area: unit.area,
    price: unit.price,
    status: unit.status,
    view: unit.view,
    terrace: unit.terrace,
    orientation: unit.orientation,
    updatedAt: unit.updatedAt
  };
}

function filterUnits(units, searchParams) {
  const rooms = searchParams.get("rooms") || "all";
  const status = searchParams.get("status") || "all";
  const view = searchParams.get("view") || "all";
  const maxPrice = Number(searchParams.get("maxPrice") || searchParams.get("budget") || Number.MAX_SAFE_INTEGER);
  const sort = searchParams.get("sort") || "recommended";

  const filtered = units.filter((unit) => {
    const roomsMatch = rooms === "all" || Number(rooms) === unit.rooms;
    const statusMatch = status === "all" || unit.status === status;
    const viewMatch = view === "all" || unit.view === view;
    const priceMatch = Number.isFinite(maxPrice) ? unit.price <= maxPrice : true;
    return roomsMatch && statusMatch && viewMatch && priceMatch;
  });

  filtered.sort((a, b) => {
    if (sort === "priceAsc") return a.price - b.price;
    if (sort === "areaDesc") return b.area - a.area;
    if (sort === "floorDesc") return b.floor - a.floor;
    const statusRank = (unit) => unit.status === "limited" ? 0 : unit.status === "available" ? 1 : 2;
    return statusRank(a) - statusRank(b) || a.price - b.price;
  });

  return filtered;
}

function getStats(db) {
  const units = db.units;
  const prices = units.map((unit) => unit.price);
  const available = units.filter((unit) => unit.status === "available").length;
  const limited = units.filter((unit) => unit.status === "limited").length;
  const activeBookings = db.bookings.filter((booking) => booking.status !== "cancelled");
  const activeLeads = db.leads.filter((lead) => lead.status !== "closed");

  return {
    units: {
      total: units.length,
      available,
      limited,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
      averagePrice: Math.round(prices.reduce((sum, price) => sum + price, 0) / Math.max(prices.length, 1))
    },
    leads: {
      total: db.leads.length,
      active: activeLeads.length,
      new: db.leads.filter((lead) => lead.status === "new").length
    },
    bookings: {
      total: db.bookings.length,
      active: activeBookings.length,
      scheduled: db.bookings.filter((booking) => booking.status === "scheduled").length
    },
    updatedAt: db.updatedAt
  };
}

function getAdminToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) return header.slice(7).trim();
  return req.headers["x-admin-token"] || "";
}

function requireAdmin(req, res) {
  if (getAdminToken(req) === ADMIN_TOKEN) return true;
  sendError(res, 401, "ადმინისტრატორის ტოკენი არასწორია");
  return false;
}

function validateContact(payload) {
  const name = clean(payload.name, 90);
  const phone = clean(payload.phone, 60);

  if (name.length < 2) return { error: "სახელი აუცილებელია" };
  if (digits(phone).length < 7) return { error: "ტელეფონი არასწორია" };

  return {
    value: {
      name,
      phone,
      topic: clean(payload.topic || "ბინის შერჩევა", 120),
      preferredAt: clean(payload.time, 80) || null,
      message: cleanLong(payload.message, 1200)
    }
  };
}

function validateBooking(payload, db) {
  const base = validateContact(payload);
  if (base.error) return base;

  const unit = clean(payload.unit, 40);
  const date = clean(payload.date, 30);
  const slot = clean(payload.slot, 10);
  const comment = cleanLong(payload.comment, 1200);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "დაჯავშნის თარიღი არასწორია" };
  }

  const [year, month, day] = date.split("-").map(Number);
  const requestedDate = new Date(Date.UTC(year, month - 1, day));
  const isRealDate = requestedDate.getUTCFullYear() === year &&
    requestedDate.getUTCMonth() === month - 1 &&
    requestedDate.getUTCDate() === day;
  const today = new Date();
  const todayString = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  if (!isRealDate || date <= todayString) {
    return { error: "აირჩიეთ მომავალი თარიღი" };
  }

  if (!BOOKING_SLOTS.has(slot)) {
    return { error: "აირჩიეთ ხელმისაწვდომი დრო" };
  }

  const selectedUnit = unit ? db.units.find((item) => item.id === unit) : null;
  if (unit && !selectedUnit) {
    return { error: "არჩეული ბინა ვერ მოიძებნა" };
  }

  if (selectedUnit?.status === "sold") {
    return { error: "ეს ბინა უკვე გაყიდულია" };
  }

  const activeSameSlot = db.bookings.filter((booking) => (
    booking.date === date &&
    booking.slot === slot &&
    booking.status !== "cancelled"
  ));

  if (activeSameSlot.length >= 3) {
    return { error: "ამ დროისთვის ოფისი უკვე სრულადაა დატვირთული" };
  }

  if (unit && activeSameSlot.some((booking) => booking.unit === unit)) {
    return { error: "ამ ბინაზე ამ დროს ვიზიტი უკვე დაჯავშნილია" };
  }

  return {
    value: {
      ...base.value,
      unit: unit || null,
      date,
      slot,
      comment
    }
  };
}

function addAudit(db, action, entityId, snapshot) {
  db.audit.unshift({
    id: createId("AUD"),
    action,
    entityId,
    snapshot,
    createdAt: now()
  });
  db.audit = db.audit.slice(0, 200);
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/api/health") {
    const db = readDb();
    sendJson(res, 200, { ok: true, service: "aura-backend", stats: getStats(db) });
    return;
  }

  if (req.method === "GET" && pathname === "/api/stats") {
    const db = readDb();
    sendJson(res, 200, { ok: true, stats: getStats(db) });
    return;
  }

  if (req.method === "GET" && pathname === "/api/units") {
    const db = readDb();
    const items = filterUnits(db.units, url.searchParams).map(publicUnit);
    sendJson(res, 200, { ok: true, total: items.length, items, stats: getStats(db).units });
    return;
  }

  const unitMatch = pathname.match(/^\/api\/units\/([^/]+)$/);
  if (req.method === "GET" && unitMatch) {
    const db = readDb();
    const unit = db.units.find((item) => item.id === decodeURIComponent(unitMatch[1]));
    if (!unit) {
      sendError(res, 404, "ბინა ვერ მოიძებნა");
      return;
    }
    sendJson(res, 200, { ok: true, item: publicUnit(unit) });
    return;
  }

  if (req.method === "POST" && pathname === "/api/leads") {
    const payload = await readBody(req);
    const validation = validateContact(payload);
    if (validation.error) {
      sendError(res, 422, validation.error);
      return;
    }

    const db = readDb();
    const lead = {
      id: createId("LEAD"),
      ...validation.value,
      source: "website",
      status: "new",
      createdAt: now()
    };
    db.leads.unshift(lead);
    addAudit(db, "lead.created", lead.id, lead);
    writeDb(db);
    sendJson(res, 201, { ok: true, id: lead.id, message: "მოთხოვნა მიღებულია" });
    return;
  }

  if (req.method === "POST" && pathname === "/api/bookings") {
    const payload = await readBody(req);
    const db = readDb();
    const validation = validateBooking(payload, db);
    if (validation.error) {
      sendError(res, 422, validation.error);
      return;
    }

    const booking = {
      id: createId("BOOK"),
      ...validation.value,
      source: "website",
      status: "scheduled",
      createdAt: now()
    };
    db.bookings.unshift(booking);
    addAudit(db, "booking.created", booking.id, booking);
    writeDb(db);
    sendJson(res, 201, { ok: true, id: booking.id, message: "დაჯავშნა მიღებულია" });
    return;
  }

  if (pathname.startsWith("/api/admin/") && !requireAdmin(req, res)) {
    return;
  }

  if (req.method === "GET" && pathname === "/api/admin/summary") {
    const db = readDb();
    sendJson(res, 200, {
      ok: true,
      stats: getStats(db),
      recentLeads: db.leads.slice(0, 5),
      recentBookings: db.bookings.slice(0, 5)
    });
    return;
  }

  if (req.method === "GET" && pathname === "/api/admin/leads") {
    const db = readDb();
    sendJson(res, 200, { ok: true, items: db.leads });
    return;
  }

  if (req.method === "GET" && pathname === "/api/admin/bookings") {
    const db = readDb();
    sendJson(res, 200, { ok: true, items: db.bookings });
    return;
  }

  const leadStatusMatch = pathname.match(/^\/api\/admin\/leads\/([^/]+)$/);
  if (req.method === "PATCH" && leadStatusMatch) {
    const payload = await readBody(req);
    const status = clean(payload.status, 40);
    if (!LEAD_STATUSES.has(status)) {
      sendError(res, 422, "ლიდის სტატუსი არასწორია");
      return;
    }

    const db = readDb();
    const lead = db.leads.find((item) => item.id === decodeURIComponent(leadStatusMatch[1]));
    if (!lead) {
      sendError(res, 404, "ლიდი ვერ მოიძებნა");
      return;
    }

    lead.status = status;
    lead.updatedAt = now();
    addAudit(db, "lead.status.updated", lead.id, { status });
    writeDb(db);
    sendJson(res, 200, { ok: true, item: lead });
    return;
  }

  const bookingStatusMatch = pathname.match(/^\/api\/admin\/bookings\/([^/]+)$/);
  if (req.method === "PATCH" && bookingStatusMatch) {
    const payload = await readBody(req);
    const status = clean(payload.status, 40);
    if (!BOOKING_STATUSES.has(status)) {
      sendError(res, 422, "დაჯავშნის სტატუსი არასწორია");
      return;
    }

    const db = readDb();
    const booking = db.bookings.find((item) => item.id === decodeURIComponent(bookingStatusMatch[1]));
    if (!booking) {
      sendError(res, 404, "დაჯავშნა ვერ მოიძებნა");
      return;
    }

    booking.status = status;
    booking.updatedAt = now();
    addAudit(db, "booking.status.updated", booking.id, { status });
    writeDb(db);
    sendJson(res, 200, { ok: true, item: booking });
    return;
  }

  sendError(res, 404, "API endpoint ვერ მოიძებნა");
}

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    sendStatic(req, res, decodeURIComponent(url.pathname));
  } catch (error) {
    const statusCode = error.statusCode || 500;
    sendError(res, statusCode, statusCode === 500 ? "სერვერზე შეცდომა მოხდა" : error.message);
    if (statusCode === 500) {
      console.error(error);
    }
  }
});

ensureDb();
server.listen(PORT, () => {
  console.log(`AURA backend running: http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin.html`);
});

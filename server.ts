import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("inventory.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    sku TEXT UNIQUE,
    per_pallet INTEGER,
    unit TEXT,
    stock_loose INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS journal (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    batch TEXT,
    quantity_change INTEGER,
    type TEXT, -- 'factory_output', 'warehouse_transfer', 'adjustment'
    status TEXT, -- 'pending', 'in-transit', 'delivered'
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    shift_id INTEGER,
    FOREIGN KEY(product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    status TEXT DEFAULT 'open'
  );
`);

// Seed Products if empty
const productCount = db.prepare("SELECT COUNT(*) as count FROM products").get() as { count: number };
if (productCount.count === 0) {
  const products = [
    { name: "Flora Joy mini (rubber tissue) 100s", sku: "FL-JOY-MINI-100", perPallet: 20, unit: "bags" },
    { name: "Flora Smile disposable handkerchief (10 packs)", sku: "FL-SMI-HAND-10", perPallet: 50, unit: "boxes" },
    { name: "Flora Joy Disposable Handkerchief (10 packs)", sku: "FL-JOY-HAND-10", perPallet: 50, unit: "boxes" },
    { name: "Flora giant Disposable Handkerchief (10 packs)", sku: "FL-GIA-HAND-10", perPallet: 50, unit: "boxes" },
    { name: "Flora Joy toilet roll unwrapped", sku: "FL-JOY-TR-UNW", perPallet: 20, unit: "bags" },
    { name: "Flora Smile multi purpose hand towel blue (1*6)", sku: "FL-SMI-HT-B6", perPallet: 40, unit: "bags" },
    { name: "Flora Smile table napkin", sku: "FL-SMI-TN", perPallet: 30, unit: "bags" },
    { name: "Flora Joy table napkin", sku: "FL-JOY-TN", perPallet: 60, unit: "bags" },
    { name: "Flora giant multi purpose hand towel", sku: "FL-GIA-HT", perPallet: 40, unit: "bags" },
    { name: "Flora Smile multi purpose hand towel blue (1*9)", sku: "FL-SMI-HT-B9", perPallet: 32, unit: "bags" },
    { name: "Facial tissue Flora Joy", sku: "FL-JOY-FT", perPallet: 20, unit: "boxes" },
    { name: "Facial tissue Africa", sku: "FL-AFR-FT", perPallet: 20, unit: "boxes" },
    { name: "Facial tissue Papyrus", sku: "FL-PAP-FT", perPallet: 20, unit: "boxes" },
    { name: "Facial tissue Tradition", sku: "FL-TRA-FT", perPallet: 20, unit: "boxes" },
    { name: "Flora Joy mini love (100s)", sku: "FL-JOY-ML-100", perPallet: 40, unit: "bags" },
    { name: "Papyrus table napkin (with promotion)", sku: "FL-PAP-TN-P", perPallet: 60, unit: "bags" },
    { name: "Papyrus table napkin (without promotion)", sku: "FL-PAP-TN-NP", perPallet: 60, unit: "bags" },
    { name: "Tango prime table napkin (with promotion)", sku: "FL-TAN-TN-P", perPallet: 60, unit: "bags" },
    { name: "Flora Smile toilet roll unwrapped", sku: "FL-SMI-TR-UNW", perPallet: 20, unit: "bags" },
    { name: "Washing powder bucket", sku: "FL-WP-BUC", perPallet: 50, unit: "buckets" },
    { name: "Washing powder 150g", sku: "FL-WP-150", perPallet: 35, unit: "bags" },
    { name: "Washing powder 400g", sku: "FL-WP-400", perPallet: 35, unit: "bags" },
    { name: "Washing powder 1kg", sku: "FL-WP-1K", perPallet: 35, unit: "bags" },
    { name: "Public toilet roll 1*12", sku: "FL-PUB-TR-12", perPallet: 50, unit: "bags" },
    { name: "Hand towel orange 1*6", sku: "FL-HT-O6", perPallet: 40, unit: "bags" },
    { name: "Hand towel orange 1*9", sku: "FL-HT-O9", perPallet: 40, unit: "bags" },
    { name: "Papyrus toilet roll", sku: "FL-PAP-TR", perPallet: 20, unit: "bags" },
    { name: "WEVA hand towel", sku: "FL-WEV-HT", perPallet: 40, unit: "bags" },
    { name: "WEVA toilet roll", sku: "FL-WEV-TR", perPallet: 40, unit: "bags" },
    { name: "SPECIAL BEDSHEET", sku: "FL-SPEC-BS", perPallet: 20, unit: "bags" },
    { name: "Vfold (21cm)", sku: "FL-VF-21", perPallet: 20, unit: "bags" },
    { name: "Vfold (24cm)", sku: "FL-VF-24", perPallet: 20, unit: "bags" },
    { name: "Hand towel Melcom", sku: "FL-HT-MEL", perPallet: 40, unit: "bags" },
    { name: "Hand towel Joy (1*12)", sku: "FL-JOY-HT-12", perPallet: 32, unit: "bags" },
    { name: "Hand towel Joy (1*24)", sku: "FL-JOY-HT-24", perPallet: 64, unit: "bags" },
    { name: "30cm aluminium foil", sku: "FL-AL-FOIL-30", perPallet: 50, unit: "boxes" },
    { name: "FT DELTA", sku: "FL-FT-DELTA", perPallet: 20, unit: "bags" },
    { name: "FT MTV", sku: "FL-FT-MTV", perPallet: 20, unit: "bags" }
  ];

  const insert = db.prepare("INSERT INTO products (name, sku, per_pallet, unit) VALUES (?, ?, ?, ?)");
  for (const p of products) {
    insert.run(p.name, p.sku, p.perPallet, p.unit);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Routes
  app.get("/api/products", (req, res) => {
    const products = db.prepare("SELECT * FROM products").all();
    res.json(products);
  });

  app.get("/api/journal", (req, res) => {
    const journal = db.prepare(`
      SELECT j.*, p.name as product_name, p.sku, p.unit, p.per_pallet
      FROM journal j
      JOIN products p ON j.product_id = p.id
      ORDER BY j.timestamp DESC
    `).all();
    res.json(journal);
  });

  app.post("/api/transfer", (req, res) => {
    const { productId, quantityChange, type, batch, status } = req.body;
    
    // Validate stock for deductions
    if (quantityChange < 0) {
      const product = db.prepare("SELECT stock_loose FROM products WHERE id = ?").get() as { stock_loose: number };
      if (product.stock_loose + quantityChange < 0) {
        return res.status(400).json({ error: "Insufficient stock" });
      }
    }

    const transaction = db.transaction(() => {
      // Update stock
      db.prepare("UPDATE products SET stock_loose = stock_loose + ? WHERE id = ?").run(quantityChange, productId);
      
      // Get current shift
      let shift = db.prepare("SELECT id FROM shifts WHERE status = 'open'").get() as { id: number } | undefined;
      if (!shift) {
        const result = db.prepare("INSERT INTO shifts (status) VALUES ('open')").run();
        shift = { id: result.lastInsertRowid as number };
      }

      // Add to journal
      db.prepare(`
        INSERT INTO journal (product_id, batch, quantity_change, type, status, shift_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(productId, batch || 'N/A', quantityChange, type, status || 'delivered', shift.id);
    });

    transaction();
    res.json({ success: true });
  });

  app.post("/api/shift/close", (req, res) => {
    db.prepare("UPDATE shifts SET status = 'closed', end_time = CURRENT_TIMESTAMP WHERE status = 'open'").run();
    db.prepare("INSERT INTO shifts (status) VALUES ('open')").run();
    res.json({ success: true });
  });

  app.get("/api/backup", (req, res) => {
    const data = {
      products: db.prepare("SELECT * FROM products").all(),
      journal: db.prepare("SELECT * FROM journal").all(),
      shifts: db.prepare("SELECT * FROM shifts").all()
    };
    res.json(data);
  });

  app.post("/api/restore", (req, res) => {
    const { products, journal, shifts } = req.body;
    const transaction = db.transaction(() => {
      db.prepare("DELETE FROM products").run();
      db.prepare("DELETE FROM journal").run();
      db.prepare("DELETE FROM shifts").run();

      const insertProduct = db.prepare("INSERT INTO products (id, name, sku, per_pallet, unit, stock_loose) VALUES (?, ?, ?, ?, ?, ?)");
      for (const p of products) insertProduct.run(p.id, p.name, p.sku, p.per_pallet, p.unit, p.stock_loose);

      const insertJournal = db.prepare("INSERT INTO journal (id, product_id, batch, quantity_change, type, status, timestamp, shift_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      for (const j of journal) insertJournal.run(j.id, j.product_id, j.batch, j.quantity_change, j.type, j.status, j.timestamp, j.shift_id);

      const insertShift = db.prepare("INSERT INTO shifts (id, start_time, end_time, status) VALUES (?, ?, ?, ?)");
      for (const s of shifts) insertShift.run(s.id, s.start_time, s.end_time, s.status);
    });
    transaction();
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

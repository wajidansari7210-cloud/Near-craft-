import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUP_DIR = path.resolve(process.cwd(), 'backups');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

for (const dir of [DATA_DIR, BACKUP_DIR, UPLOADS_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const configuredPath = process.env['SQLITE_DB_PATH']?.trim();
export const DB_PATH = configuredPath
  ? path.resolve(configuredPath)
  : path.join(DATA_DIR, 'nearcraft.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'owner', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      avatar_url TEXT,
      saved_address TEXT,
      area TEXT,
      pincode TEXT,
      lat REAL,
      lng REAL,
      consent_terms INTEGER NOT NULL DEFAULT 1,
      consent_privacy INTEGER NOT NULL DEFAULT 1,
      consent_marketing INTEGER NOT NULL DEFAULT 0,
      fraud_score INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      icon_name TEXT NOT NULL,
      commission_rate REAL,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      address TEXT NOT NULL,
      area TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Bengaluru',
      pincode TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      cover_image TEXT NOT NULL,
      gallery_json TEXT NOT NULL DEFAULT '[]',
      opening_hours TEXT NOT NULL DEFAULT '08:00 AM - 09:00 PM',
      is_open INTEGER NOT NULL DEFAULT 1,
      supports_delivery INTEGER NOT NULL DEFAULT 1,
      supports_booking INTEGER NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
      registration_doc TEXT,
      subscription_tier TEXT NOT NULL DEFAULT 'starter' CHECK(subscription_tier IN ('starter', 'growth', 'spotlight')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      avg_rating REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS catalog_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL CHECK(item_type IN ('product', 'service')),
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL CHECK(price >= 0),
      original_price REAL,
      unit_or_duration TEXT NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 25,
      is_available INTEGER NOT NULL DEFAULT 1,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent', 'flat')),
      discount_value REAL NOT NULL,
      min_order_amount REAL NOT NULL DEFAULT 0,
      max_discount REAL,
      expires_at TEXT NOT NULL,
      usage_limit INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(business_id, code)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES users(id),
      business_id INTEGER NOT NULL REFERENCES businesses(id),
      order_type TEXT NOT NULL CHECK(order_type IN ('product_order', 'service_booking')),
      fulfillment_mode TEXT NOT NULL CHECK(fulfillment_mode IN ('delivery', 'pickup', 'onsite')),
      scheduled_slot TEXT,
      delivery_address TEXT,
      delivery_pincode TEXT,
      customer_notes TEXT,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      coupon_code TEXT,
      platform_fee REAL NOT NULL DEFAULT 0,
      gst_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      commission_rate REAL NOT NULL,
      commission_amount REAL NOT NULL,
      owner_payout REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_payment' CHECK(status IN ('pending_payment', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid', 'paid', 'refunded')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES catalog_items(id),
      item_name TEXT NOT NULL,
      item_type TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      gateway TEXT NOT NULL,
      gateway_order_id TEXT NOT NULL,
      gateway_payment_id TEXT,
      gateway_signature TEXT,
      method TEXT NOT NULL DEFAULT 'upi',
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'created' CHECK(status IN ('created', 'captured', 'failed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES users(id),
      order_id INTEGER REFERENCES orders(id),
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      owner_reply TEXT,
      owner_replied_at TEXT,
      moderation_status TEXT NOT NULL DEFAULT 'published' CHECK(moderation_status IN ('published', 'flagged', 'hidden')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, business_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id),
      sender_role TEXT NOT NULL CHECK(sender_role IN ('customer', 'owner')),
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      link_tab TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      plan_code TEXT NOT NULL CHECK(plan_code IN ('starter', 'growth', 'spotlight')),
      monthly_price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'cancelled')),
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      renews_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS advertisements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      headline TEXT NOT NULL,
      target_area TEXT NOT NULL,
      daily_budget REAL NOT NULL,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'paused', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      business_id INTEGER REFERENCES businesses(id),
      signal_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high')),
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved', 'dismissed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_businesses_category ON businesses(category_id);
    CREATE INDEX IF NOT EXISTS idx_businesses_pincode ON businesses(pincode);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_business ON orders(business_id);
    CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(business_id, customer_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const existingSettings = db.prepare('SELECT COUNT(*) as cnt FROM platform_settings').get() as { cnt: number };
  if (existingSettings.cnt === 0) {
    const defaultSettings: Array<[string, string]> = [
      ['platform_name', 'NearCraft'],
      ['support_email', 'compliance@nearcraft.in'],
      ['default_commission_rate', '8.5'],
      ['gst_rate', '5'],
      ['platform_fee', '12'],
      ['max_radius_km', '25'],
      ['plan_starter_price', '0'],
      ['plan_growth_price', '999'],
      ['plan_spotlight_price', '2499'],
      ['ad_min_daily_budget', '250'],
      ['dpdp_notice', 'NearCraft complies with the Digital Personal Data Protection Act (India). Location and contact details are processed strictly for hyperlocal fulfillment and consent-backed alerts.'],
    ];
    const stmt = db.prepare('INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)');
    for (const [k, v] of defaultSettings) {
      stmt.run(k, v);
    }
  }

  const existingCategories = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (existingCategories.cnt === 0) {
    const cats = [
      ['bakery-cafe', 'Bakery & Cafe', 'Sourdough bakeries, artisan roasters, and neighborhood patisseries', 'Coffee', 8.0, 1],
      ['fresh-grocery', 'Fresh Grocery', 'Organic produce, farm milk, cold-pressed oils, and dry staples', 'ShoppingBasket', 6.5, 2],
      ['salon-wellness', 'Salon & Wellness', 'Hair studios, spa therapy, grooming, and holistic wellness', 'Scissors', 10.0, 3],
      ['tech-repair', 'Electronics & Repair', 'Smartphone diagnostics, laptop servicing, and home tech care', 'Wrench', 9.0, 4],
      ['pet-care', 'Pet Care & Vet', 'Boutique pet grooming, nutrition, and neighborhood vet care', 'HeartHandshake', 9.5, 5],
    ] as const;

    const insCat = db.prepare(
      'INSERT INTO categories (slug, name, description, icon_name, commission_rate, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const c of cats) {
      insCat.run(...c);
    }
  }

  const existingUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (existingUsers.cnt === 0) {
    const demoPass = hashPasswordSync('DemoPass#2026');
    const insUser = db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, saved_address, area, pincode, lat, lng, consent_terms, consent_privacy, consent_marketing)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1)
    `);

    const customerRes = insUser.run(
      'Priya Nair',
      'priya@nearcraft.local',
      '+919845011223',
      demoPass,
      'customer',
      '42, 12th Main Road, HAL 2nd Stage',
      'Indiranagar',
      '560038',
      12.9716,
      77.6412
    );
    const customerId = Number(customerRes.lastInsertRowid);

    const owner1Res = insUser.run(
      'Aarav Kulkarni',
      'aarav@nearcraft.local',
      '+919845099881',
      demoPass,
      'owner',
      '100 Feet Road, Indiranagar',
      'Indiranagar',
      '560038',
      12.9784,
      77.6408
    );
    const owner1Id = Number(owner1Res.lastInsertRowid);

    const owner2Res = insUser.run(
      'Meera Deshmukh',
      'meera@nearcraft.local',
      '+919880044552',
      demoPass,
      'owner',
      '80 Feet Road, 4th Block',
      'Koramangala',
      '560034',
      12.9352,
      77.6245
    );
    const owner2Id = Number(owner2Res.lastInsertRowid);

    const insBiz = db.prepare(`
      INSERT INTO businesses (
        owner_id, category_id, name, tagline, description, phone, email,
        address, area, city, pincode, lat, lng, cover_image, gallery_json,
        opening_hours, is_open, supports_delivery, supports_booking,
        verification_status, registration_doc, subscription_tier, is_featured,
        avg_rating, review_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'verified', ?, ?, ?, ?, ?)
    `);

    const biz1Id = Number(
      insBiz.run(
        owner1Id,
        1,
        'The Bread Counter & Roastery',
        'Naturally leavened sourdough, croissants & Chikmagalur pour-overs',
        'Neighborhood micro-bakery baking 36-hour fermented country loaves and laminated pastries every morning at 7 AM, paired with single-estate filter coffee.',
        '+91 80 4123 9011',
        'hello@breadcounter.in',
        '718, 12th Main Road, HAL 2nd Stage',
        'Indiranagar',
        'Bengaluru',
        '560038',
        12.9729,
        77.6419,
        '/src/assets/images/biz_artisan_bakery_1797449077174.jpg',
        JSON.stringify([
          '/src/assets/images/biz_artisan_bakery_1797449077174.jpg',
          '/src/assets/images/hero_hyperlocal_market_1797449076120.jpg',
        ]),
        '07:00 AM - 08:30 PM',
        1,
        0,
        'FSSAI-29AADCB4512N1Z9',
        'spotlight',
        1,
        4.9,
        2
      ).lastInsertRowid
    );

    const biz2Id = Number(
      insBiz.run(
        owner2Id,
        2,
        'The Daily Harvest Apothecary',
        'Zero-plastic organic produce, heirloom grains & spice pantry',
        'Direct-from-farm seasonal greens, cold-pressed sesame and groundnut oils, and whole single-origin spices measured to order in reusable glass jars.',
        '+91 80 4190 3310',
        'care@dailyharvest.in',
        '142, 4th Block, 80 Feet Road',
        'Koramangala',
        'Bengaluru',
        '560034',
        12.9369,
        77.6271,
        '/src/assets/images/biz_organic_grocer_1797449078655.jpg',
        JSON.stringify(['/src/assets/images/biz_organic_grocer_1797449078655.jpg']),
        '07:30 AM - 09:30 PM',
        1,
        0,
        'GSTIN-29AABCU9603R1ZM',
        'growth',
        1,
        4.8,
        1
      ).lastInsertRowid
    );

    const biz3Id = Number(
      insBiz.run(
        owner1Id,
        3,
        'Elara Botanical Hair & Wellness',
        'Precision haircuts, scalp rituals & ammonia-free botanical color',
        'Quiet sunlit studio in Indiranagar specializing in low-tox hair care, architectural cuts, and restorative aromatherapy head massages by appointment.',
        '+91 80 4892 1104',
        'bookings@elarastudio.in',
        '29, CMH Road, Indira Nagar 1st Stage',
        'Indiranagar',
        'Bengaluru',
        '560038',
        12.9781,
        77.6442,
        '/src/assets/images/biz_home_wellness_1797449077008.jpg',
        JSON.stringify(['/src/assets/images/biz_home_wellness_1797449077008.jpg']),
        '10:00 AM - 08:00 PM',
        0,
        1,
        'UDYAM-KR-03-0041928',
        'growth',
        0,
        4.9,
        1
      ).lastInsertRowid
    );

    const biz4Id = Number(
      insBiz.run(
        owner2Id,
        4,
        'CircuitBench Precision Repair',
        'Same-day MacBook, smartphone & micro-soldering diagnostics',
        'ESD-safe neighborhood repair lab handling genuine battery replacements, logic-board diagnostics, screen calibration, and thermal repasting while you wait.',
        '+91 80 4418 7732',
        'bench@circuitbench.in',
        '88, 27th Main Road, Sector 1',
        'HSR Layout',
        'Bengaluru',
        '560102',
        12.9121,
        77.6446,
        '/src/assets/images/biz_tech_repair_1797449079871.jpg',
        JSON.stringify(['/src/assets/images/biz_tech_repair_1797449079871.jpg']),
        '10:00 AM - 08:30 PM',
        1,
        1,
        'GSTIN-29AAFCC7812D1Z4',
        'starter',
        0,
        4.7,
        1
      ).lastInsertRowid
    );

    const biz5Id = Number(
      insBiz.run(
        owner1Id,
        5,
        'Paw & Petal Grooming Studio',
        'Gentle breed-specific grooming, oatmeal baths & paw care',
        'Calm, cage-free neighborhood grooming studio using hypoallergenic botanical shampoos and warm air drying for dogs and cats.',
        '+91 80 4722 6180',
        'care@pawandpetal.in',
        '19, 11th Main Road, 4th Block',
        'Jayanagar',
        'Bengaluru',
        '560011',
        12.9255,
        77.5838,
        '/src/assets/images/biz_pet_grooming_1797449078015.jpg',
        JSON.stringify(['/src/assets/images/biz_pet_grooming_1797449078015.jpg']),
        '09:30 AM - 07:30 PM',
        0,
        1,
        'AWBI-KA-2025-8812',
        'spotlight',
        1,
        5.0,
        1
      ).lastInsertRowid
    );

    const insItem = db.prepare(`
      INSERT INTO catalog_items (business_id, item_type, name, description, price, original_price, unit_or_duration, stock_qty, is_available, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const item1Id = Number(
      insItem.run(
        biz1Id,
        'product',
        'Country Seeded Sourdough Loaf',
        '750g crusty stone-milled whole wheat & sesame sourdough loaf.',
        340,
        380,
        '750g loaf',
        18,
        '/src/assets/images/biz_artisan_bakery_1797449077174.jpg'
      ).lastInsertRowid
    );
    insItem.run(biz1Id, 'product', 'Cultured Butter Croissants (Box of 4)', 'Flaky French-butter croissants baked fresh at 7 AM.', 520, 580, 'Box of 4', 12, null);
    insItem.run(biz1Id, 'product', 'Chikmagalur Pour-Over Roast (250g)', 'Medium-light roast whole beans with cacao and bergamot notes.', 490, null, '250g bag', 30, null);

    insItem.run(biz2Id, 'product', 'Heirloom Tomato & Greens Crate', '2kg farm-harvested organic tomatoes, kale, and baby spinach.', 390, 440, '2kg crate', 20, '/src/assets/images/biz_organic_grocer_1797449078655.jpg');
    insItem.run(biz2Id, 'product', 'Cold-Pressed Groundnut Oil (1L)', 'Wood-pressed unrefined peanut oil in returnable glass bottle.', 460, null, '1L bottle', 25, null);
    insItem.run(biz2Id, 'product', 'Malabar Whole Spice Apothecary Set', 'Tellicherry pepper, green cardamom, and Ceylon cinnamon.', 620, 690, '3-jar set', 14, null);

    insItem.run(biz3Id, 'service', 'Signature Haircut & Botanical Wash', 'Consultation, precision cut, rosemary scalp massage, and blow-dry.', 1200, 1400, '60 mins', 8, '/src/assets/images/biz_home_wellness_1797449077008.jpg');
    insItem.run(biz3Id, 'service', 'Restorative Scalp Detox Ritual', 'Steam infusion, clay exfoliation, and cold-pressed argan mask.', 1650, null, '75 mins', 5, null);

    insItem.run(biz4Id, 'service', 'Smartphone Screen & Calibration', 'OEM-grade display swap with TrueTone and water-seal restoration.', 3499, 3999, '90 mins', 10, '/src/assets/images/biz_tech_repair_1797449079871.jpg');
    insItem.run(biz4Id, 'service', 'Laptop Thermal Repaste & Deep Clean', 'Ultrasonic fan cleaning and high-conductivity thermal paste.', 1499, null, '60 mins', 6, null);

    insItem.run(biz5Id, 'service', 'Full Breed Bath, Trim & Paw Balm', 'Oatmeal soak, ear care, nail buffing, and scissor styling.', 1550, 1800, '90 mins', 6, '/src/assets/images/biz_pet_grooming_1797449078015.jpg');
    insItem.run(biz5Id, 'product', 'Organic Salmon & Oat Training Treats', 'Small-batch dehydrated treats for sensitive coats.', 380, null, '200g pouch', 22, null);

    const insCoupon = db.prepare(`
      INSERT INTO coupons (business_id, code, title, discount_type, discount_value, min_order_amount, max_discount, expires_at, usage_limit, used_count, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, '2027-12-31', 200, 4, 1)
    `);
    insCoupon.run(biz1Id, 'LOCAL15', '15% off morning bakery orders above ₹400', 'percent', 15, 400, 150);
    insCoupon.run(biz2Id, 'FRESH100', 'Flat ₹100 off organic farm crates above ₹600', 'flat', 100, 600, 100);
    insCoupon.run(biz3Id, 'GLOW20', '20% off first salon booking', 'percent', 20, 1000, 400);
    insCoupon.run(biz5Id, 'PAWCARE', 'Flat ₹200 off full grooming session', 'flat', 200, 1200, 200);

    // Seed 2 historical orders so Analytics & Order History have real grounded data
    const insOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_id, business_id, order_type, fulfillment_mode,
        delivery_address, delivery_pincode, subtotal, discount_amount, coupon_code,
        platform_fee, gst_amount, total_amount, commission_rate, commission_amount,
        owner_payout, status, payment_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', datetime('now', ?))
    `);

    const ord1Id = Number(
      insOrder.run(
        'NC-2026-1041',
        customerId,
        biz1Id,
        'product_order',
        'delivery',
        '42, 12th Main Road, HAL 2nd Stage',
        '560038',
        860,
        129,
        'LOCAL15',
        12,
        36.55,
        779.55,
        8.0,
        68.8,
        791.2,
        'completed',
        '-2 days'
      ).lastInsertRowid
    );

    db.prepare(
      'INSERT INTO order_items (order_id, item_id, item_name, item_type, unit_price, quantity, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(ord1Id, item1Id, 'Country Seeded Sourdough Loaf', 'product', 340, 1, 340);

    db.prepare(
      'INSERT INTO payments (order_id, gateway, gateway_order_id, gateway_payment_id, gateway_signature, method, amount, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(ord1Id, 'sandbox_razorpay', 'order_seed_1041', 'pay_seed_1041', 'verified_seed', 'upi', 779.55, 'captured');

    const insReview = db.prepare(`
      INSERT INTO reviews (business_id, customer_id, order_id, rating, comment, owner_reply, owner_replied_at, moderation_status)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-1 day'), 'published')
    `);
    insReview.run(
      biz1Id,
      customerId,
      ord1Id,
      5,
      'Crusty seeded sourdough arrived still warm within 25 minutes. Best neighborhood bakery in Indiranagar.',
      'Thank you Priya! Fresh rye batches go into the deck oven every Friday morning too.'
    );
    insReview.run(biz1Id, customerId, null, 5, 'Pour-over coffee and butter croissants are consistently crisp.', null);
    insReview.run(biz2Id, customerId, null, 5, 'Heirloom tomatoes and zero-plastic spice refills are unmatched locally.', null);
    insReview.run(biz3Id, customerId, null, 5, 'Calm studio, punctual appointment, zero pushy upsells.', null);
    insReview.run(biz4Id, customerId, null, 5, 'Diagnosed and replaced my MacBook fan in 75 minutes.', null);
    insReview.run(biz5Id, customerId, null, 5, 'Our golden retriever walked right in happily. Spotless studio.', null);

    db.prepare('INSERT INTO favorites (user_id, business_id) VALUES (?, ?)').run(customerId, biz1Id);
    db.prepare('INSERT INTO favorites (user_id, business_id) VALUES (?, ?)').run(customerId, biz2Id);

    db.prepare(`
      INSERT INTO subscriptions (business_id, plan_code, monthly_price, status, renews_at)
      VALUES (?, 'spotlight', 2499, 'active', datetime('now', '+28 days')),
             (?, 'growth', 999, 'active', datetime('now', '+24 days')),
             (?, 'spotlight', 2499, 'active', datetime('now', '+26 days'))
    `).run(biz1Id, biz2Id, biz5Id);

    db.prepare(`
      INSERT INTO advertisements (business_id, headline, target_area, daily_budget, impressions, clicks, status)
      VALUES (?, 'Fresh 7 AM Sourdough & Coffee Bundles — 15% Off Indiranagar Delivery', 'Indiranagar · 560038', 450, 1840, 142, 'active'),
             (?, 'Weekend Farm Harvest Box · Harvested 4 Hours Before Delivery', 'Koramangala · 560034', 350, 1290, 96, 'active')
    `).run(biz1Id, biz2Id);

    db.prepare(`
      INSERT INTO messages (business_id, customer_id, sender_id, sender_role, body, created_at)
      VALUES (?, ?, ?, 'customer', 'Hi! Can you slice the country sourdough loaf before dispatch?', datetime('now', '-1 day')),
             (?, ?, ?, 'owner', 'Of course! We will slice it thick and pack it in breathable kraft paper.', datetime('now', '-23 hours'))
    `).run(biz1Id, customerId, customerId, biz1Id, customerId, owner1Id);

    db.prepare(`
      INSERT INTO notifications (user_id, title, body, category, link_tab)
      VALUES (?, 'Order Delivered', 'Your order NC-2026-1041 from The Bread Counter & Roastery was delivered.', 'order', 'orders'),
             (?, 'New Reply from Owner', 'Aarav Kulkarni replied to your review on The Bread Counter & Roastery.', 'review', 'discover'),
             (?, 'Spotlight Plan Active', 'Your Spotlight listing is now prioritized across Indiranagar searches.', 'subscription', 'owner')
    `).run(customerId, customerId, owner1Id);
  }
}

export async function createDatabaseBackup(): Promise<{
  filename: string;
  path: string;
  sizeBytes: number;
  createdAt: string;
}> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `nearcraft-backup-${stamp}.db`;
  const targetPath = path.join(BACKUP_DIR, filename);
  await db.backup(targetPath);
  const stat = fs.statSync(targetPath);
  return {
    filename,
    path: targetPath,
    sizeBytes: stat.size,
    createdAt: new Date().toISOString(),
  };
}

export function listBackups(): Array<{ filename: string; sizeBytes: number; createdAt: string }> {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.db'))
    .map((filename) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, filename));
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

require("dotenv").config();
// Cloudinary & Database Services Active
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const createError = require("http-errors");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const adminProductRoute = require("./routes/admin/product");
const adminAuthRoute = require("./routes/admin/auth");
const adminDashboardRoute = require("./routes/admin/dashboard");
const adminOrderRoute = require("./routes/admin/order");
const userProductRoute = require("./routes/user/product");
const adminPromoRoute = require("./routes/admin/promo");
const userPromoRoutes = require("./routes/user/promo");
const siteRoutes = require('./routes/admin/siteContent');
const productRoutes=require('./routes/admin/productData');
const userReturnRoutes = require("./routes/user/return");
const customizeRoutes = require("./routes/user/customize");
const userCheckoutRoutes = require('./routes/user/checkout')
const adminCustomizeRoutes = require('./routes/admin/customize')
const adminCustomizeOrdersRoute = require('./routes/admin/customizeOrders');
const adminInventoryRoutes = require('./routes/admin/inventory')
const adminAuth = require('./middlewares/adminAuth');
const adminUsersRoute = require("./routes/admin/adminUsers");
const adminWhatsAppRoute = require("./routes/admin/whatsapp");
const adminReturnRoute = require("./routes/admin/return");
const adminReviewRoute = require("./routes/admin/review");
const userReviewRoute = require("./routes/user/review");
const googleAuthRoute = require("./routes/auth/googleAuth");
const notificationRoute = require("./routes/user/notification");
const seoRoute = require("./routes/seo/sitemap");
const app = express();
const PORT = process.env.PORT || 5000;
const path = require('path');

const allowedStaticOrigins = process.env.CORS_ORIGINS 
  ? process.env.CORS_ORIGINS.split(",").map(s => s.trim()) 
  : [
      "https://hummingtone.com",
      "https://www.hummingtone.com",
      "http://localhost:5173",
      "http://localhost:5174",
      "http://localhost:5175"
    ];

if (process.env.CLIENT_URL && !allowedStaticOrigins.includes(process.env.CLIENT_URL)) {
  allowedStaticOrigins.push(process.env.CLIENT_URL);
}

app.use(cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      
      // Check static list
      if (allowedStaticOrigins.includes(origin)) {
        return callback(null, true);
      }
      
      // Allow all Vercel preview/production deployments for hummingtone
      if (origin.endsWith('.vercel.app') || origin.includes('hummingtone.com')) {
        return callback(null, true);
      }
      
      return callback(null, true); // Permissive CORS for cross-origin storefront
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

app.disable('x-powered-by');

// Security HTTP headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// In-memory rate limiter for brute-force protection
const rateLimitStore = new Map();
const rateLimiter = (windowMs, maxRequests) => (req, res, next) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const key = `${req.baseUrl || ''}${req.path}-${ip}`;

  const entry = rateLimitStore.get(key) || { count: 0, resetTime: now + windowMs };
  if (now > entry.resetTime) {
    entry.count = 0;
    entry.resetTime = now + windowMs;
  }

  entry.count += 1;
  rateLimitStore.set(key, entry);

  // Periodic cleanup
  if (rateLimitStore.size > 10000) {
    rateLimitStore.forEach((val, k) => {
      if (now > val.resetTime) rateLimitStore.delete(k);
    });
  }

  if (entry.count > maxRequests) {
    return res.status(429).json({
      success: false,
      message: 'Too many requests. Please slow down and try again.',
    });
  }
  next();
};

// Admin & Auth rate limits
app.use('/admin/auth/login', rateLimiter(60 * 1000, 10));
app.use('/api/auth/google', rateLimiter(60 * 1000, 30));

// User Panel Security Rate Limiters
app.use('/user/create_order', rateLimiter(15 * 60 * 1000, 25)); // Max 25 order submissions per 15 min
app.use('/user/cancel_order', rateLimiter(15 * 60 * 1000, 25)); // Max 25 cancellation attempts per 15 min
app.use('/user/track_order', rateLimiter(60 * 1000, 30));      // Max 30 tracking checks per min
app.use('/user/validate_promo', rateLimiter(5 * 60 * 1000, 30)); // Max 30 promo attempts per 5 min
app.use('/api/user/validate_promo', rateLimiter(5 * 60 * 1000, 30));
app.use('/customize/upload-user-design', rateLimiter(10 * 60 * 1000, 20)); // Max 20 uploads per 10 min
app.use('/user/customize/upload-user-design', rateLimiter(10 * 60 * 1000, 20));
app.use('/user/return_request', rateLimiter(15 * 60 * 1000, 15)); // Max 15 returns per 15 min
app.use('/user/products/:id/reviews', rateLimiter(10 * 60 * 1000, 15)); // Max 15 reviews per 10 min

app.use(morgan('dev'));
app.use(cookieParser());
app.use(
  bodyParser.json({
    limit: "50mb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    }
  })
);
app.use(bodyParser.urlencoded({ limit: "50mb", extended: true }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  setHeaders: (res, path) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    res.set('Cache-Control', 'public, max-age=86400');
  }
}));

// Admin Auth Middleware Protection for /admin routes
app.use('/admin', (req, res, next) => {
  if (req.path === '/auth/login') {
    return next(); // Skip auth for login
  }
  // Allow OPTIONS preflight through
  if (req.method === 'OPTIONS') {
    return next();
  }
  adminAuth(req, res, next);
});

// Health check endpoint for dynamic auto-discovery
app.get("/health", (req, res) => res.status(200).json({ status: "ok", service: "humming-tone-api", timestamp: Date.now() }));

// Prevent indexing of transactional/admin/API JSON endpoints
app.use(["/admin", "/api", "/user/cart", "/user/create_order", "/user/cancel_order", "/user/my_orders", "/user/track_order"], (_req, res, next) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});

// Public SEO endpoints (robots.txt, sitemap.xml, optional IndexNow verification)
app.use("/", seoRoute);

// Admin routes
app.use("/", adminProductRoute);
app.use("/", adminOrderRoute);
app.use("/admin", adminOrderRoute);
app.use("/", adminDashboardRoute);
app.use("/", adminAuthRoute);
app.use("/", adminReturnRoute);
app.use("/", adminReviewRoute);
app.use("/api/orders", adminOrderRoute);
app.use('/', adminInventoryRoutes);
app.use('/api', adminCustomizeRoutes);
app.use("/admin", adminCustomizeOrdersRoute);
app.use("/api/admin", adminCustomizeOrdersRoute);
app.use("/api/customize-orders", adminCustomizeOrdersRoute);
app.use("/api/orders/customize", adminCustomizeOrdersRoute);
app.use("/api", adminCustomizeOrdersRoute);
app.use("/", adminCustomizeOrdersRoute);
app.use("/", adminPromoRoute);
app.use('/api/products', adminAuth, productRoutes);
app.use("/", adminUsersRoute);
app.use("/api", adminWhatsAppRoute);

// Site content routes (Public GET for storefront, admin updates)
app.use('/api/site-content', siteRoutes);

// User routes
app.use("/", userProductRoute);
app.use("/", userPromoRoutes);
app.use("/", userReturnRoutes);
app.use("/", customizeRoutes);
app.use("/", userCheckoutRoutes);
app.use("/", userReviewRoute);
app.use("/", googleAuthRoute);
app.use("/", notificationRoute);

// Public Site Assets Endpoint (Cloudinary asset catalog from TiDB)
app.get("/api/assets", (req, res) => {
  const pool = require("./config/db");
  pool.query("SELECT asset_key, category, file_name, file_type, cloudinary_url FROM site_assets", (err, results) => {
    if (err) {
      console.error("Error fetching site assets:", err);
      return res.status(500).json({ error: "Failed to fetch site assets" });
    }
    const assetMap = {};
    results.forEach(item => {
      assetMap[item.asset_key] = item.cloudinary_url;
    });
    res.status(200).json({ success: true, assets: results, assetMap });
  });
});

// Safe Health Check & Keep-Alive endpoints (for UptimeRobot, cron jobs, and Render)
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", uptime: process.uptime(), timestamp: Date.now() });
});

app.get("/ping", (req, res) => {
  res.status(200).send("pong");
});

app.get("/", (req, res) => {
  res.status(200).json({ status: "ok", message: "Humming Tone API Server is Running", timestamp: Date.now() });
});

// 404 handler
app.use((req, res, next) => {
    next(createError.NotFound("api not found"));
});

// Error handler
app.use((error, req, res, next) => {
    console.error('Error:', error);
    res.status(error.status || 500);
    res.send({
        error: {
            status: error.status || 500,
            message: error.message || 'An internal server error occurred.'
        }
    });
});

app.listen(PORT, '0.0.0.0', () => console.log(`Server runs on http://localhost:${PORT} (0.0.0.0:${PORT})`));
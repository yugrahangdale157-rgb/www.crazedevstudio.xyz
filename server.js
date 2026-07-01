// ============================================
// CrazeDev Studio - Main Server
// ============================================
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ────────────────────────────
app.use(cors({
  origin: ['https://crazedevstudio.xyz', 'http://localhost:3000', 'http://127.0.0.1:5500'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/admin', express.static(path.join(__dirname, 'admin')));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: { success: false, message: 'Too many requests, please try again later.' }
});
app.use('/api/', apiLimiter);

// Strict limiter for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many login attempts, please wait 15 minutes.' }
});

// ─── Routes ────────────────────────────────
const authRoutes = require('./api/auth');
const projectRoutes = require('./api/projects');
const productRoutes = require('./api/products');
const adminRoutes = require('./api/admin');
const notifRoutes = require('./api/notifications');

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/products', productRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notifRoutes);

// ─── Health Check ──────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'CrazeDev Studio API is running!', time: new Date() });
});

// ─── Serve Frontend ────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin*', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin', 'index.html'));
});

// ─── 404 Handler ───────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ─── Error Handler ─────────────────────────
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ─── Start Server ──────────────────────────
app.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════╗
  ║   CrazeDev Studio Server          ║
  ║   Running on port ${PORT}           ║
  ║   http://localhost:${PORT}          ║
  ╚═══════════════════════════════════╝
  `);
});

module.exports = app;

// api/products.js - Products Management
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireAdmin, requireDev } = require('../config/auth.middleware');

// ─── GET /api/products ─────────────────────
// Public - Get active products
router.get('/', async (req, res) => {
  try {
    const [products] = await db.query(
      'SELECT * FROM cd_products WHERE is_active = 1 ORDER BY is_featured DESC, order_index ASC, created_at DESC'
    );

    // Parse JSON features
    const parsed = products.map(p => ({
      ...p,
      features: p.features ? JSON.parse(p.features) : []
    }));

    res.json({ success: true, products: parsed });
  } catch (err) {
    console.error('Get products error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch products' });
  }
});

// ─── GET /api/products/all ─────────────────
// Admin - Get all products including inactive
router.get('/all', verifyToken, requireDev, async (req, res) => {
  try {
    const [products] = await db.query(
      'SELECT p.*, u.name as creator_name FROM cd_products p LEFT JOIN cd_users u ON p.created_by = u.id ORDER BY p.order_index ASC, p.created_at DESC'
    );

    const parsed = products.map(p => ({
      ...p,
      features: p.features ? JSON.parse(p.features) : []
    }));

    res.json({ success: true, products: parsed });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch products' });
  }
});

// ─── POST /api/products ────────────────────
// Admin/Dev - Create product
router.post('/', verifyToken, requireDev, async (req, res) => {
  try {
    const { title, description, short_desc, price, price_type, category, features, badge, badge_color, icon, is_featured, order_index } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, message: 'Product title is required' });
    }

    const [result] = await db.query(
      `INSERT INTO cd_products 
       (title, description, short_desc, price, price_type, category, features, badge, badge_color, icon, is_featured, order_index, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        description || null,
        short_desc || null,
        price || 0,
        price_type || 'contact',
        category || null,
        features ? JSON.stringify(features) : null,
        badge || null,
        badge_color || 'blue',
        icon || '🚀',
        is_featured ? 1 : 0,
        order_index || 0,
        req.user.id
      ]
    );

    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id) VALUES (?, ?, ?, ?)',
      [req.user.id, 'Created product', 'product', result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Product created successfully!',
      productId: result.insertId
    });

  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ success: false, message: 'Failed to create product' });
  }
});

// ─── PUT /api/products/:id ─────────────────
router.put('/:id', verifyToken, requireDev, async (req, res) => {
  try {
    const { title, description, short_desc, price, price_type, category, features, badge, badge_color, icon, is_active, is_featured, order_index } = req.body;

    const [existing] = await db.query('SELECT id FROM cd_products WHERE id = ?', [req.params.id]);
    if (!existing.length) return res.status(404).json({ success: false, message: 'Product not found' });

    await db.query(
      `UPDATE cd_products SET 
       title = ?, description = ?, short_desc = ?, price = ?, price_type = ?, 
       category = ?, features = ?, badge = ?, badge_color = ?, icon = ?,
       is_active = ?, is_featured = ?, order_index = ?
       WHERE id = ?`,
      [
        title, description, short_desc, price || 0, price_type || 'contact',
        category, features ? JSON.stringify(features) : null,
        badge, badge_color || 'blue', icon || '🚀',
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
        is_featured ? 1 : 0, order_index || 0,
        req.params.id
      ]
    );

    res.json({ success: true, message: 'Product updated successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update product' });
  }
});

// ─── DELETE /api/products/:id ──────────────
router.delete('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const [existing] = await db.query('SELECT id FROM cd_products WHERE id = ?', [req.params.id]);
    if (!existing.length) return res.status(404).json({ success: false, message: 'Product not found' });

    await db.query('DELETE FROM cd_products WHERE id = ?', [req.params.id]);

    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id) VALUES (?, ?, ?, ?)',
      [req.user.id, 'Deleted product', 'product', req.params.id]
    );

    res.json({ success: true, message: 'Product deleted successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete product' });
  }
});

module.exports = router;

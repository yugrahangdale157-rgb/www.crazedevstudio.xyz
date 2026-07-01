// api/admin.js - Admin Management Routes
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { verifyToken, requireAdmin, requireDev } = require('../config/auth.middleware');

// All admin routes require authentication
router.use(verifyToken);

// ─── GET /api/admin/stats ──────────────────
router.get('/stats', requireDev, async (req, res) => {
  try {
    const [[users]] = await db.query('SELECT COUNT(*) as total, SUM(is_banned) as banned FROM cd_users');
    const [[projects]] = await db.query(`
      SELECT COUNT(*) as total,
        SUM(status='pending') as pending,
        SUM(status='in_progress') as in_progress,
        SUM(status='completed') as completed
      FROM cd_projects
    `);
    const [[products]] = await db.query('SELECT COUNT(*) as total, SUM(is_active) as active FROM cd_products');

    res.json({
      success: true,
      stats: { users, projects, products }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get stats' });
  }
});

// ─── GET /api/admin/users ──────────────────
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role } = req.query;
    const offset = (page - 1) * limit;

    let query = 'SELECT id, name, email, role, is_banned, ban_reason, created_at FROM cd_users WHERE 1=1';
    const params = [];

    if (search) {
      query += ' AND (name LIKE ? OR email LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    if (role) {
      query += ' AND role = ?';
      params.push(role);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [users] = await db.query(query, params);

    let countQuery = 'SELECT COUNT(*) as total FROM cd_users WHERE 1=1';
    const countParams = [];
    if (search) { countQuery += ' AND (name LIKE ? OR email LIKE ?)'; countParams.push(`%${search}%`, `%${search}%`); }
    if (role) { countQuery += ' AND role = ?'; countParams.push(role); }
    const [[count]] = await db.query(countQuery, countParams);

    res.json({
      success: true,
      users,
      pagination: { total: count.total, page: parseInt(page), limit: parseInt(limit) }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
});

// ─── PUT /api/admin/users/:id/ban ──────────
router.put('/users/:id/ban', requireAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    const targetId = req.params.id;

    if (parseInt(targetId) === req.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot ban yourself' });
    }

    const [users] = await db.query('SELECT role FROM cd_users WHERE id = ?', [targetId]);
    if (!users.length) return res.status(404).json({ success: false, message: 'User not found' });
    if (users[0].role === 'admin') return res.status(403).json({ success: false, message: 'Cannot ban another admin' });

    await db.query('UPDATE cd_users SET is_banned = 1, ban_reason = ? WHERE id = ?', [reason || 'Banned by admin', targetId]);

    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'Banned user', 'user', targetId, reason]
    );

    res.json({ success: true, message: 'User banned successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to ban user' });
  }
});

// ─── PUT /api/admin/users/:id/unban ────────
router.put('/users/:id/unban', requireAdmin, async (req, res) => {
  try {
    await db.query('UPDATE cd_users SET is_banned = 0, ban_reason = NULL WHERE id = ?', [req.params.id]);
    
    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id) VALUES (?, ?, ?, ?)',
      [req.user.id, 'Unbanned user', 'user', req.params.id]
    );

    res.json({ success: true, message: 'User unbanned successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to unban user' });
  }
});

// ─── PUT /api/admin/users/:id/role ─────────
router.put('/users/:id/role', requireAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    const validRoles = ['user', 'dev', 'admin'];

    if (!validRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role' });
    }

    const [users] = await db.query('SELECT id FROM cd_users WHERE id = ?', [req.params.id]);
    if (!users.length) return res.status(404).json({ success: false, message: 'User not found' });

    await db.query('UPDATE cd_users SET role = ? WHERE id = ?', [role, req.params.id]);

    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, `Changed user role to ${role}`, 'user', req.params.id, null]
    );

    res.json({ success: true, message: `User role updated to ${role}!` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update role' });
  }
});

// ─── DELETE /api/admin/users/:id ───────────
router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete yourself' });
    }

    const [users] = await db.query('SELECT role FROM cd_users WHERE id = ?', [req.params.id]);
    if (!users.length) return res.status(404).json({ success: false, message: 'User not found' });
    if (users[0].role === 'admin') return res.status(403).json({ success: false, message: 'Cannot delete admin' });

    await db.query('DELETE FROM cd_users WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'User deleted successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete user' });
  }
});

// ─── PUT /api/admin/credentials ────────────
// Admin update own email/password
router.put('/credentials', requireAdmin, async (req, res) => {
  try {
    const { email, password, currentPassword } = req.body;

    const [users] = await db.query('SELECT password FROM cd_users WHERE id = ?', [req.user.id]);
    const isMatch = await bcrypt.compare(currentPassword, users[0].password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Current password incorrect' });

    if (email) {
      const [existing] = await db.query('SELECT id FROM cd_users WHERE email = ? AND id != ?', [email, req.user.id]);
      if (existing.length) return res.status(409).json({ success: false, message: 'Email already in use' });
      await db.query('UPDATE cd_users SET email = ? WHERE id = ?', [email, req.user.id]);
    }

    if (password) {
      if (password.length < 8) return res.status(400).json({ success: false, message: 'Password too short' });
      const hashed = await bcrypt.hash(password, 12);
      await db.query('UPDATE cd_users SET password = ? WHERE id = ?', [hashed, req.user.id]);
    }

    res.json({ success: true, message: 'Credentials updated successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update credentials' });
  }
});

// ─── GET /api/admin/logs ───────────────────
router.get('/logs', requireAdmin, async (req, res) => {
  try {
    const [logs] = await db.query(
      `SELECT l.*, u.name as admin_name 
       FROM cd_admin_logs l 
       LEFT JOIN cd_users u ON l.admin_id = u.id 
       ORDER BY l.created_at DESC LIMIT 100`
    );
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch logs' });
  }
});

module.exports = router;

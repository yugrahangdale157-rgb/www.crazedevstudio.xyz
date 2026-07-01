// api/notifications.js - Notifications Routes
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireAdmin } = require('../config/auth.middleware');

// ─── GET /api/notifications ────────────────
// Get notifications for logged-in user
router.get('/', verifyToken, async (req, res) => {
  try {
    const [notifs] = await db.query(
      `SELECT * FROM cd_notifications 
       WHERE (user_id = ? OR is_global = 1) 
       ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    const [[unread]] = await db.query(
      `SELECT COUNT(*) as count FROM cd_notifications 
       WHERE (user_id = ? OR is_global = 1) AND is_read = 0`,
      [req.user.id]
    );
    res.json({ success: true, notifications: notifs, unread: unread.count });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
  }
});

// ─── PUT /api/notifications/read-all ───────
router.put('/read-all', verifyToken, async (req, res) => {
  try {
    await db.query(
      'UPDATE cd_notifications SET is_read = 1 WHERE user_id = ? OR is_global = 1',
      [req.user.id]
    );
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update notifications' });
  }
});

// ─── POST /api/notifications/send ──────────
// Admin - Send notification to user or all
router.post('/send', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { user_id, title, message, type, is_global } = req.body;

    if (!title || !message) {
      return res.status(400).json({ success: false, message: 'Title and message required' });
    }

    if (is_global) {
      // Send to all users
      const [users] = await db.query('SELECT id FROM cd_users WHERE is_banned = 0');
      for (const user of users) {
        await db.query(
          'INSERT INTO cd_notifications (user_id, title, message, type, is_global) VALUES (?, ?, ?, ?, 1)',
          [user.id, title, message, type || 'info']
        );
      }
      return res.json({ success: true, message: `Notification sent to ${users.length} users!` });
    }

    if (!user_id) {
      return res.status(400).json({ success: false, message: 'user_id required for targeted notification' });
    }

    await db.query(
      'INSERT INTO cd_notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
      [user_id, title, message, type || 'info']
    );

    res.json({ success: true, message: 'Notification sent!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to send notification' });
  }
});

// ─── DELETE /api/notifications/:id ─────────
router.delete('/:id', verifyToken, async (req, res) => {
  try {
    await db.query(
      'DELETE FROM cd_notifications WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete notification' });
  }
});

module.exports = router;

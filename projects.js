// api/projects.js - Project Submissions
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireAdmin, requireDev } = require('../config/auth.middleware');

// Generate ticket ID
const generateTicketId = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = 'CD-';
  for (let i = 0; i < 8; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
};

// ─── POST /api/projects/submit ─────────────
// Public - Submit project brief
router.post('/submit', async (req, res) => {
  try {
    const { full_name, email, service_required, budget_range, discord_username, project_details } = req.body;

    if (!full_name || !email || !service_required || !project_details) {
      return res.status(400).json({ success: false, message: 'Please fill all required fields' });
    }

    if (project_details.length < 20) {
      return res.status(400).json({ success: false, message: 'Project details must be at least 20 characters' });
    }

    // Get auth token if logged in
    let userId = null;
    const authHeader = req.headers['authorization'];
    if (authHeader) {
      try {
        const jwt = require('jsonwebtoken');
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        userId = decoded.userId;
      } catch (e) {}
    }

    // Generate unique ticket ID
    let ticketId;
    let isUnique = false;
    while (!isUnique) {
      ticketId = generateTicketId();
      const [existing] = await db.query('SELECT id FROM cd_projects WHERE ticket_id = ?', [ticketId]);
      if (!existing.length) isUnique = true;
    }

    const [result] = await db.query(
      `INSERT INTO cd_projects 
       (ticket_id, user_id, full_name, email, discord_username, service_required, budget_range, project_details) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [ticketId, userId, full_name.trim(), email.toLowerCase().trim(), 
       discord_username || null, service_required, budget_range || null, project_details.trim()]
    );

    // Create notification for admin
    await db.query(
      `INSERT INTO cd_notifications (user_id, title, message, type, is_global) 
       SELECT id, ?, ?, 'info', 0 FROM cd_users WHERE role = 'admin'`,
      [`New Project: ${ticketId}`, `${full_name} submitted a project for ${service_required}`]
    );

    res.status(201).json({
      success: true,
      message: 'Project brief submitted successfully! We will contact you within 24 hours.',
      ticket_id: ticketId
    });

  } catch (err) {
    console.error('Project submit error:', err);
    res.status(500).json({ success: false, message: 'Failed to submit project. Please try again.' });
  }
});

// ─── GET /api/projects ─────────────────────
// Admin/Dev - Get all projects
router.get('/', verifyToken, requireDev, async (req, res) => {
  try {
    const { status, page = 1, limit = 20, search } = req.query;
    const offset = (page - 1) * limit;

    let query = `SELECT p.*, u.name as assigned_name 
                 FROM cd_projects p 
                 LEFT JOIN cd_users u ON p.assigned_to = u.id 
                 WHERE 1=1`;
    const params = [];

    if (status) {
      query += ' AND p.status = ?';
      params.push(status);
    }

    if (search) {
      query += ' AND (p.full_name LIKE ? OR p.email LIKE ? OR p.ticket_id LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    query += ' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const [projects] = await db.query(query, params);

    // Count total
    let countQuery = 'SELECT COUNT(*) as total FROM cd_projects WHERE 1=1';
    const countParams = [];
    if (status) { countQuery += ' AND status = ?'; countParams.push(status); }
    const [countResult] = await db.query(countQuery, countParams);

    res.json({
      success: true,
      projects,
      pagination: {
        total: countResult[0].total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(countResult[0].total / limit)
      }
    });

  } catch (err) {
    console.error('Get projects error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch projects' });
  }
});

// ─── GET /api/projects/stats ───────────────
router.get('/stats', verifyToken, requireDev, async (req, res) => {
  try {
    const [stats] = await db.query(`
      SELECT 
        COUNT(*) as total,
        SUM(status = 'pending') as pending,
        SUM(status = 'reviewing') as reviewing,
        SUM(status = 'in_progress') as in_progress,
        SUM(status = 'completed') as completed,
        SUM(status = 'cancelled') as cancelled,
        SUM(status = 'rejected') as rejected
      FROM cd_projects
    `);
    res.json({ success: true, stats: stats[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get stats' });
  }
});

// ─── GET /api/projects/:id ─────────────────
router.get('/:id', verifyToken, requireDev, async (req, res) => {
  try {
    const [projects] = await db.query(
      `SELECT p.*, u.name as assigned_name 
       FROM cd_projects p 
       LEFT JOIN cd_users u ON p.assigned_to = u.id 
       WHERE p.id = ?`,
      [req.params.id]
    );

    if (!projects.length) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    res.json({ success: true, project: projects[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch project' });
  }
});

// ─── PUT /api/projects/:id/status ──────────
// Admin/Dev - Update project status
router.put('/:id/status', verifyToken, requireDev, async (req, res) => {
  try {
    const { status, status_note, assigned_to, priority } = req.body;
    const validStatuses = ['pending','reviewing','in_progress','completed','cancelled','rejected'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    // Get project first
    const [projects] = await db.query('SELECT * FROM cd_projects WHERE id = ?', [req.params.id]);
    if (!projects.length) return res.status(404).json({ success: false, message: 'Project not found' });

    await db.query(
      'UPDATE cd_projects SET status = ?, status_note = ?, assigned_to = ?, priority = ? WHERE id = ?',
      [status, status_note || null, assigned_to || null, priority || 'medium', req.params.id]
    );

    // Log admin action
    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, `Updated project status to ${status}`, 'project', req.params.id, status_note]
    );

    // Notify the client if they have an account
    if (projects[0].user_id) {
      const statusMsg = {
        'reviewing': 'Your project is now under review.',
        'in_progress': 'Great news! Work has started on your project.',
        'completed': 'Your project has been completed!',
        'cancelled': 'Your project has been cancelled.',
        'rejected': 'Your project submission was rejected.'
      };

      if (statusMsg[status]) {
        await db.query(
          'INSERT INTO cd_notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)',
          [projects[0].user_id, `Project ${projects[0].ticket_id} Update`, 
           statusMsg[status] + (status_note ? ` Note: ${status_note}` : ''),
           status === 'completed' ? 'success' : status === 'rejected' || status === 'cancelled' ? 'error' : 'info']
        );
      }
    }

    res.json({ success: true, message: 'Project status updated successfully!' });

  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ success: false, message: 'Failed to update status' });
  }
});

// ─── DELETE /api/projects/:id ──────────────
router.delete('/:id', verifyToken, requireAdmin, async (req, res) => {
  try {
    const [projects] = await db.query('SELECT * FROM cd_projects WHERE id = ?', [req.params.id]);
    if (!projects.length) return res.status(404).json({ success: false, message: 'Project not found' });

    await db.query('DELETE FROM cd_projects WHERE id = ?', [req.params.id]);
    
    await db.query(
      'INSERT INTO cd_admin_logs (admin_id, action, target_type, target_id) VALUES (?, ?, ?, ?)',
      [req.user.id, 'Deleted project', 'project', req.params.id]
    );

    res.json({ success: true, message: 'Project deleted successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete project' });
  }
});

module.exports = router;

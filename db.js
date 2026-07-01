// config/db.js - Database Connection
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  database: process.env.DB_NAME || 'paneldb',
  user: process.env.DB_USER || 'paneldb',
  password: process.env.DB_PASS || 'admin123',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+00:00'
});

// Test connection
pool.getConnection()
  .then(conn => {
    console.log('✅ Database connected successfully!');
    conn.release();
  })
  .catch(err => {
    console.error('❌ Database connection failed:', err.message);
  });

module.exports = pool;

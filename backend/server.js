const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer');
const mysql = require('mysql2/promise');
const http = require('http');   // <-- Added for multi-port support

const app = express();


// Simple CORS - Allow all origins for development
app.use(cors());

// Parse JSON bodies
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Database configuration
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: 'root',
  database: 'password',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

// Email transporter configuration
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'bzonearun@gmail.com',
    pass: 'lyaa cxjm qxcf etty'
  }
});

// Verify email configuration on startup
transporter.verify(function(error, success) {
  if (error) {
    console.log('❌ Email configuration error:', error);
  } else {
    console.log('✅ Email server is ready to send messages');
  }
});

// Database connection pool
let pool;

// Initialize database connection
const initDatabase = async () => {
  try {
    pool = mysql.createPool(dbConfig);
    const connection = await pool.getConnection();
    console.log('✅ Database connected successfully');
    connection.release();
    await createTables();
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    process.exit(1);
  }
};

// Create necessary tables
const createTables = async () => {
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await pool.execute(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token VARCHAR(255) UNIQUE NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    console.log('✅ Database tables verified/created successfully');
  } catch (error) {
    console.error('❌ Error creating tables:', error);
  }
};


// Helpers
const generateResetToken = () => crypto.randomBytes(32).toString('hex');

const getTokenExpiry = () => {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + 1);
  return expiry;
};


// Email for password reset
const sendResetEmail = async (email, token) => {
  const resetLink = `http://localhost:5173/?token=${token}`;
  
  const mailOptions = {
    from: 'bzonearun@gmail.com',
    to: email,
    subject: 'Password Reset Request',
    html: `
      <h2>Password Reset Request</h2>
      <p>Click below to reset your password:</p>
      <a href="${resetLink}">Reset Password</a>
      <br/><br/>
      <p>This link expires in 1 hour.</p>
    `
  };

  await transporter.sendMail(mailOptions);
};


// ROUTES
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;

  const [users] = await pool.execute(
    'SELECT id FROM users WHERE email = ?',
    [email]
  );

  if (users.length === 0) {
    return res.json({
      success: true,
      message: 'If account exists, email sent'
    });
  }

  const user = users[0];
  const token = generateResetToken();
  const expiry = getTokenExpiry();

  await pool.execute('DELETE FROM password_resets WHERE user_id = ?', [user.id]);

  await pool.execute(
    'INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)',
    [user.id, token, expiry]
  );

  await sendResetEmail(email, token);

  res.json({ success: true, message: 'Password reset email sent' });
});


app.get('/api/verify-token/:token', async (req, res) => {
  const { token } = req.params;

  const [rows] = await pool.execute(
    `SELECT pr.expires_at, u.email FROM password_resets pr
     JOIN users u ON pr.user_id = u.id WHERE pr.token = ?`,
    [token]
  );

  if (rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Invalid token' });
  }

  const now = new Date();
  if (now > new Date(rows[0].expires_at)) {
    return res.status(400).json({ success: false, message: 'Token expired' });
  }

  res.json({ success: true, email: rows[0].email });
});

app.post('/api/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;

  const [records] = await pool.execute(
    `SELECT user_id, expires_at FROM password_resets WHERE token = ?`,
    [token]
  );

  if (records.length === 0) {
    return res.status(400).json({ success: false, message: 'Invalid token' });
  }

  const record = records[0];

  if (new Date() > new Date(record.expires_at)) {
    return res.status(400).json({ success: false, message: 'Token expired' });
  }

  const hashed = await bcrypt.hash(newPassword, 10);

  await pool.execute(
    'UPDATE users SET password = ? WHERE id = ?',
    [hashed, record.user_id]
  );

  await pool.execute('DELETE FROM password_resets WHERE token = ?', [token]);

  res.json({ success: true, message: 'Password reset successful' });
});


// -------------------------
// MULTI-PORT SERVER SETUP
// -------------------------

const PORT1 = 5001;   // Main backend
const PORT2 = 5002;   // Second port you requested

initDatabase().then(() => {

  // First server
  http.createServer(app).listen(PORT1, () => {
    console.log(`\n🚀 Server running on http://localhost:${PORT1}`);
  });

  // Second server
  http.createServer(app).listen(PORT2, () => {
    console.log(`🚀 Second server running on http://localhost:${PORT2}`);
  });

});

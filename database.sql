-- ============================================
-- CrazeDev Studio Database Setup
-- Run this SQL in your MySQL/phpMyAdmin
-- ============================================

-- Create tables (use your existing database)

-- Users Table
CREATE TABLE IF NOT EXISTS `cd_users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) UNIQUE NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('user','dev','admin') DEFAULT 'user',
  `avatar` VARCHAR(255) DEFAULT NULL,
  `is_banned` TINYINT(1) DEFAULT 0,
  `ban_reason` VARCHAR(500) DEFAULT NULL,
  `google_id` VARCHAR(100) DEFAULT NULL,
  `email_verified` TINYINT(1) DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insert default admin
INSERT IGNORE INTO `cd_users` (`name`, `email`, `password`, `role`, `email_verified`) 
VALUES ('Admin', 'atifqmi@gmail.com', '$2a$10$YourHashedPasswordHere', 'admin', 1);

-- Products Table
CREATE TABLE IF NOT EXISTS `cd_products` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT,
  `short_desc` VARCHAR(500),
  `price` DECIMAL(10,2) DEFAULT 0,
  `price_type` ENUM('fixed','starting','free','contact') DEFAULT 'contact',
  `category` VARCHAR(100),
  `features` JSON,
  `badge` VARCHAR(50) DEFAULT NULL,
  `badge_color` VARCHAR(20) DEFAULT 'blue',
  `icon` VARCHAR(50) DEFAULT '🚀',
  `is_active` TINYINT(1) DEFAULT 1,
  `is_featured` TINYINT(1) DEFAULT 0,
  `order_index` INT DEFAULT 0,
  `created_by` INT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`created_by`) REFERENCES `cd_users`(`id`) ON DELETE SET NULL
);

-- Project Submissions / Orders Table
CREATE TABLE IF NOT EXISTS `cd_projects` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `ticket_id` VARCHAR(20) UNIQUE NOT NULL,
  `user_id` INT DEFAULT NULL,
  `full_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL,
  `discord_username` VARCHAR(100) DEFAULT NULL,
  `service_required` VARCHAR(100) NOT NULL,
  `budget_range` VARCHAR(50) DEFAULT NULL,
  `project_details` TEXT NOT NULL,
  `status` ENUM('pending','reviewing','in_progress','completed','cancelled','rejected') DEFAULT 'pending',
  `status_note` VARCHAR(500) DEFAULT NULL,
  `assigned_to` INT DEFAULT NULL,
  `priority` ENUM('low','medium','high','urgent') DEFAULT 'medium',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `cd_users`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`assigned_to`) REFERENCES `cd_users`(`id`) ON DELETE SET NULL
);

-- Notifications Table
CREATE TABLE IF NOT EXISTS `cd_notifications` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT DEFAULT NULL,
  `title` VARCHAR(200) NOT NULL,
  `message` TEXT NOT NULL,
  `type` ENUM('info','success','warning','error') DEFAULT 'info',
  `is_read` TINYINT(1) DEFAULT 0,
  `is_global` TINYINT(1) DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `cd_users`(`id`) ON DELETE CASCADE
);

-- Admin Activity Logs Table
CREATE TABLE IF NOT EXISTS `cd_admin_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `admin_id` INT NOT NULL,
  `action` VARCHAR(200) NOT NULL,
  `target_type` VARCHAR(50),
  `target_id` INT,
  `details` TEXT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`admin_id`) REFERENCES `cd_users`(`id`) ON DELETE CASCADE
);

-- Sessions Table (for JWT token blacklist)
CREATE TABLE IF NOT EXISTS `cd_token_blacklist` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `token` TEXT NOT NULL,
  `expires_at` TIMESTAMP NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

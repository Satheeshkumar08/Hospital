/**
 * RDS MySQL Schema Initializer & Seeder
 * Connects to Amazon RDS for MySQL and executes schema.sql + seed_data.sql
 *
 * Usage:
 *   node backend/database/seed_rds.js <HOST> <USER> <PASSWORD> [DB_NAME]
 * Example:
 *   node backend/database/seed_rds.js cloudhms-mysql-db.c123.us-east-1.rds.amazonaws.com cloudhms_admin MySecurePass123 cloudhms_db
 */

const fs = require('fs');
const path = require('path');

const host = process.argv[2] || process.env.DB_HOST;
const user = process.argv[3] || process.env.DB_USER || 'cloudhms_admin';
const password = process.argv[4] || process.env.DB_PASSWORD;
const database = process.argv[5] || process.env.DB_NAME || 'cloudhms_db';

if (!host || !password) {
  console.log('================================================================');
  console.log(' Amazon RDS MySQL Schema Initializer & Seeder');
  console.log('================================================================');
  console.log(' Usage: node backend/database/seed_rds.js <HOST> <USER> <PASSWORD> [DB_NAME]');
  console.log(' Or set DB_HOST, DB_USER, DB_PASSWORD environment variables.');
  console.log('================================================================');
  process.exit(0);
}

let mysql = null;
try {
  mysql = require('mysql2/promise');
} catch {
  console.error("Please run 'npm install mysql2' to run direct RDS seeding from this machine.");
  process.exit(1);
}

async function runSeed() {
  console.log(`Connecting to Amazon RDS MySQL at ${host}:3306...`);

  const connection = await mysql.createConnection({
    host,
    port: 3306,
    user,
    password,
    multipleStatements: true,
    ssl: { rejectUnauthorized: false }
  });

  console.log('Connected successfully!');

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const seedSql = fs.readFileSync(path.join(__dirname, 'seed_data.sql'), 'utf8');

  console.log('Executing schema.sql DDL...');
  await connection.query(schemaSql);
  console.log('Schema created successfully!');

  console.log('Executing seed_data.sql DML...');
  await connection.query(seedSql);
  console.log('Seed data inserted successfully!');

  await connection.end();
  console.log('Database initialization complete!');
}

runSeed().catch(err => {
  console.error('Database seeding failed:', err.message);
  process.exit(1);
});

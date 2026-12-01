/**
 * Amazon RDS MySQL Connection Manager & AWS Secrets Manager Integration
 * Safely retrieves database credentials at runtime with warm connection caching.
 * NEVER stores credentials in source code.
 */

let SecretsManagerClient = null;
let GetSecretValueCommand = null;

try {
  const sm = require('@aws-sdk/client-secrets-manager');
  SecretsManagerClient = sm.SecretsManagerClient;
  GetSecretValueCommand = sm.GetSecretValueCommand;
} catch {
  // Pre-installed in AWS Lambda Node.js 20.x runtime; lazy loaded if local
}
let mysql = null;
try {
  mysql = require('mysql2/promise');
} catch {
  // If mysql2 is not bundled locally, lazy loaded in Lambda bundle
}

// In-memory cache across Lambda warm invocations
let cachedPool = null;
let cachedCredentials = null;

async function getDatabaseCredentials() {
  if (cachedCredentials) {
    return cachedCredentials;
  }

  const secretName = process.env.DB_SECRET_NAME || 'cloudhms/rds/mysql';
  const region = process.env.AWS_REGION || 'us-east-1';

  // If local environment variables are provided (for hybrid testing)
  if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_PASSWORD) {
    cachedCredentials = {
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '3306', 10),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'cloudhms_db'
    };
    return cachedCredentials;
  }

  // Retrieve securely from AWS Secrets Manager
  console.log(`Fetching database credentials from AWS Secrets Manager: ${secretName}...`);
  const client = new SecretsManagerClient({ region });
  const command = new GetSecretValueCommand({ SecretId: secretName });

  const response = await client.send(command);
  if (!response.SecretString) {
    throw new Error('SecretString not found in AWS Secrets Manager response.');
  }

  const secret = JSON.parse(response.SecretString);
  cachedCredentials = {
    host: secret.host || secret.endpoint || process.env.RDS_HOSTNAME,
    port: parseInt(secret.port || '3306', 10),
    user: secret.username || secret.user,
    password: secret.password,
    database: secret.dbname || secret.database || 'cloudhms_db'
  };

  return cachedCredentials;
}

async function getDbPool() {
  if (cachedPool) {
    return cachedPool;
  }

  // Local testing simulator: allows testing the exact Lambda handler locally without AWS connection
  if (process.env.USE_LOCAL_MOCK === 'true') {
    const localDb = require('../src/db');
    cachedPool = {
      async query(sql, params = []) {
        const trimmed = sql.trim().toUpperCase();
        if (trimmed.startsWith('SELECT')) {
          const rows = localDb.all(sql, params);
          return [rows];
        } else {
          const res = localDb.run(sql, params);
          return [res];
        }
      }
    };
    return cachedPool;
  }

  if (!mysql) {
    mysql = require('mysql2/promise');
  }

  const creds = await getDatabaseCredentials();

  cachedPool = mysql.createPool({
    host: creds.host,
    port: creds.port,
    user: creds.user,
    password: creds.password,
    database: creds.database,
    waitForConnections: true,
    connectionLimit: 5, // Keep low for serverless Lambda concurrency
    queueLimit: 0,
    connectTimeout: 10000,
    ssl: {
      rejectUnauthorized: false // RDS default CA
    }
  });

  return cachedPool;
}

module.exports = {
  getDbPool,
  getDatabaseCredentials
};

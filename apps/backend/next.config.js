//@ts-check

// Load environment variables before anything else
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Native / Prisma packages must not be bundled (applies to Turbopack and webpack)
  serverExternalPackages: [
    'better-sqlite3',
    '@prisma/adapter-better-sqlite3',
    '@prisma/client',
  ],
};

module.exports = nextConfig;

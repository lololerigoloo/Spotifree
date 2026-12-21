const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
require('dotenv').config({ quiet: true });

// Paramètres de connexion lus de variables d'environnement.
const pool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'spotifree',
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || '5432'),
    ssl:
        process.env.DB_SSL === 'false'
            ? false
            : { ca: fs.readFileSync(path.join(__dirname, 'prod-ca-2021.crt')) }, // chiffrement TLS avec certificat de Supabase
    max: 10, // nombre maximal de connexions ouvertes simultanément
    idleTimeoutMillis: 30000, // ferme une connexion inactive après 30 secondes
    connectionTimeoutMillis: 10000,
});

module.exports = pool;

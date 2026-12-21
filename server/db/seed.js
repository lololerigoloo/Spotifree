/* eslint-disable no-console */
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('./postgres');

const schemaPath = path.join(__dirname, 'schema.sql');

async function seed() {
    const sql = await fs.readFile(schemaPath, 'utf8');
    await pool.query(sql);
}

// Le script n'est pas lancé lorsque le fichier est importé par les tests
if (require.main === module) {
    seed()
        .then(() => console.log('Base de données initialisée.'))
        .catch((err) => {
            console.error(`Échec de l'initialisation : ${err.message}`);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}

module.exports = seed;

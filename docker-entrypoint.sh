#!/bin/sh
set -e

echo "Waiting for the database to be ready..."
until node -e "
const { Client } = require('pg');
const client = new Client({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
client.connect().then(() => client.end()).catch(() => process.exit(1));
"; do
  sleep 1
done

echo "Running database migrations..."
npm run migration:run:prod

echo "Starting the application..."
exec node dist/src/main

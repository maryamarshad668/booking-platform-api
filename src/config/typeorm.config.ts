import { DataSource, DataSourceOptions } from 'typeorm';
import { config as loadEnv } from 'dotenv';

loadEnv();

/**
 * Shared TypeORM configuration.
 *
 * This same options object is used to:
 *  - configure the Nest application's DB connection (via TypeOrmModule)
 *  - drive the TypeORM CLI for generating/running/reverting migrations
 *
 * IMPORTANT: `synchronize` is always false. Schema changes must go through
 * migrations so they are reviewable and repeatable across environments.
 */
export const typeOrmConfig: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'booking_platform',
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/../../migrations/*{.ts,.js}'],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
};

// Default export required by the TypeORM CLI (`-d src/config/typeorm.config.ts`)
const dataSource = new DataSource(typeOrmConfig);
export default dataSource;

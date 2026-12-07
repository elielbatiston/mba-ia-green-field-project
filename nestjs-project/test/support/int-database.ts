import { DataSource } from 'typeorm';
import { ENTITIES } from '../../src/database/entities';
import { join } from 'node:path';

/**
 * Conexão com um PostgreSQL de TESTE, configurada por variáveis INT_DB_*.
 * Os testes de integração truncam as tabelas; por segurança, recusamos bancos
 * cujo nome não contenha "test" para nunca apagar dados de desenvolvimento.
 */
export function createIntegrationDataSource(): DataSource {
  const database = process.env.INT_DB_NAME ?? '';
  if (!database.toLowerCase().includes('test')) {
    throw new Error(
      'Os testes de integração exigem INT_DB_NAME com "test" no nome (ex.: streamtube_test).',
    );
  }

  return new DataSource({
    type: 'postgres',
    host: process.env.INT_DB_HOST ?? 'localhost',
    port: Number(process.env.INT_DB_PORT ?? 5432),
    username: process.env.INT_DB_USERNAME,
    password: process.env.INT_DB_PASSWORD,
    database,
    entities: ENTITIES,
    migrations: [
      join(__dirname, '..', '..', 'src', 'database', 'migrations', '*.ts'),
    ],
    synchronize: false,
  });
}

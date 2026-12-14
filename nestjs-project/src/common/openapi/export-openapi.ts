import { NestFactory } from '@nestjs/core';
import { writeFile } from 'fs/promises';
import { resolve } from 'path';
import { AppModule } from '../../app.module';
import { buildOpenApiDocument } from './openapi';

/**
 * Writes openapi.json at the project root without listening on a port.
 * Preview mode reads the module graph without instantiating providers, so no
 * database (or any other infrastructure) is touched.
 * Run it from the compiled output: the Swagger CLI plugin only applies there.
 */
async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    preview: true,
    abortOnError: false,
    logger: ['error'],
  });
  const document = buildOpenApiDocument(app);
  const target = resolve(__dirname, '../../../openapi.json');
  await writeFile(target, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
}

exportOpenApi().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

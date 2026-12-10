import { resolve } from 'path';
import { config } from 'dotenv';

// With several paths the first file wins and set variables are never
// overridden, so .env.test values take precedence over .env.
const root = resolve(__dirname, '..');
config({ path: [resolve(root, '.env.test'), resolve(root, '.env')] });

import { resolve } from 'path';
import { config } from 'dotenv';

// dotenv never overrides already-set variables, so loading .env.test first
// makes its values win over .env.
const root = resolve(__dirname, '..');
config({ path: resolve(root, '.env.test') });
config({ path: resolve(root, '.env') });

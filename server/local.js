import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const { default: app } = await import('./app.js');

if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
  console.warn(
    '[Rentables API] SUPABASE_SERVICE_ROLE_KEY is not set in .env.local/.env; using caller Bearer JWT + anon fallback.'
  );
}

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`RENTABLES Pure-JS Express API running at http://localhost:${PORT}/`);
});

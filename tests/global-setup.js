import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { loadTestEnv, ROOT } from './env.js';

export default async function globalSetup() {
  const { testDatabaseUrl } = loadTestEnv();
  const prismaCli = path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js');

  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
    },
    stdio: 'inherit',
  });
}

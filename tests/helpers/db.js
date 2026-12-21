/**
 * Truncates every application table (everything except Prisma's migration
 * history) preserving the schema. Uses CASCADE so foreign keys do not block.
 */
export async function resetDatabase(prisma) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  );
  if (!rows.length) return;
  const tables = rows
    .map((row) => `"${String(row.tablename).replace(/"/g, '""')}"`)
    .join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}

export default resetDatabase;

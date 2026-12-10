function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}
export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: req('DATABASE_URL'),
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? '',
  model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
  sessionSecret: req('SESSION_SECRET'),
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  secureCookies: process.env.COOKIE_SECURE === 'true',
  maxUploadBytes: 25 * 1024 * 1024,
  maxDocsPerUser: 100,
  maxMessagesPerDay: 200,
};

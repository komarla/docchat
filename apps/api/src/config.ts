function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}
export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: req('DATABASE_URL'),
  geminiKey: process.env.GEMINI_API_KEY ?? '',
  model: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
  fastModel: process.env.GEMINI_FAST_MODEL ?? process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
  sessionSecret: req('SESSION_SECRET'),
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  secureCookies: process.env.COOKIE_SECURE === 'true',
  maxUploadBytes: 25 * 1024 * 1024,
  loginLimit: Number(process.env.LOGIN_RATE_LIMIT ?? 20),   // per IP per 15 min
  signupLimit: Number(process.env.SIGNUP_RATE_LIMIT ?? 20), // per IP per hour
  maxDocsPerUser: 100,
  maxMessagesPerDay: 200,
};

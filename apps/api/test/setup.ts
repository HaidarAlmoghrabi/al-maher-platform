process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_ACCESS_SECRET ??= "test-access-secret-that-is-long-enough-123456";
process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-that-is-long-enough-123456";
process.env.WEB_ORIGIN ??= "http://localhost:3000,https://al-maher-web.onrender.com";

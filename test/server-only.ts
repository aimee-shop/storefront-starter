// Vitest stand-in for the `server-only` guard. Next.js enforces the guard at
// build time; tests import client modules whose server actions reach
// server-only code, which only runs on the server.
export {};

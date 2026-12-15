// Ponte entre as Pages Functions da Cloudflare e o app Hono.
import app from "../../src/api/app";

export const onRequest = (ctx: { request: Request; env: Record<string, string>; waitUntil: (p: Promise<unknown>) => void }) =>
  app.fetch(ctx.request, ctx.env, ctx as any);

import { defineMiddleware } from 'astro:middleware';
import { nbHtml } from './scripts/typo';

/** Al generar cada página: número y unidad nunca se separan ("48 horas", "100 USD"). */
export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const html = nbHtml(await response.text());
  return new Response(html, { status: response.status, statusText: response.statusText, headers: response.headers });
});

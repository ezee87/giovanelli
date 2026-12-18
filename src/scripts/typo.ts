/**
 * Tipografía: espacio no separable entre un número y su unidad ("48 horas", "100 USD",
 * "20 %"), para que nunca queden en filas distintas. Se usa en el HTML que genera Astro
 * (src/middleware.ts) y en los textos que los scripts escriben después.
 */
const UNITS = 'USD|%|días?|horas?|años?|meses?|mes|páginas?|idiomas?|calificaciones|proyectos|clientes|semanas?';
const UNIT_RE = new RegExp(`(\\d)[ \\t]+(?=(?:${UNITS})(?![\\p{L}]))`, 'gu');

export const nb = (text: string): string => text.replace(UNIT_RE, '$1 ');

/** Aplica nb() al texto de un documento HTML sin tocar etiquetas, atributos, <script> ni <style>. */
export const nbHtml = (html: string): string => {
  let skip = false;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<(script|style|textarea)\b/i.test(part)) skip = true;
        else if (/^<\/(script|style|textarea)>/i.test(part)) skip = false;
        return part;
      }
      return skip ? part : nb(part);
    })
    .join('');
};

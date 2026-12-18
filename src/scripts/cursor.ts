/**
 * Cursor personalizado: reemplaza al nativo con un punto que sigue al mouse (gsap.quickTo).
 * Solo con mouse y sin reduced-motion; si no se inicializa, queda el cursor del sistema.
 *
 * Estados (clases en <html>):
 *   has-custom-cursor → oculta el cursor nativo (CSS en Cursor.astro)
 *   cursor-link       → sobre links y botones, crece a ~44 px
 *   cursor-view       → sobre [data-cursor="ver"], burbuja con texto (data-cursor-label, por defecto "Ver")
 *   cursor-invert     → la burbuja pasa a tinta (fila invertida, [data-cursor-invert])
 *
 * Un <dialog> abierto con showModal() queda en la capa superior del navegador, por encima de
 * cualquier z-index: mientras haya uno abierto se apaga el cursor personalizado y vuelve el nativo
 * (con la mano sobre los botones). Al cerrarlo vuelve el personalizado.
 * Los botones deshabilitados no agrandan el cursor.
 */
import { gsap, QUERY_MOTION } from './motion';

const root = document.documentElement;
const el = document.querySelector<HTMLElement>('[data-cursor-el]');
const label = el?.querySelector<HTMLElement>('[data-cursor-label-el]');

const LINK_SELECTOR =
  'a[href], button, [role="button"], label, summary, select, input[type="range"], [data-cursor="link"]';
const TEXT_FIELD_SELECTOR =
  'input:not([type="checkbox"], [type="radio"], [type="submit"], [type="button"], [type="range"]), textarea, select';

function initCursor(): void {
  if (!el) return;
  const mm = gsap.matchMedia();

  mm.add(`(hover: hover) and (pointer: fine) and ${QUERY_MOTION}`, () => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.15, ease: 'power3' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.15, ease: 'power3' });

    let hasPosition = false; // todavía no hubo movimiento: no se muestra
    let inside = true;
    let overField = false;

    const fade = (to: number) => gsap.to(el, { opacity: to, duration: 0.2, ease: 'power2.out', overwrite: 'auto' });
    const sync = () => fade(hasPosition && inside && !overField ? 1 : 0);

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      if (!hasPosition) {
        // primer movimiento: aparece directo en la posición del mouse
        hasPosition = true;
        xTo(event.clientX, event.clientX);
        yTo(event.clientY, event.clientY);
        sync();
        return;
      }
      xTo(event.clientX);
      yTo(event.clientY);
    };

    const onOver = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // Manda el data-cursor más cercano: un botón con data-cursor="link" dentro de una zona "ver"
      // vuelve a ser link, y data-cursor="default" deja el punto común.
      const marked = target?.closest<HTMLElement>('[data-cursor]') ?? null;
      const view = marked?.dataset['cursor'] === 'ver' ? marked : null;
      const found = view ? null : target?.closest(LINK_SELECTOR);
      const link = found?.matches(':disabled, [aria-disabled="true"]') ? null : found;
      const field = Boolean(target?.closest(TEXT_FIELD_SELECTOR));

      root.classList.toggle('cursor-view', Boolean(view));
      if (view && label) label.textContent = view.dataset['cursorLabel'] ?? 'Ver';
      root.classList.toggle('cursor-invert', Boolean(view?.hasAttribute('data-cursor-invert')));
      root.classList.toggle('cursor-link', Boolean(link) && !field);

      if (field !== overField) {
        overField = field;
        sync();
      }
    };

    // Salir y volver a entrar a la ventana
    const onLeave = () => {
      inside = false;
      sync();
    };
    const onEnter = (event: MouseEvent) => {
      inside = true;
      if (hasPosition) {
        xTo(event.clientX, event.clientX);
        yTo(event.clientY, event.clientY);
      }
      sync();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    root.addEventListener('mouseleave', onLeave);
    root.addEventListener('mouseenter', onEnter);

    // Diálogos modales: cursor nativo mientras haya uno abierto
    const syncModal = () => {
      const modal = document.querySelector('dialog:modal') !== null;
      root.classList.toggle('has-custom-cursor', !modal);
      if (modal) root.classList.remove('cursor-link', 'cursor-view', 'cursor-invert');
    };
    const modalObserver = new MutationObserver(syncModal);
    modalObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });

    // Recién ahora que todo está listo se oculta el cursor nativo
    syncModal();

    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      root.removeEventListener('mouseleave', onLeave);
      root.removeEventListener('mouseenter', onEnter);
      modalObserver.disconnect();
      root.classList.remove('has-custom-cursor', 'cursor-link', 'cursor-view', 'cursor-invert');
      gsap.set(el, { opacity: 0 });
    };
  });
}

initCursor();

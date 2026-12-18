/**
 * Testimonios.
 * - Entrada (sin reduced-motion), como la composición de Sobre mí: cada tarjeta se abre desde
 *   abajo (clip-path con su radio, 1,2 s, expo.out, 0,15 s de desfase) y el círculo tomate aparece
 *   con un scale 0 → 1 con rebote.
 * - Modo tira (3 o más): se arrastra con el mouse; en táctiles, scroll nativo. Un arrastre de más
 *   de 5 px no cuenta como clic.
 */
import { gsap, QUERY_MOTION } from './motion';

const section = document.getElementById('testimonios');

function initEntrance(): void {
  if (!section) return;
  const cards = gsap.utils.toArray<HTMLElement>('[data-testimonial] .testimonial', section);
  const badge = section.querySelector<HTMLElement>('[data-testimonials-badge]');
  const row = cards[0]?.closest<HTMLElement>('.testimonials__row');
  if (!row || !cards.length) return;

  const mm = gsap.matchMedia();
  mm.add(QUERY_MOTION, () => {
    const radius = (el: Element) => getComputedStyle(el).borderTopLeftRadius || '24px';
    const tl = gsap.timeline({ scrollTrigger: { trigger: row, start: 'top 85%', once: true } });
    tl.fromTo(
      cards,
      { clipPath: (_i: number, el: Element) => `inset(100% 0% 0% 0% round ${radius(el)})` },
      {
        clipPath: (_i: number, el: Element) => `inset(0% 0% 0% 0% round ${radius(el)})`,
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.15,
        clearProps: 'clipPath',
      },
      0,
    ).fromTo(
      cards.flatMap((card) => [...card.children]),
      { y: 28, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.9, ease: 'power3.out', stagger: 0.06 },
      0.2,
    );
    if (badge) tl.fromTo(badge, { scale: 0 }, { scale: 1, duration: 0.8, ease: 'back.out(2.4)', clearProps: 'transform' }, 0.6);
  });
}

function initStrip(): void {
  const strip = document.querySelector<HTMLElement>('[data-testimonials="strip"]');
  if (!strip) return;
  let down = false;
  let moved = false;
  let startX = 0;
  let startScroll = 0;

  strip.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    down = true;
    moved = false;
    startX = event.clientX;
    startScroll = strip.scrollLeft;
  });

  strip.addEventListener('pointermove', (event) => {
    if (!down) return;
    const dx = event.clientX - startX;
    if (!moved && Math.abs(dx) <= 5) return;
    if (!moved) {
      moved = true;
      strip.setPointerCapture(event.pointerId);
      strip.classList.add('is-dragging');
    }
    strip.scrollLeft = startScroll - dx;
  });

  const end = (event: PointerEvent) => {
    if (!down) return;
    down = false;
    if (strip.hasPointerCapture(event.pointerId)) strip.releasePointerCapture(event.pointerId);
    strip.classList.remove('is-dragging');
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
  strip.addEventListener(
    'click',
    (event) => {
      if (!moved) return;
      event.preventDefault();
      event.stopPropagation();
      moved = false;
    },
    true,
  );
}

initEntrance();
initStrip();

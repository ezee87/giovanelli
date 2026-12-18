/**
 * Proceso: el paso que cruza el 55 % de la pantalla queda activo (opacidad 1 y número en
 * tomate; el resto en .3) y la línea vertical se rellena con el scroll.
 * Con reduced-motion la línea queda llena (sin scrub); el resaltado se mantiene.
 */
import { gsap, ScrollTrigger, QUERY_MOTION, QUERY_REDUCE } from './motion';

const section = document.getElementById('proceso');

function initProcess(): void {
  if (!section) return;
  const steps = gsap.utils.toArray<HTMLElement>('[data-step]', section);
  const stepsWrap = section.querySelector<HTMLElement>('[data-process-steps]');
  const fill = section.querySelector<HTMLElement>('[data-process-fill]');

  steps.forEach((step) => {
    ScrollTrigger.create({
      trigger: step,
      start: 'top 55%',
      end: 'bottom 55%',
      toggleClass: 'is-active',
    });
  });

  if (!stepsWrap || !fill) return;
  const mm = gsap.matchMedia();
  mm.add({ motion: QUERY_MOTION, reduce: QUERY_REDUCE }, (context) => {
    if (context.conditions?.['reduce']) {
      gsap.set(fill, { scaleY: 1 });
      return;
    }
    gsap.fromTo(
      fill,
      { scaleY: 0 },
      {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: { trigger: stepsWrap, start: 'top 55%', end: 'bottom 55%', scrub: true },
      },
    );
  });
}

initProcess();

/**
 * Navbar: la barra se expande hacia abajo al abrir (se anima height: 50 → auto).
 * Con el menú abierto: scroll detenido, foco atrapado, Esc o el fondo lo cierran.
 */
import { gsap, scrollToTarget, startScroll, stopScroll, prefersReducedMotion } from './motion';

const root = document.documentElement;
const nav = document.querySelector<HTMLElement>('[data-nav]');
const box = nav?.querySelector<HTMLElement>('[data-nav-box]');
const bar = nav?.querySelector<HTMLElement>('[data-nav-bar]');
const toggle = nav?.querySelector<HTMLButtonElement>('[data-nav-toggle]');
const menu = nav?.querySelector<HTMLElement>('[data-nav-menu]');
const logo = nav?.querySelector<HTMLAnchorElement>('[data-nav-logo]');
const backdrop = document.querySelector<HTMLElement>('[data-nav-backdrop]');

const CLOSED_HEIGHT = 50;
const SCROLLED_AFTER = 40;

function initNav(): void {
  if (!nav || !box || !bar || !toggle || !menu || !logo || !backdrop) return;

  const items = gsap.utils.toArray<HTMLElement>('[data-nav-item]', menu);
  let isOpen = false;
  let timeline: gsap.core.Timeline | null = null;

  const focusables = (): HTMLElement[] => [
    toggle,
    ...menu.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
  ];

  function open(): void {
    if (isOpen) return;
    isOpen = true;
    const fast = prefersReducedMotion();

    toggle!.setAttribute('aria-expanded', 'true');
    toggle!.setAttribute('aria-label', 'Cerrar menú');
    menu!.inert = false;
    root.classList.add('nav-open');
    stopScroll();

    timeline?.kill();
    timeline = gsap
      .timeline()
      .set(menu!, { visibility: 'visible' })
      .to(backdrop!, { autoAlpha: 1, duration: fast ? 0 : 0.4, ease: 'power2.out' }, 0)
      .to(box!, {
        height: 'auto',
        duration: fast ? 0 : 0.6,
        ease: 'expo.out',
        onComplete: () => {
          box!.style.height = 'auto'; // así se adapta si cambia el tamaño de la ventana
        },
      }, 0)
      .fromTo(
        items,
        { y: fast ? 0 : 12, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: fast ? 0.2 : 0.5, stagger: fast ? 0 : 0.05, ease: 'expo.out' },
        fast ? 0 : 0.08,
      );
  }

  function close({ returnFocus = true } = {}): void {
    if (!isOpen) return;
    isOpen = false;
    const fast = prefersReducedMotion();

    toggle!.setAttribute('aria-expanded', 'false');
    toggle!.setAttribute('aria-label', 'Abrir menú');
    menu!.inert = true;
    root.classList.remove('nav-open');
    startScroll();

    timeline?.kill();
    timeline = gsap
      .timeline()
      .to(items, { autoAlpha: 0, duration: fast ? 0 : 0.2, ease: 'power2.out' }, 0)
      .to(backdrop!, { autoAlpha: 0, duration: fast ? 0 : 0.4, ease: 'power2.out' }, 0)
      .fromTo(
        box!,
        { height: box!.offsetHeight },
        { height: CLOSED_HEIGHT, duration: fast ? 0 : 0.5, ease: 'expo.out' },
        0,
      )
      .set(menu!, { visibility: 'hidden', scrollTop: 0 });

    if (returnFocus) toggle!.focus();
  }

  // Toda la barra abre/cierra. El logo solo navega a #inicio si el menú está
  // cerrado y el usuario ya scrolleó.
  bar.addEventListener('click', (event) => {
    const onLogo = (event.target as Element).closest('[data-nav-logo]');
    if (onLogo && !isOpen && window.scrollY > SCROLLED_AFTER) return; // lo maneja el link ancla global
    event.preventDefault();
    if (isOpen) close({ returnFocus: !onLogo });
    else open();
  });

  backdrop.addEventListener('click', () => close({ returnFocus: false }));

  // Links del menú: cerrar y después ir a la sección
  menu.querySelectorAll<HTMLAnchorElement>('[data-nav-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.getAttribute('href')?.slice(1);
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      event.preventDefault();
      close({ returnFocus: false });
      scrollToTarget(target);
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  });

  // Esc y foco atrapado
  document.addEventListener('keydown', (event) => {
    if (!isOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }

    if (event.key === 'Tab') {
      const list = focusables();
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!first || !last) return;

      if (!active || !nav.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // El logo no se anuncia como link mientras cumple la función de abrir el menú
  const syncLogo = () => {
    const active = !isOpen && window.scrollY > SCROLLED_AFTER;
    logo.tabIndex = active ? 0 : -1;
  };
  syncLogo();
  window.addEventListener('scroll', syncLogo, { passive: true });

  // Móvil: la barra se esconde al bajar y vuelve al subir (nunca con el menú abierto, cerca del
  // comienzo de la página ni con el foco adentro).
  const phone = window.matchMedia('(max-width: 767px)');
  let lastY = window.scrollY;
  let travel = 0;
  const TUCK_AFTER = 120;
  const syncTuck = () => {
    const y = window.scrollY;
    const dy = y - lastY;
    lastY = y;
    if (!phone.matches || isOpen || y < TUCK_AFTER || nav.contains(document.activeElement)) {
      nav.classList.remove('is-tucked');
      travel = 0;
      return;
    }
    // un poco de recorrido en la misma dirección antes de cambiar (sin parpadeos)
    travel = Math.sign(dy) === Math.sign(travel) ? travel + dy : dy;
    if (travel > 12) nav.classList.add('is-tucked');
    else if (travel < -8) nav.classList.remove('is-tucked');
  };
  window.addEventListener('scroll', syncTuck, { passive: true });
  nav.addEventListener('focusin', () => nav.classList.remove('is-tucked'));
  phone.addEventListener('change', syncTuck);
}

initNav();

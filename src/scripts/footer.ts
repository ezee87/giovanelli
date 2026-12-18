/**
 * Footer:
 * - Reloj en vivo con la hora de Argentina (HH:MM:SS). Se actualiza justo al cambiar cada
 *   segundo y se pausa con la pestaña oculta.
 * - "Email +": abre el mailto (comportamiento normal del enlace) y además copia la dirección al
 *   portapapeles; muestra "( copiado )" durante 2 s y lo anuncia a lectores de pantalla.
 */
import { FOOTER } from '../data/site';

const format = new Intl.DateTimeFormat('es-AR', {
  timeZone: FOOTER.timeZone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function initClock(): void {
  const clock = document.querySelector<HTMLTimeElement>('[data-clock]');
  if (!clock) return;

  let timer = 0;
  const tick = () => {
    const now = new Date();
    clock.textContent = format.format(now);
    clock.dateTime = now.toISOString();
    // Próximo cambio de segundo
    timer = window.setTimeout(tick, 1000 - now.getMilliseconds() + 5);
  };

  document.addEventListener('visibilitychange', () => {
    window.clearTimeout(timer);
    if (!document.hidden) tick();
  });
  tick();
}

/** Copia con la API del portapapeles (sitio en HTTPS). Si el navegador no deja, no muestra nada. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function initCopyEmail(): void {
  const link = document.querySelector<HTMLAnchorElement>('[data-copy-email]');
  const live = document.querySelector<HTMLElement>('[data-copy-live]');
  if (!link) return;

  let timer = 0;
  link.addEventListener('click', () => {
    // No se cancela el click: el mailto se abre igual
    void copyText(link.dataset.copyEmail ?? '').then((ok) => {
      if (!ok) return;
      window.clearTimeout(timer);
      link.classList.add('is-copied');
      if (live) live.textContent = live.dataset.copyMsg ?? '';
      timer = window.setTimeout(() => {
        link.classList.remove('is-copied');
        if (live) live.textContent = '';
      }, 2000);
    });
  });
}

initClock();
initCopyEmail();

/**
 * Footer: reloj en vivo con la hora de Argentina (HH:MM:SS).
 * Se actualiza justo al cambiar cada segundo y se pausa con la pestaña oculta.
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

initClock();

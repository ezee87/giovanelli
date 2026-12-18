/**
 * Sobre mí.
 * - Composición: cada píldora se abre desde abajo (clip-path con radio 999px) con la foto en
 *   scale 1.15 → 1; la segunda con 0,15 s de desfase. Después aparece el punto con rebote.
 * - Texto: se ilumina por palabras con el scroll (scrub), de humo oscuro a tinta.
 * - Datos: los números cuentan de 0 al valor una sola vez (1,2 s, power2.out; el valor final ya
 *   está en el HTML). Con data-decimals="1" cuentan con un decimal (0,0 → 5,0) y terminan en el
 *   texto original ("5").
 * - Segunda pastilla: texto que se escribe solo, en bucle (55 ms por letra; 700 ms de pausa entre
 *   las frases; 2,5 s con todo escrito; se borra a 25 ms por letra). Arranca al entrar en pantalla
 *   y se pausa al salir o con la pestaña oculta. Con reduced-motion queda el texto completo del
 *   HTML con el cursor fijo.
 */
import { gsap, SplitText, QUERY_MOTION } from './motion';

const section = document.getElementById('sobre-mi');

function readColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

const TYPE = { char: 55, between: 700, hold: 2500, erase: 25, restart: 450 };

/** Escribe y borra las frases de la pastilla. Devuelve la función que lo detiene y restaura. */
function initTyper(box: HTMLElement): () => void {
  const live = box.querySelector<HTMLElement>('[data-typer-live]');
  const cursor = box.querySelector<HTMLElement>('[data-typer-cursor]');
  const lines = JSON.parse(box.dataset['typer'] ?? '[]') as string[];
  if (!live || !cursor || !lines.length) return () => {};
  const original = [...live.childNodes];
  const full = lines.join('\n');

  let n = 0; // caracteres escritos
  let erasing = false;
  let timer = 0;
  let inView = false;

  const render = () => {
    const parts = full.slice(0, n).split('\n');
    live.replaceChildren(
      ...parts.map((text, i) => {
        const line = document.createElement('span');
        line.className = 'about__typer-line';
        line.textContent = text;
        if (i === parts.length - 1) line.append(cursor);
        return line;
      }),
    );
  };

  /** Avanza un paso y devuelve cuánto esperar hasta el siguiente. */
  const step = (): number => {
    if (!erasing) {
      if (n >= full.length) {
        erasing = true;
        return TYPE.erase;
      }
      n += 1;
      render();
      if (n === full.length) return TYPE.hold;
      return full[n] === '\n' ? TYPE.between : TYPE.char;
    }
    if (n <= 0) {
      erasing = false;
      return TYPE.char;
    }
    n -= 1;
    render();
    return n === 0 ? TYPE.restart : TYPE.erase;
  };

  const tick = () => {
    timer = window.setTimeout(tick, step());
  };

  const sync = () => {
    window.clearTimeout(timer);
    timer = 0;
    if (inView && !document.hidden) timer = window.setTimeout(tick, n === 0 ? 300 : TYPE.char);
  };

  render(); // arranca vacía (solo el cursor) y empieza a escribir al entrar en pantalla
  const io = new IntersectionObserver(([entry]) => {
    inView = Boolean(entry?.isIntersecting);
    sync();
  });
  io.observe(box);
  document.addEventListener('visibilitychange', sync);

  return () => {
    io.disconnect();
    document.removeEventListener('visibilitychange', sync);
    window.clearTimeout(timer);
    live.replaceChildren(...original);
    live.lastElementChild?.append(cursor);
  };
}

function initAbout(): void {
  if (!section) return;
  const comp = section.querySelector<HTMLElement>('[data-about-comp]');
  const pills = gsap.utils.toArray<HTMLElement>('[data-about-pill]', section);
  const photos = gsap.utils.toArray<HTMLElement>('[data-about-photo]', section);
  const dot = section.querySelector<HTMLElement>('[data-about-dot]');
  const body = section.querySelector<HTMLElement>('[data-about-body]');
  const counters = gsap.utils.toArray<HTMLElement>('[data-count]', section);
  const typer = section.querySelector<HTMLElement>('[data-typer]');

  const mm = gsap.matchMedia();

  mm.add(QUERY_MOTION, () => {
    // Composición ----------------------------------------------------------
    if (comp && pills.length) {
      const tl = gsap.timeline({ scrollTrigger: { trigger: comp, start: 'top 80%', once: true } });
      tl.fromTo(
        pills,
        { clipPath: 'inset(100% 0% 0% 0% round 999px)' },
        { clipPath: 'inset(0% 0% 0% 0% round 999px)', duration: 1.2, ease: 'expo.out', stagger: 0.15 },
        0,
      ).fromTo(
        photos,
        { scale: 1.15 },
        {
          scale: 1,
          duration: 1.2,
          ease: 'expo.out',
          // el mismo desfase que su pastilla
          delay: (_i: number, el: Element) => 0.15 * Math.max(0, pills.indexOf(el.closest<HTMLElement>('[data-about-pill]')!)),
        },
        0,
      );
      if (dot) tl.fromTo(dot, { scale: 0 }, { scale: 1, duration: 0.8, ease: 'back.out(2.4)' }, 0.75);
    }

    // Texto por palabras con scrub -----------------------------------------------
    let split: SplitText | null = null;
    if (body) {
      const paragraphs = [...body.querySelectorAll<HTMLElement>('p')];
      // Solo los espacios comunes separan palabras: "27\u00a0años" queda junto (no se corta en dos filas)
      split = SplitText.create(paragraphs, { type: 'words', wordsClass: 'about-word', aria: 'none', reduceWhiteSpace: false, wordDelimiter: ' ' });
      const from = { color: readColor('humo-oscuro'), opacity: 0.28 };
      const to = { color: readColor('tinta'), opacity: 1, ease: 'none', stagger: 0.1 };
      if (window.matchMedia('(max-width: 767px)').matches) {
        // Celular: cada párrafo se termina de iluminar cuando su final llega al centro de la pantalla
        paragraphs.forEach((p) => {
          gsap.fromTo(p.querySelectorAll('.about-word'), from, {
            ...to,
            scrollTrigger: { trigger: p, start: 'top 85%', end: 'bottom 50%', scrub: true },
          });
        });
      } else {
        gsap.fromTo(split.words, from, {
          ...to,
          scrollTrigger: { trigger: body, start: 'top 75%', end: 'bottom 60%', scrub: true },
        });
      }
    }

    // Contadores ------------------------------------------------------------------
    const finals = counters.map((el) => el.textContent ?? '');
    counters.forEach((el, i) => {
      const target = Number(el.dataset['count'] ?? el.textContent ?? 0);
      const decimals = Number(el.dataset['decimals'] ?? 0);
      const format = (value: number) =>
        value.toLocaleString('es-AR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      const state = { value: 0 };
      el.textContent = format(0);
      gsap.to(state, {
        value: target,
        duration: 1.2,
        ease: 'power2.out',
        ...(decimals ? {} : { snap: { value: 1 } }),
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        onUpdate: () => {
          el.textContent = format(state.value);
        },
        onComplete: () => {
          el.textContent = finals[i] ?? format(target);
        },
      });
    });

    // Texto que se escribe solo en la segunda pastilla -----------------------------------
    const stopTyper = typer ? initTyper(typer) : null;

    return () => {
      split?.revert();
      stopTyper?.();
      counters.forEach((el, i) => {
        el.textContent = finals[i] ?? el.textContent;
      });
    };
  });
}

initAbout();

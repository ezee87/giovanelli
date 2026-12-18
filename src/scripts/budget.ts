/**
 * Presupuesto paso a paso: conecta el formulario con el cálculo (src/scripts/budget-calc.ts).
 * - Nada viene elegido. Responder desbloquea el paso siguiente; en las opciones únicas avanza solo
 *   a los 450 ms (con mouse o toque; con teclado, las flechas eligen y Enter avanza). En idiomas y
 *   extras se usa "( Siguiente → )". Volver conserva lo elegido.
 * - Transición: el paso sale 24 px a un lado y el nuevo entra desde el otro (350 ms).
 * - Ticket: cada línea se imprime al responder su paso y se resalta si cambia; total con dígitos
 *   que ruedan ("desde" hasta completar), ahorro, plazo. Al completar cae el sello "[ listo ]".
 * - "Enviarnos este presupuesto" (WhatsApp) se habilita al completar los 7 pasos.
 *   "Hablemos de mi proyecto" deja el resumen para el formulario de contacto (Fase 5).
 * - Mantenimiento: <dialog> modal; Esc o clic afuera lo cierran y el foco vuelve al "?".
 * - Móvil: barra fija con el total; "( ver detalle )" abre el ticket como hoja.
 * - Oferta: se vuelve a chequear en el navegador (el sitio es estático).
 */
import { gsap, prefersReducedMotion, scrollToTarget, startScroll, stopScroll } from './motion';
import { nb } from './typo';
import { INCLUDED, MAX_LANGUAGES, RUSH_RATE, WIZARD, offerActive, offerDaysLeft, type SiteType } from '../data/budget';
import { whatsappLink } from '../data/site';
import { ATTACH_EVENT, UPDATE_EVENT } from './budget-link';
import {
  STEP_IDS,
  answeredRows,
  calculate,
  clampLanguages,
  daysLabel,
  firstOpenStep,
  formatUSD,
  isAnswered,
  isComplete,
  languagesCost,
  missingSteps,
  resolveState,
  rushPreview,
  budgetAttachment,
  whatsappText,
  type Answers,
  type Deadline,
  type Motion,
} from './budget-calc';

const DIGITS = '0123456789';
const AUTO_ADVANCE_MS = 450;
const SLIDE = 24;
const DONE = STEP_IDS.length; // índice del estado "listo"
const MOBILE = '(max-width: 1023px)';
/** Móvil/tablet: alto que ocupa el navbar arriba y la barra del total abajo (px). */
const NAV_CLEARANCE = 80;
const BAR_CLEARANCE = 84;

/** Número que rueda: cada dígito es una columna 0–9 que se desplaza; el resto queda fijo. */
function createRoller(el: HTMLElement) {
  let current = '';
  let stacks: (HTMLElement | null)[] = [];

  const build = (text: string) => {
    stacks = [];
    el.replaceChildren(
      ...[...text].map((ch) => {
        if (!DIGITS.includes(ch)) {
          stacks.push(null);
          const sep = document.createElement('span');
          sep.className = 'roll__sep';
          sep.textContent = ch;
          return sep;
        }
        const col = document.createElement('span');
        col.className = 'roll__col';
        const stack = document.createElement('span');
        stack.className = 'roll__stack';
        for (const d of DIGITS) {
          const s = document.createElement('span');
          s.textContent = d;
          stack.append(s);
        }
        col.append(stack);
        stacks.push(stack);
        return col;
      }),
    );
  };

  return (text: string, animate = true) => {
    if (text === current) return;
    const sameShape = text.length === current.length && [...text].every((ch, i) => DIGITS.includes(ch) === DIGITS.includes(current[i] ?? ''));
    if (!sameShape) build(text);
    current = text;
    [...text].forEach((ch, i) => {
      const stack = stacks[i];
      if (!stack) return;
      const yPercent = -DIGITS.indexOf(ch) * 10;
      if (animate && !prefersReducedMotion()) gsap.to(stack, { yPercent, duration: 0.7, ease: 'expo.out', overwrite: true });
      else gsap.set(stack, { yPercent });
    });
  };
}

/** Cambia el texto de un botón píldora (las dos copias del swap). */
const setPillText = (el: Element, text: string) => {
  el.querySelectorAll('[data-send-text], [data-maint-add-text]').forEach((s) => (s.textContent = text));
};

function initBudget(): void {
  const section = document.querySelector<HTMLElement>('[data-budget]');
  const form = section?.querySelector<HTMLFormElement>('[data-budget-form]');
  if (!section || !form) return;

  const q = <T extends Element = HTMLElement>(sel: string) => section.querySelector<T>(sel);
  const qa = <T extends Element = HTMLElement>(sel: string) => [...section.querySelectorAll<T>(sel)];

  const wizard = q('[data-wizard]');
  const ticket = q('[data-ticket]');
  const ticketWrap = q('[data-ticket-wrap]');
  const totalRoll = q('[data-roll="total"]');
  const langRoll = q('[data-roll="langs"]');
  if (!wizard || !ticket || !ticketWrap || !totalRoll || !langRoll) return;

  const panels = qa('[data-panel]').sort((a, b) => Number(a.dataset['panel']) - Number(b.dataset['panel']));
  const segs = qa<HTMLButtonElement>('[data-goto-step]');
  const lines = new Map(qa('[data-line]').map((el) => [el.dataset['line'] ?? '', el]));
  const backBtn = q<HTMLButtonElement>('[data-back]');
  const nextBtn = q<HTMLButtonElement>('[data-next]');
  const count = q('[data-step-count]');
  const sendLinks = qa<HTMLAnchorElement>('[data-send]');
  const talkLinks = qa<HTMLAnchorElement>('[data-talk]');
  const langButtons = qa<HTMLButtonElement>('[data-lang-step]');
  const stamp = q('[data-stamp]');
  const maintInput = form.elements.namedItem('mantenimiento') as HTMLInputElement | null;

  const setTotal = createRoller(totalRoll);
  const setLangs = createRoller(langRoll);
  const mobile = window.matchMedia(MOBILE);

  const answers: Answers = {};
  let current = 0;
  let stamped = false;
  let stampPending = false;
  let advanceTimer = 0;
  let lastPointer = -Infinity;
  let advancing = false; // avance automático en curso (450 ms)
  let ready = false; // después del primer render, cada cambio se avisa a Contacto
  const printed = new Map<string, string>();

  form.reset(); // el navegador puede recordar radios marcados al recargar: siempre se empieza de cero

  /* Oferta: el HTML se generó al compilar; acá se decide con la fecha real ------------------ */
  const offer = offerActive();
  section.dataset['offer'] = offer ? 'on' : 'off';
  qa('[data-type-price]').forEach((el) => {
    el.textContent = formatUSD(Number(offer ? el.dataset['price'] : el.dataset['regular']));
  });
  const days = offerDaysLeft();
  const daysEl = q('[data-offer-days]');
  if (daysEl) daysEl.textContent = days === 1 ? '( queda 1\u00a0día )' : `( quedan ${days}\u00a0días )`;
  const dateEl = q('[data-ticket-date]');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  /* Render ---------------------------------------------------------------------------------- */
  const flash = (el: HTMLElement) => {
    el.classList.remove('is-changed');
    void el.offsetWidth; // reinicia la animación si se cambia dos veces seguidas
    el.classList.add('is-changed');
  };

  const unlockedUntil = (): number => {
    const open = firstOpenStep(answers);
    return open === null ? DONE : STEP_IDS.indexOf(open);
  };

  const render = (animate: boolean) => {
    const state = resolveState(answers, maintInput?.checked ?? false);
    const result = calculate(state);
    const complete = isComplete(answers);
    const missing = missingSteps(answers);

    // Líneas del ticket: solo las respondidas
    const rows = answeredRows(answers, result);
    lines.forEach((li, id) => {
      const row = rows.find((r) => r.id === id);
      if (!row) return;
      const key = `${row.value}|${row.amount}`;
      const value = li.querySelector('[data-line-value]');
      const amount = li.querySelector('[data-line-amount]');
      if (value) value.textContent = row.value;
      if (amount) {
        amount.textContent = row.amount ? formatUSD(row.amount) : INCLUDED;
        amount.classList.toggle('is-free', !row.amount);
      }
      if (!printed.has(id)) {
        li.classList.add('is-printed');
        li.inert = false;
      } else if (animate && printed.get(id) !== key) flash(li);
      printed.set(id, key);
    });
    const empty = q('[data-ticket-empty]');
    if (empty) empty.hidden = rows.length > 0;

    // Total
    const total = formatUSD(result.total);
    setTotal(total, animate);
    const from = complete ? '' : 'desde ';
    q('[data-total-from]')?.toggleAttribute('hidden', complete);
    q('[data-bar-from]')?.toggleAttribute('hidden', complete);
    const live = q('[data-total-live]');
    if (live) live.textContent = `Total estimado: ${from}${total}\u00a0USD`;
    const bar = q('[data-bar-total]');
    if (bar) bar.textContent = `${total}\u00a0USD`;
    const regular = q('[data-regular-total]');
    if (regular) regular.textContent = `${formatUSD(result.regularTotal)}\u00a0USD`;
    const savings = q('[data-savings]');
    if (savings) savings.textContent = `${formatUSD(result.savings)}\u00a0USD`;
    const daysText = `entrega en ${daysLabel(result.days)}`;
    const daysLine = q('[data-days]');
    if (daysLine) daysLine.textContent = answers.tipo ? nb(daysText) : 'entrega según el tipo de sitio';
    const doneTotal = q('[data-done-total]');
    if (doneTotal) doneTotal.textContent = `${total}\u00a0USD`;
    const doneDays = q('[data-done-days]');
    if (doneDays) doneDays.textContent = nb(daysText);

    // Urgente: cuánto sumaría con lo elegido
    const rush = q('[data-rush-chip]');
    if (rush) rush.textContent = nb(`+${Math.round(RUSH_RATE * 100)} % (+${formatUSD(rushPreview(state))} USD)`);

    // Idiomas
    const langs = clampLanguages(answers.idiomas ?? 0);
    setLangs(String(langs), animate);
    const langLive = q('[data-lang-live]');
    if (langLive) langLive.textContent = `${langs} ${langs === 1 ? 'idioma adicional' : 'idiomas adicionales'}`;
    const langCost = q('[data-lang-cost]');
    if (langCost) {
      const cost = languagesCost(langs);
      langCost.textContent = cost ? `+${formatUSD(cost)}\u00a0USD` : INCLUDED;
      langCost.classList.toggle('is-free', !cost);
    }
    langButtons.forEach((btn) => {
      const off = Number(btn.dataset['langStep']) < 0 ? langs <= 0 : langs >= MAX_LANGUAGES;
      btn.setAttribute('aria-disabled', String(off));
    });

    // Enviar: solo con los 7 pasos
    sendLinks.forEach((a) => {
      if (complete) {
        a.href = whatsappLink(whatsappText(state, result));
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.removeAttribute('aria-disabled');
        setPillText(a, '( Enviarnos este presupuesto )');
      } else {
        // href interno (enlace rastreable); el clic se anula mientras esté deshabilitado
        a.href = '#presupuesto';
        a.removeAttribute('target');
        a.setAttribute('aria-disabled', 'true');
        setPillText(a, missing === 1 ? '( falta 1 paso )' : `( faltan ${missing} pasos )`);
      }
    });

    renderNav();

    // Si el presupuesto está adjunto en Contacto, la tarjeta se actualiza sola
    if (ready) document.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: attachment() }));

    if (complete && !stamped) {
      stamped = true;
      if (mobile.matches && !ticketWrap.classList.contains('is-open')) stampPending = true;
      else dropStamp(animate);
    }
  };

  /** Progreso, contador y botones Atrás / Siguiente. */
  const renderNav = () => {
    const until = unlockedUntil();
    segs.forEach((seg, i) => {
      const locked = i > until;
      seg.disabled = locked;
      seg.classList.toggle('is-locked', locked);
      seg.classList.toggle('is-done', isAnswered(answers, STEP_IDS[i]!));
      seg.classList.toggle('is-current', i === current);
      if (i === current) seg.setAttribute('aria-current', 'step');
      else seg.removeAttribute('aria-current');
    });
    if (count) count.textContent = `( ${Math.min(current + 1, STEP_IDS.length)} de ${STEP_IDS.length} )`;
    const name = q('[data-step-name]');
    if (name) name.textContent = current === DONE ? WIZARD.doneTag : WIZARD.names[STEP_IDS[current]!];
    const step = STEP_IDS[current];
    const optional = step === 'idiomas' || step === 'extras';
    const answered = Boolean(step && isAnswered(answers, step));
    // Atrás: no en el paso 1 ni en "listo". Siguiente: siempre en idiomas y extras; en las opciones
    // únicas solo si el paso ya está respondido (al volver), no mientras avanza solo.
    if (backBtn) backBtn.hidden = current === 0 || current === DONE;
    if (nextBtn) nextBtn.hidden = current === DONE || !(optional || (answered && !advancing));
  };

  const dropStamp = (animate: boolean) => {
    if (!stamp) return;
    stamp.classList.add('is-on');
    if (!animate || prefersReducedMotion()) return;
    gsap
      .timeline({ delay: 0.3 })
      .fromTo(stamp, { scale: 2.4, opacity: 0, rotate: -30 }, { scale: 1, opacity: 0.92, rotate: 0, duration: 0.45, ease: 'back.out(2.4)' })
      .fromTo(ticket, { x: 0 }, { x: 3, duration: 0.05, yoyo: true, repeat: 3, ease: 'none', clearProps: 'transform' }, '-=0.12');
  };

  /* Navegación entre pasos ------------------------------------------------------------------ */
  const show = (index: number, focus = true) => {
    window.clearTimeout(advanceTimer);
    advancing = false;
    if (index === current || index < 0 || index > unlockedUntil()) return;
    const dir = index > current ? 1 : -1;
    const from = panels[current];
    const to = panels[index];
    if (!from || !to) return;
    current = index;

    panels.forEach((p) => {
      gsap.killTweensOf(p);
      if (p !== from) p.classList.remove('is-leaving');
      gsap.set(p, { clearProps: 'transform,opacity' });
    });
    from.classList.remove('is-current');
    from.inert = true;
    to.classList.add('is-current');
    to.inert = false;

    if (!prefersReducedMotion()) {
      from.classList.add('is-leaving');
      gsap.fromTo(from, { x: 0, opacity: 1 }, {
        x: -SLIDE * dir,
        opacity: 0,
        duration: 0.35,
        ease: 'power2.inOut',
        onComplete: () => {
          from.classList.remove('is-leaving');
          gsap.set(from, { clearProps: 'transform,opacity' });
        },
      });
      gsap.fromTo(to, { x: SLIDE * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power2.out', clearProps: 'transform,opacity' });
    }

    renderNav();
    if (focus) to.querySelector<HTMLElement>('[data-panel-title]')?.focus({ preventScroll: true });
    // En móvil y tablet, la pregunta del paso nuevo tiene que quedar a la vista debajo del navbar
    // (y por encima de la barra del total): si no, se vuelve al comienzo del paso a paso.
    if (mobile.matches) {
      const title = to.querySelector<HTMLElement>('[data-panel-title]') ?? to;
      const r = title.getBoundingClientRect();
      if (r.top < NAV_CLEARANCE || r.bottom > window.innerHeight - BAR_CLEARANCE) scrollToTarget(wizard);
    }
  };

  const next = () => {
    const step = STEP_IDS[current];
    if (!step) return;
    // Idiomas y extras cuentan como respondidos al seguir (0 idiomas / sin blog)
    if (step === 'idiomas' && answers.idiomas === undefined) answers.idiomas = 0;
    if (step === 'extras' && answers.blog === undefined) answers.blog = false;
    if (!isAnswered(answers, step)) return;
    render(true);
    show(current + 1);
  };

  const scheduleAdvance = () => {
    window.clearTimeout(advanceTimer);
    advancing = true;
    renderNav();
    advanceTimer = window.setTimeout(() => {
      advancing = false;
      next();
    }, AUTO_ADVANCE_MS);
  };

  /* Respuestas ------------------------------------------------------------------------------ */
  wizard.addEventListener('pointerdown', () => (lastPointer = performance.now()));

  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    switch (input.name) {
      case 'tipo':
        answers.tipo = input.value as SiteType;
        break;
      case 'textos':
        answers.textos = input.value === 'extra';
        break;
      case 'identidad':
        answers.identidad = input.value === 'extra';
        break;
      case 'movimiento':
        answers.movimiento = input.value as Motion;
        break;
      case 'plazo':
        answers.plazo = input.value as Deadline;
        break;
      case 'blog':
        answers.blog = input.checked;
        break;
    }
    render(true);
  });

  // Opciones únicas: con mouse o toque avanza sola (también si se toca la que ya estaba elegida)
  wizard.addEventListener('click', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.type !== 'radio' || performance.now() - lastPointer > 1000) return;
    scheduleAdvance();
  });
  // Con teclado: las flechas eligen, Enter avanza
  wizard.addEventListener('keydown', (event) => {
    const input = event.target as HTMLInputElement;
    if (event.key === 'Enter' && (input.type === 'radio' || input.type === 'checkbox')) {
      event.preventDefault();
      next();
    }
  });

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      answers.idiomas = clampLanguages((answers.idiomas ?? 0) + Number(btn.dataset['langStep']));
      render(true);
    });
  });

  maintInput?.addEventListener('change', () => render(true));

  nextBtn?.addEventListener('click', () => {
    next();
  });
  backBtn?.addEventListener('click', () => {
    if (current > 0) show(current - 1);
  });
  segs.forEach((seg, i) => seg.addEventListener('click', () => show(i)));
  q('[data-edit]')?.addEventListener('click', () => show(0));

  // Líneas del ticket: llevan a su paso
  qa<HTMLButtonElement>('[data-line-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeSheet(false);
      if (mobile.matches) scrollToTarget(wizard);
      show(Number(btn.dataset['lineGo']));
    });
  });

  /* "Hablemos de mi proyecto": adjunta el presupuesto al formulario (el scroll a #contacto lo
     hace motion.ts). Sin respuestas no hay nada que adjuntar. */
  const attachment = () => budgetAttachment(answers, maintInput?.checked ?? false);
  talkLinks.forEach((a) =>
    a.addEventListener('click', () => {
      closeSheet(false);
      const detail = attachment();
      if (detail) document.dispatchEvent(new CustomEvent(ATTACH_EVENT, { detail }));
    }),
  );
  sendLinks.forEach((a) =>
    a.addEventListener('click', (event) => {
      if (a.getAttribute('aria-disabled') === 'true') event.preventDefault();
    }),
  );

  /* Mantenimiento: diálogo ----------------------------------------------------------------- */
  const dialog = q<HTMLDialogElement>('[data-maint-dialog]');
  const openBtn = q<HTMLButtonElement>('[data-maint-open]');
  const addBtn = q<HTMLButtonElement>('[data-maint-add]');
  const syncAdd = () => addBtn && setPillText(addBtn, maintInput?.checked ? '( Quitar mantenimiento )' : '( Sumar mantenimiento )');
  openBtn?.addEventListener('click', () => {
    if (!dialog) return;
    syncAdd();
    dialog.showModal();
    stopScroll();
  });
  dialog?.addEventListener('close', () => {
    startScroll();
    openBtn?.focus();
  });
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close(); // clic en el fondo
  });
  q('[data-maint-close]')?.addEventListener('click', () => dialog?.close());
  addBtn?.addEventListener('click', () => {
    if (!maintInput) return;
    maintInput.checked = !maintInput.checked;
    render(true);
    dialog?.close();
  });

  /* Móvil: barra fija y hoja ---------------------------------------------------------------- */
  const barEl = q('[data-budget-bar]');
  const openSheetBtn = q<HTMLButtonElement>('[data-ticket-open]');
  const scrim = q('[data-ticket-scrim]');
  const syncBar = () => {
    // La barra es sticky al pie del paso a paso (CSS): solo se aparta con el ticket abierto
    const show = mobile.matches && !ticketWrap.classList.contains('is-open');
    barEl?.classList.toggle('is-visible', show);
    if (barEl) barEl.inert = !show;
  };

  function openSheet() {
    if (!mobile.matches) return;
    ticketWrap!.classList.add('is-open');
    scrim?.removeAttribute('hidden');
    openSheetBtn?.setAttribute('aria-expanded', 'true');
    stopScroll();
    syncBar();
    ticket!.focus({ preventScroll: true });
    if (stampPending) {
      stampPending = false;
      dropStamp(true);
    }
  }

  function closeSheet(returnFocus = true) {
    if (!ticketWrap!.classList.contains('is-open')) return;
    ticketWrap!.classList.remove('is-open');
    scrim?.setAttribute('hidden', '');
    openSheetBtn?.setAttribute('aria-expanded', 'false');
    startScroll();
    syncBar();
    if (returnFocus) openSheetBtn?.focus();
  }

  openSheetBtn?.addEventListener('click', openSheet);
  q('[data-ticket-close]')?.addEventListener('click', () => closeSheet());
  scrim?.addEventListener('click', () => closeSheet());
  ticketWrap.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheet();
  });
  mobile.addEventListener('change', () => {
    closeSheet(false);
    syncBar();
  });

  render(false);
  ready = true;
  syncBar();
}

/**
 * Siempre incluido (celular): al entrar cada fila en pantalla, "( + )" pasa a "( ✓ )" en tomate,
 * de a una y en orden. Con reduced-motion quedan todas marcadas desde el principio.
 */
function initIncluded(): void {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-included] li')];
  if (!rows.length) return;
  const check = (li: HTMLElement) => {
    li.classList.add('is-checked');
    const mark = li.querySelector('[data-included-mark]');
    if (mark) mark.textContent = '✓';
  };
  const mm = gsap.matchMedia();
  mm.add('(max-width: 767px)', () => {
    if (prefersReducedMotion()) {
      rows.forEach(check);
      return;
    }
    let queue = Promise.resolve();
    const io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target as HTMLElement)
          .sort((a, b) => rows.indexOf(a) - rows.indexOf(b))
          .forEach((li) => {
            io.unobserve(li);
            // en secuencia: cada fila espera a la anterior (140 ms)
            queue = queue.then(() => new Promise((done) => window.setTimeout(() => (check(li), done()), 140)));
          });
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    rows.forEach((li) => io.observe(li));
    return () => {
      io.disconnect();
      rows.forEach((li) => {
        li.classList.remove('is-checked');
        const mark = li.querySelector('[data-included-mark]');
        if (mark) mark.textContent = '+';
      });
    };
  });
}

initBudget();
initIncluded();

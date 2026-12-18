/**
 * Formulario de contacto (Web3Forms).
 * - Validación inline: al enviar marca los campos con error y lleva el foco al primero;
 *   después de ese intento, revalida mientras se escribe.
 * - Envío con fetch (sin recargar), un solo envío a la vez, corte a los 15 s.
 * - Recibido: el formulario se desvanece y aparece el mensaje con una línea que se completa.
 * - Error: aviso con links a WhatsApp y al email; el formulario conserva lo escrito.
 * - Sin clave de Web3Forms: abre WhatsApp con el mensaje armado (y avisa en desarrollo).
 * - Presupuesto adjunto: "Hablemos de mi proyecto" muestra la tarjeta tinta encima del
 *   comentario (que pasa a ser opcional); se actualiza si cambia el simulador y sobrevive
 *   a una recarga. Al enviar: comentario + resumen completo. "( quitar )" lo saca.
 */
import { gsap, prefersReducedMotion, scrollToTarget } from './motion';
import { nb } from './typo';
import { CONTACT_TEXT, whatsappLink } from '../data/site';
import { ATTACH_EVENT, ATTACH_KEY, UPDATE_EVENT, type BudgetAttachment } from './budget-link';
import { composeMessage, messageRequired } from './contact-message';

const ENDPOINT = 'https://api.web3forms.com/submit';
const ACCESS_KEY: string = import.meta.env.PUBLIC_WEB3FORMS_KEY ?? '';
const TIMEOUT_MS = 15_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Checked = 'name' | 'email' | 'message';
const CHECKED: Checked[] = ['name', 'email', 'message'];

interface Web3FormsResponse {
  success?: boolean;
  message?: string;
}

const T = CONTACT_TEXT;
const pill = (text: string) => `( ${text} )`;

function initContact(): void {
  const root = document.querySelector<HTMLElement>('[data-contact]');
  const form = root?.querySelector<HTMLFormElement>('[data-contact-form]');
  if (!root || !form) return;

  const box = root.querySelector<HTMLElement>('[data-contact-box]');
  const success = root.querySelector<HTMLElement>('[data-contact-success]');
  const again = root.querySelector<HTMLButtonElement>('[data-contact-again]');
  const failure = form.querySelector<HTMLElement>('[data-contact-error]');
  const submit = form.querySelector<HTMLButtonElement>('[data-contact-submit]');
  const submitTexts = form.querySelectorAll<HTMLElement>('[data-submit-text]');
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
  const message = field('message') as HTMLTextAreaElement | null;
  const messageLabel = form.querySelector<HTMLElement>('[data-message-label]');

  const card = form.querySelector<HTMLElement>('[data-attach]');
  const cardTotal = form.querySelector<HTMLElement>('[data-attach-total]');
  const cardDays = form.querySelector<HTMLElement>('[data-attach-days]');
  const cardLines = form.querySelector<HTMLElement>('[data-attach-lines]');
  const cardToggle = form.querySelector<HTMLButtonElement>('[data-attach-toggle]');
  const cardRemove = form.querySelector<HTMLButtonElement>('[data-attach-remove]');

  let attached: BudgetAttachment | null = null;
  let attempted = false;
  let sending = false;

  /* Validación -------------------------------------------------------------------------- */
  const errorFor = (name: Checked, value: string): string => {
    const v = value.trim();
    if (name === 'name') return v ? '' : T.errors.name;
    if (name === 'email') return EMAIL_RE.test(v) ? '' : T.errors.email;
    return v || !messageRequired(Boolean(attached)) ? '' : T.errors.message;
  };

  const validate = (name: Checked): boolean => {
    const input = field(name);
    if (!input) return true;
    const error = errorFor(name, input.value);
    const out = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
    if (out) out.textContent = error;
    input.closest('.field')?.classList.toggle('is-invalid', Boolean(error));
    if (error) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    return !error;
  };

  CHECKED.forEach((name) => {
    const input = field(name);
    input?.addEventListener('input', () => {
      if (attempted) validate(name);
    });
    if (name === 'email') {
      input?.addEventListener('blur', () => {
        if (input.value.trim()) validate(name);
      });
    }
  });

  /* El comentario crece de 4 a 8 líneas (el tope lo pone el CSS) ---------------------------- */
  const grow = () => {
    if (!message) return;
    message.style.height = 'auto';
    message.style.height = `${message.scrollHeight + 4}px`;
  };
  message?.addEventListener('input', grow);

  /* Presupuesto adjunto ------------------------------------------------------------------ */
  const store = (value: BudgetAttachment | null) => {
    try {
      if (value) sessionStorage.setItem(ATTACH_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(ATTACH_KEY);
    } catch {
      /* sin sessionStorage: el adjunto vive solo mientras no se recargue */
    }
  };

  const renderCard = (value: BudgetAttachment) => {
    if (cardTotal) cardTotal.textContent = nb(value.totalText);
    if (cardDays) cardDays.textContent = nb(value.daysText);
    if (cardLines) {
      const rows = value.rows.map((row) => {
        const li = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = row.label;
        const val = document.createElement('span');
        val.className = 'attach__value';
        val.textContent = row.value;
        const amount = document.createElement('span');
        amount.className = 'attach__amount';
        amount.textContent = nb(row.amount);
        li.append(label, val, amount);
        return li;
      });
      if (value.maintenance) {
        const li = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = T.attachment.maintenance;
        const val = document.createElement('span');
        val.className = 'attach__value';
        val.textContent = T.attachment.maintenanceNote;
        const amount = document.createElement('span');
        amount.className = 'attach__amount';
        amount.textContent = nb(value.maintenance);
        li.append(label, val, amount);
        rows.push(li);
      }
      cardLines.replaceChildren(...rows);
    }
  };

  /** Etiqueta, placeholder y obligatoriedad del comentario según haya adjunto o no. */
  const syncMessageField = () => {
    if (!message) return;
    const on = Boolean(attached);
    if (messageLabel) messageLabel.textContent = on ? T.fields.messageAttached : T.fields.message;
    message.placeholder = on ? T.placeholders.messageAttached : T.placeholders.message;
    message.required = messageRequired(on);
    if (attempted) validate('message');
  };

  const setDetail = (open: boolean) => {
    if (cardLines) cardLines.hidden = !open;
    cardToggle?.setAttribute('aria-expanded', String(open));
    if (cardToggle) cardToggle.textContent = pill(open ? T.attachment.hide : T.attachment.show);
  };

  const attach = (value: BudgetAttachment | null) => {
    attached = value;
    store(value);
    if (card) card.hidden = !value;
    if (value) renderCard(value);
    else setDetail(false);
    syncMessageField();
  };

  // Viene de "Hablemos de mi proyecto": adjunta y deja el foco en el comentario
  document.addEventListener(ATTACH_EVENT, (event) => {
    const value = (event as CustomEvent<BudgetAttachment | null>).detail;
    if (!value) return;
    // Si ya se había enviado, se vuelve a mostrar el formulario
    if (form.hidden) resetAfterSent();
    attach(value);
    // El formulario puede no haberse revelado todavía (entra con el scroll): se muestra ya
    if (box) gsap.set(box, { autoAlpha: 1, y: 0 });
    // Después del foco que pone motion.ts en la sección (mismo clic)
    window.setTimeout(() => message?.focus({ preventScroll: true }), 0);
  });

  // Cambió el simulador: si está adjunto, la tarjeta se actualiza (o se va si no quedan respuestas)
  document.addEventListener(UPDATE_EVENT, (event) => {
    if (!attached) return;
    attach((event as CustomEvent<BudgetAttachment | null>).detail);
  });

  cardToggle?.addEventListener('click', () => setDetail(cardToggle.getAttribute('aria-expanded') !== 'true'));
  cardRemove?.addEventListener('click', () => {
    attach(null);
    message?.focus();
  });

  try {
    const saved = sessionStorage.getItem(ATTACH_KEY);
    if (saved) attach(JSON.parse(saved) as BudgetAttachment);
  } catch {
    store(null);
  }

  /* Estados ------------------------------------------------------------------------------ */
  const setSending = (on: boolean) => {
    sending = on;
    if (submit) {
      submit.disabled = on;
      submit.setAttribute('aria-busy', String(on));
    }
    const text = pill(on ? T.sending : T.submit);
    submitTexts.forEach((el) => (el.textContent = text));
  };

  const resetAfterSent = () => {
    form.reset();
    attempted = false;
    CHECKED.forEach((name) => {
      const input = field(name);
      input?.closest('.field')?.classList.remove('is-invalid');
      input?.removeAttribute('aria-invalid');
      const out = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
      if (out) out.textContent = '';
    });
    if (failure) failure.hidden = true;
    form.hidden = false;
    gsap.set(form, { clearProps: 'opacity,visibility,transform' });
    if (success) {
      success.hidden = true;
      success.style.minHeight = '';
      gsap.set(success, { clearProps: 'opacity,transform' });
    }
    if (message) message.style.height = '';
  };

  /** En móvil el bloque es alto: si su comienzo quedó arriba, debajo de la nav, se lo trae a la vista. */
  const bringIntoView = (el: HTMLElement) => {
    if (el.getBoundingClientRect().top < 72) scrollToTarget(el);
  };

  // "( Enviar otra consulta )": vuelve el formulario vacío, con el foco en el primer campo
  again?.addEventListener('click', () => {
    resetAfterSent();
    if (!prefersReducedMotion()) gsap.from(form, { opacity: 0, y: 8, duration: 0.45, ease: 'expo.out' });
    field('name')?.focus({ preventScroll: true });
    bringIntoView(box ?? form);
  });

  const showSuccess = () => {
    attach(null);
    if (!success) return;
    // El bloque de enviado toma el alto del formulario: la columna (y los datos de la derecha) no se mueve
    success.style.minHeight = `${form.getBoundingClientRect().height}px`;

    const reveal = () => {
      form.hidden = true;
      success.hidden = false;
      success.focus({ preventScroll: true });
      bringIntoView(box ?? success);
    };

    if (prefersReducedMotion()) {
      reveal();
      return;
    }
    gsap.to(form, {
      autoAlpha: 0,
      y: -8,
      duration: 0.35,
      ease: 'power2.in',
      onComplete: () => {
        // Solo opacidad (no visibility): así el mensaje puede recibir el foco desde el principio
        gsap.set(success, { opacity: 0, y: 12 });
        reveal();
        gsap.to(success, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out' });
      },
    });
  };

  /** Lo que llega por email: comentario y, si está adjunto, el resumen completo. */
  const outgoingMessage = () => composeMessage(message?.value ?? '', attached?.summary);

  /* Sin clave: el mensaje sale por WhatsApp ------------------------------------------------ */
  const whatsappFallback = () => {
    const name = field('name')?.value.trim() ?? '';
    const business = field('business')?.value.trim() ?? '';
    const email = field('email')?.value.trim() ?? '';
    const text = [
      `Hola Giovanelli Studio! Soy ${name}${business ? ` (${business})` : ''}.`,
      '',
      outgoingMessage(),
      '',
      `Mi email: ${email}`,
    ].join('\n');
    window.open(whatsappLink(text), '_blank', 'noopener');
  };

  /* Envío -------------------------------------------------------------------------------- */
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;

    attempted = true;
    const invalid = CHECKED.filter((name) => !validate(name));
    if (invalid.length) {
      field(invalid[0]!)?.focus();
      return;
    }

    // Un bot marcó la trampa: se hace de cuenta que salió, sin enviar nada
    if ((field('botcheck') as HTMLInputElement | null)?.checked) {
      showSuccess();
      return;
    }

    if (!ACCESS_KEY) {
      if (import.meta.env.DEV) console.warn('[contacto] Falta PUBLIC_WEB3FORMS_KEY: el formulario abre WhatsApp.');
      whatsappFallback();
      return;
    }

    if (failure) failure.hidden = true;
    setSending(true);
    try {
      const data = new FormData(form);
      data.set('access_key', ACCESS_KEY);
      data.set('message', outgoingMessage());
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const json = (await res.json().catch(() => null)) as Web3FormsResponse | null;
      if (!res.ok || !json?.success) throw new Error(json?.message ?? `HTTP ${res.status}`);
      showSuccess();
    } catch (error) {
      if (import.meta.env.DEV) console.warn('[contacto] No se pudo enviar:', error);
      if (failure) failure.hidden = false;
    } finally {
      setSending(false);
    }
  });
}

initContact();

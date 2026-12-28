interface ImportMetaEnv {
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_WEB3FORMS_KEY?: string;
  readonly PUBLIC_GA_ID?: string;
  /** "1": versión para Workana, sin datos de contacto ni presupuesto. */
  readonly PUBLIC_WORKANA_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

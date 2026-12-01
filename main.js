/**
 * @file Bilingual (EN/ES) content switching and small date helpers for the personal site.
 * The HTML ships in English. This script captures that English copy from the DOM,
 * applies Spanish when the visitor prefers it, and keeps year-based content current.
 */

(() => {
  'use strict';

  /** Key used to remember the visitor's language choice. */
  const STORAGE_KEY = 'jm-lang';

  /** Year the career timeline starts. */
  const START_YEAR = 2016;

  /**
   * Spanish copy, keyed by the `data-i18n` attribute of each element.
   * @type {Record<string, string>}
   */
  const ES = {
    skip: 'Saltar al contenido',
    role: 'Desarrollador Full-Stack Senior · Hermosillo, MX',
    h1a: 'Presentarse.',
    h1b: 'Entregar.',
    h1c: 'Repetir.',
    lead: 'Construyo aplicaciones empresariales de punta a punta: el modelo de datos, la API y la interfaz.',
    body: 'Construyendo con Angular y .NET desde 2016, haciéndome cargo de cada funcionalidad desde el primer requerimiento hasta producción.',
    lineAlt: 'Una línea que sube de 2016 a hoy con pequeñas caídas, con un balón en el aire rumbo al aro',
    kobe: 'De novato, Kobe Bryant tiró cuatro airballs en un solo juego de playoffs. Siguió tirando.',
    lineCaption: 'No es una línea recta. Es una línea constante.',
    status: 'Abierto a roles senior remotos',

    aboutTitle: 'Sobre mí',
    aboutLead: 'Cuando cierro la laptop, empieza la otra mitad de mi día.',
    about: 'Entreno casi todos los días: cancha, ring, pesas o kilómetros. Es la parte que me recarga, y muchas veces es donde se acomodan las ideas que frente a la pantalla no salían. En el trabajo sigo el mismo orden: entender el problema, diseñar la solución y después escribir el código.',
    c1: 'Básquet',
    c2: 'Box',
    c3: 'Bici de montaña',
    c4: 'Correr con mis perritas',
    c5: 'Comer bien',
    c6: 'Hip-hop',
    c7: 'Código',

    workTitle: 'Proyectos',
    present: 'hoy',
    private: 'código privado',
    finoSub: 'SaaS multi-tenant para pequeños negocios',
    finoBody: 'Opera el día a día de pequeños negocios en más de 120 giros: punto de venta, turnos de caja, inventario, compras, crédito a clientes y reportes, con funciones y terminología que el servidor resuelve por tenant. Diseñado y construido por mí, de punta a punta.',
    fino1: 'PWA offline-first sobre IndexedDB: la caja sigue vendiendo sin internet y sincroniza sin duplicados cuando regresa la conexión.',
    fino2: 'Cocina y piso en tiempo real con SignalR, suscripciones con Stripe y pedidos de Uber Eats, Rappi y DiDi Food vía webhooks.',
    fino3: 'Seis repositorios con CI en GitHub Actions: pruebas unitarias, de integración, end-to-end con Playwright y de contrato cliente–servidor.',

    xRole: 'Desarrollador Full-Stack Senior y Tech Lead',
    cpSub: 'gestión de instalaciones empresariales para CBRE',
    cpBody: 'Se usa en hospitales, bases militares y escuelas. Fui dueño del Floor Care Planner de punta a punta (wireframes, UI en Angular y API en .NET): programación por fecha, equipo y turno con cálculos de capacidad.',
    m1Label: 'Rendimiento',
    m1Head: 'Un plan que tardaba más de una hora ahora se genera en menos de dos minutos.',
    m1: 'Armar el plan de limpieza de pisos para más de 3,500 cuartos implicaba procesar 2.4M de registros. Todos culpaban a la base de datos. Lo perfilé y encontré la causa real: presión del garbage collector de .NET.',
    m2Label: 'Eficiencia',
    m2Head: '40% menos datos enviados a cada pantalla en producción.',
    m2: 'Las pantallas cargaban registros completos solo para mostrar unos cuantos campos. Lo reemplacé por consultas que traen únicamente lo que cada pantalla usa.',
    alsoTitle: 'También en Xemble',
    x1: 'Lideré la migración de varias aplicaciones a .NET 9 y Angular 18, y definí los estándares de código y los pipelines de CI/CD con los que trabajaba el equipo.',
    x2: 'Automaticé la captura de datos de formularios de campo escaneados con OCR en Azure Form Recognizer.',
    x3: 'Lideré la internacionalización de más de 8 módulos y fui mentor de desarrolladores en frontend y backend.',

    earlyTitle: 'Temporadas de novato',
    earlyIntro: 'Antes del prime vienen los años de fundamentos que nadie pone en el video de jugadas. Estos fueron los míos.',
    e1h: 'Reconstruir sin empezar de cero',
    e1: 'Desarmé un monolito heredado, separé frontend y backend, y lo llevé a una arquitectura multi-tenant.',
    e2h: 'De Excel a tiempo real',
    e2: 'Los reportes de seguridad industrial vivían en hojas de cálculo. Los reemplacé por indicadores de accidentes en vivo para cada área.',
    e3h: 'Donde empezó todo',
    e3: 'Lideré los módulos bancarios y contables, y estuve al frente del soporte a clientes, donde aprendí lo que los usuarios de verdad hacen con el software.',

    data: 'Datos',
    delivery: 'Entrega',
    langs: 'Inglés (fluido) · Español (nativo)',
    footLead: 'La forma más rápida de contactarme es por email.'
  };

  /** Page title and meta description per language. */
  const META = {
    en: {
      title: 'Jesús Murúa — Senior Full-Stack Developer',
      description: 'Senior Full-Stack Developer in Hermosillo, Mexico. I build enterprise applications end to end with Angular and .NET. Open to remote senior roles.'
    },
    es: {
      title: 'Jesús Murúa — Desarrollador Full-Stack Senior',
      description: 'Desarrollador Full-Stack Senior en Hermosillo, México. Construyo aplicaciones empresariales de punta a punta con Angular y .NET. Abierto a roles senior remotos.'
    }
  };

  /** @type {NodeListOf<HTMLElement>} */
  const nodes = document.querySelectorAll('[data-i18n]');

  /**
   * English copy captured from the HTML on load, so the markup stays the single source for EN.
   * @type {Record<string, string>}
   */
  const EN = {};
  nodes.forEach((el) => {
    EN[el.dataset.i18n] = el.textContent.trim();
  });

  /**
   * Reads the saved language, tolerating storage being unavailable.
   * @returns {'en' | 'es' | null}
   */
  function readSavedLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'en' || saved === 'es' ? saved : null;
    } catch {
      return null;
    }
  }

  /**
   * Saves the language choice, ignoring storage errors (private mode, blocked storage).
   * @param {'en' | 'es'} lang
   */
  function saveLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* Storage unavailable: the choice simply won't persist. */
    }
  }

  /**
   * Picks the initial language: saved choice first, then the browser preference, then English.
   * @returns {'en' | 'es'}
   */
  function detectLang() {
    const saved = readSavedLang();
    if (saved) return saved;
    const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    return prefs.some((l) => String(l).toLowerCase().startsWith('es')) ? 'es' : 'en';
  }

  /**
   * Applies a language to every translatable element, the document metadata and the toggle state.
   * @param {'en' | 'es'} lang
   */
  function applyLang(lang) {
    const dict = lang === 'es' ? ES : EN;
    nodes.forEach((el) => {
      const text = dict[el.dataset.i18n];
      if (typeof text === 'string') el.textContent = text;
    });

    document.documentElement.lang = lang;
    document.title = META[lang].title;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute('content', META[lang].description);

    document.querySelectorAll('.lang__btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
    });
  }

  /**
   * Renders the year labels under the chart, from START_YEAR to the end year in steps of two.
   * From November on, the timeline already shows the coming year.
   */
  function renderYears() {
    const container = document.getElementById('years');
    if (!container) return;
    const now = new Date();
    const endYear = now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0);

    const years = [];
    for (let y = START_YEAR; y < endYear; y += 2) years.push(y);
    if (years[years.length - 1] !== endYear) years.push(endYear);

    container.replaceChildren(
      ...years.map((y) => {
        const span = document.createElement('span');
        span.textContent = String(y);
        return span;
      })
    );
  }

  /** Keeps the copyright year current. */
  function renderCopyrightYear() {
    const el = document.getElementById('year');
    if (el) el.textContent = String(new Date().getFullYear());
  }

  document.querySelectorAll('.lang__btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang === 'es' ? 'es' : 'en';
      saveLang(lang);
      applyLang(lang);
    });
  });

  applyLang(detectLang());
  renderYears();
  renderCopyrightYear();
})();

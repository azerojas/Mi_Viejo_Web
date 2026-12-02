/** Clave de Web3Forms (https://web3forms.com). Sin ella los formularios no pueden enviar mensajes. */
export const WEB3FORMS_KEY = '';

/** Archivo con todo el contenido editable del sitio (se sirve desde `public/`). */
export const CONTENT_URL = '/content/contenido.json';

/** Ruta pública de una imagen de `public/assets/images/` (acepta también rutas absolutas, p. ej. las del editor de contenido). */
export const img = (name: string): string => (/^(\/|https?:)/.test(name) ? name : `/assets/images/${name}`);

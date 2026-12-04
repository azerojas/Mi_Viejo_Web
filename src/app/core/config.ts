import { isDevMode } from '@angular/core';

/**
 * URL de la API propia (carpeta backend/), p. ej. 'https://api.miviejo.bo/api/v1'.
 * En desarrollo (`ng serve`) se usa la API local de backend/ (`npm run start:dev`, puerto 3000).
 * Vacía en producción = sitio sin backend: el login avisa que no está habilitado y el formulario Únete usa Web3Forms.
 */
const PRODUCTION_API_URL = '';
export const API_URL = isDevMode() ? 'http://localhost:3000/api/v1' : PRODUCTION_API_URL;

/** Clave de Web3Forms (https://web3forms.com). Solo se usa si API_URL está vacía. */
export const WEB3FORMS_KEY = '';

/** Archivo con todo el contenido editable del sitio (se sirve desde `public/`). */
export const CONTENT_URL = '/content/contenido.json';

/** Ruta pública de una imagen de `public/assets/images/` (acepta también rutas absolutas, p. ej. las del editor de contenido). */
export const img = (name: string): string => (/^(\/|https?:)/.test(name) ? name : `/assets/images/${name}`);

/**
 * Número de WhatsApp de la agrupación, con código de país y sin "+" ni espacios (Bolivia: 591).
 * FICTICIO: reemplázalo por el número real antes de publicar.
 */
export const WHATSAPP_NUMBER = '59170000000';

/** Enlace a un chat de WhatsApp con la agrupación y un mensaje ya escrito. */
export const whatsappLink = (text: string): string => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

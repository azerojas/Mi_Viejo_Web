import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import { ENV, Env } from '../config/env';

export type MailTemplate =
  | { template: 'invite'; to: string; data: { name: string; link: string } }
  | { template: 'reset'; to: string; data: { name: string; link: string } }
  | { template: 'enrollment'; to: string; data: { name: string; event: string; date: string; place: string } }
  | { template: 'join-received'; to: string; data: { name: string } };

/** Escapa HTML: los datos del usuario nunca se insertan crudos en un correo. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function render(mail: MailTemplate): { subject: string; text: string; html: string } {
  const wrap = (title: string, body: string) =>
    `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1a120d"><h2 style="color:#d97943">${esc(title)}</h2>${body}<p style="color:#888;font-size:12px">Caporales Mi Viejo · Folklore boliviano</p></div>`;
  switch (mail.template) {
    case 'invite': {
      const { name, link } = mail.data;
      return {
        subject: 'Bienvenido a Mi Viejo: activa tu cuenta',
        text: `Hola ${name}: tu solicitud fue aprobada. Crea tu contraseña aquí (válido 72 h): ${link}`,
        html: wrap('¡Bienvenido a la familia!', `<p>Hola ${esc(name)}: tu solicitud fue aprobada.</p><p><a href="${esc(link)}">Crea tu contraseña</a> (el enlace vence en 72 horas).</p>`),
      };
    }
    case 'reset': {
      const { name, link } = mail.data;
      return {
        subject: 'Restablece tu contraseña de Mi Viejo',
        text: `Hola ${name}: para crear una nueva contraseña entra aquí (válido 1 h): ${link}. Si no lo pediste, ignora este correo.`,
        html: wrap('Restablecer contraseña', `<p>Hola ${esc(name)}:</p><p><a href="${esc(link)}">Crea una nueva contraseña</a> (el enlace vence en 1 hora).</p><p>Si no lo pediste, ignora este correo.</p>`),
      };
    }
    case 'enrollment': {
      const { name, event, date, place } = mail.data;
      return {
        subject: `Inscripción confirmada: ${event}`,
        text: `Hola ${name}: quedaste inscrito en ${event} (${date}, ${place}).`,
        html: wrap('Inscripción confirmada', `<p>Hola ${esc(name)}: quedaste inscrito en <strong>${esc(event)}</strong>.</p><p>${esc(date)} · ${esc(place)}</p>`),
      };
    }
    case 'join-received':
      return {
        subject: 'Recibimos tu solicitud para unirte a Mi Viejo',
        text: `Hola ${mail.data.name}: recibimos tu solicitud. Te contactaremos pronto.`,
        html: wrap('¡Recibimos tu solicitud!', `<p>Hola ${esc(mail.data.name)}: te contactaremos pronto.</p>`),
      };
  }
}

/** Envío de correos por SMTP; sin SMTP (desarrollo) se registran en la consola sin enviar. */
@Injectable()
export class MailerService {
  private readonly log = new Logger('Mailer');
  private readonly transport: Transporter | null;
  /** Último correo «enviado» (solo para pruebas en modo consola). */
  readonly outbox: MailTemplate[] = [];

  constructor(@Inject(ENV) private readonly env: Env) {
    this.transport = env.SMTP_HOST
      ? nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, requireTLS: env.SMTP_PORT !== 465, auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined })
      : null;
  }

  async send(mail: MailTemplate): Promise<void> {
    const content = render(mail);
    if (!this.transport) {
      if (this.env.NODE_ENV === 'test') this.outbox.push(mail);
      else this.log.log(`[correo de desarrollo] para ${mail.to}: ${content.subject} | ${content.text}`);
      return;
    }
    await this.transport.sendMail({ from: this.env.MAIL_FROM, to: mail.to, ...content });
  }
}

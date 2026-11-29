// Envio de e-mail por SMTP (Gmail com senha de app, Brevo, Resend...).
// Sem SMTP configurado, o app funciona sem confirmacao de e-mail.
import nodemailer from 'nodemailer';

let transporter: nodemailer.Transporter | null = null;

export function isMailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export async function sendMail(input: { to: string; subject: string; text: string; html: string }) {
  if (!isMailConfigured()) throw new Error('SMTP nao configurado');
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || `INFUT <${process.env.SMTP_USER}>`,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });
}

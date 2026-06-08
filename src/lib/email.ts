import nodemailer from 'nodemailer';
import { getCompanySettings, type CompanySettings } from '@/lib/firestore/companySettings';

export function generateOTP(length = 6): string {
  let otp = '';
  for (let i = 0; i < length; i += 1) {
    otp += Math.floor(Math.random() * 10).toString();
  }
  return otp;
}

export type SendEmailResult = { success: boolean; error?: string };

type SendMailOptions = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  bccAdmin?: boolean;
};

function getTransport(): nodemailer.Transporter | null {
  const host = process.env.SMTP_HOST;
  const portRaw = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  if (!host || !user || !pass) return null;
  const port = portRaw ? Number(portRaw) : 587;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

function resolveFromAddress(company: CompanySettings): string {
  const companyEmail = company.email?.trim();
  const fallback = process.env.SMTP_FROM ?? process.env.SMTP_USER ?? '';
  if (companyEmail) {
    return company.companyName ? `"${company.companyName}" <${companyEmail}>` : companyEmail;
  }
  return fallback;
}

export async function sendBrandedEmail(opts: SendMailOptions): Promise<SendEmailResult> {
  const company = await getCompanySettings();
  const transport = getTransport();
  const from = resolveFromAddress(company);
  const adminEmail = company.email?.trim();
  const bcc = opts.bccAdmin && adminEmail && adminEmail.toLowerCase() !== opts.to.trim().toLowerCase()
    ? adminEmail
    : undefined;

  if (!transport) {
    console.warn(
      `[email] SMTP not configured. Would send to ${opts.to}${bcc ? ` (bcc ${bcc})` : ''} from ${from || '<unset>'} – ${opts.subject}\n${opts.text}`,
    );
    return { success: true };
  }

  try {
    await transport.sendMail({
      from: from || undefined,
      to: opts.to,
      bcc,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    return { success: true };
  } catch (err) {
    console.error('sendBrandedEmail failed', err);
    return { success: false, error: err instanceof Error ? err.message : 'send_failed' };
  }
}

export async function sendOTPEmail(email: string, otp: string): Promise<SendEmailResult> {
  const company = await getCompanySettings();
  const brand = company.companyName || 'Clear Land';
  return sendBrandedEmail({
    to: email,
    subject: `Your ${brand} verification code`,
    text: `Your one-time code is ${otp}. It expires in 10 minutes.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
      <h2 style="margin:0 0 8px">${brand}</h2>
      <p style="color:#555;margin:0 0 16px">Use the code below to continue.</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#f3f4f6;padding:12px 16px;border-radius:8px;text-align:center">${otp}</p>
      <p style="color:#666;font-size:13px;margin-top:16px">This code expires in 10 minutes. If you didn't request it, you can ignore this email.</p>
    </div>`,
    bccAdmin: true,
  });
}

export async function sendAdminNotification(subject: string, body: string): Promise<SendEmailResult> {
  const company = await getCompanySettings();
  const adminEmail = company.email?.trim();
  if (!adminEmail) {
    console.warn('[email] sendAdminNotification skipped – company email not configured');
    return { success: false, error: 'admin_email_missing' };
  }
  const brand = company.companyName || 'Clear Land';
  return sendBrandedEmail({
    to: adminEmail,
    subject: `[${brand}] ${subject}`,
    text: body,
    html: `<div style="font-family:Arial,sans-serif"><h3>${subject}</h3><p>${body.replace(/\n/g, '<br/>')}</p></div>`,
  });
}

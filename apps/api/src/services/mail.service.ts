import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailDispatchResult {
  delivered: boolean;
  mode: 'smtp' | 'dev-log';
  previewToken?: string;
}

async function sendMail(to: string, subject: string, text: string): Promise<EmailDispatchResult> {
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to,
      subject,
      text,
    });
    return { delivered: true, mode: 'smtp' };
  }

  if (env.NODE_ENV !== 'production') {
    console.info(`[dev-mail] To: ${to} | Subject: ${subject}\n${text}`);
  }
  return { delivered: false, mode: 'dev-log' };
}

export async function sendVerificationEmail(
  to: string,
  token: string,
): Promise<EmailDispatchResult> {
  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${encodeURIComponent(token)}`;
  const result = await sendMail(
    to,
    'Verify your CodeLens account',
    `Welcome to CodeLens! Verify your email using this link: ${verifyUrl}`,
  );
  return env.NODE_ENV === 'production' ? result : { ...result, previewToken: token };
}

export async function sendPasswordResetEmail(
  to: string,
  token: string,
): Promise<EmailDispatchResult> {
  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const result = await sendMail(
    to,
    'Reset your CodeLens password',
    `Reset your CodeLens password using this link (valid for 1 hour): ${resetUrl}`,
  );
  return env.NODE_ENV === 'production' ? result : { ...result, previewToken: token };
}

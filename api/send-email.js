import { createClient } from '@supabase/supabase-js';
import { applyCors, parseJsonBody } from './_security.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_EMAIL_ROLES = ['owner', 'developer', 'manager', 'admin'];

export default async function handler(req, res) {
  applyCors(req, res, true);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    // Verifikasi Token Otentikasi Supabase & Role Pengirim
    const authHeader = req.headers.authorization || req.headers.Authorization;
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (supabaseUrl && (serviceKey || anonKey)) {
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Akses ditolak: Autentikasi akun diperlukan untuk mengirim email.' });
      }
      const bearerToken = authHeader.split(' ')[1];
      const supabaseAdmin = createClient(supabaseUrl, serviceKey || anonKey);
      const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(bearerToken);
      if (authErr || !user) {
        return res.status(401).json({ error: 'Akses ditolak: Sesi login tidak valid atau telah kedaluwarsa.' });
      }

      if (serviceKey) {
        const { data: profile } = await supabaseAdmin
          .from('users')
          .select('role, status')
          .eq('id', user.id)
          .maybeSingle();

        if (profile?.status === 'inactive' || !ALLOWED_EMAIL_ROLES.includes(profile?.role)) {
          return res.status(403).json({ error: 'Akses ditolak: Hanya admin/manager/owner/developer yang dapat mengirim email sistem.' });
        }
      }
    }

    const parsed = await parseJsonBody(req);
    const { to, subject, html, text, apiKey, senderEmail } = parsed;

    const recipients = (Array.isArray(to) ? to : [to])
      .map((em) => String(em || '').trim())
      .filter((em) => EMAIL_RE.test(em));

    if (recipients.length === 0) {
      return res.status(400).json({ error: 'Alamat email penerima tidak valid.' });
    }

    const token =
      process.env.MAIL_SENDER_API_KEY ||
      process.env.VITE_MAIL_SENDER_API_KEY ||
      process.env.VITE_RESEND_API_KEY ||
      process.env.RESEND_API_KEY ||
      apiKey;

    if (!token) {
      return res.status(400).json({
        code: 'MISSING_API_KEY',
        error: 'API Key Mail Sender belum diatur. Masukkan API Key di menu Pengaturan atau Environment Variables.',
      });
    }

    let fromEmail =
      senderEmail ||
      process.env.MAIL_SENDER_FROM_EMAIL ||
      process.env.VITE_MAIL_SENDER_FROM_EMAIL ||
      '';

    if (fromEmail && !fromEmail.includes('@')) {
      fromEmail = `MS_noreply@${fromEmail.trim()}`;
    }

    // 1. Dukungan MailerSend (Token berawalan mlsn.)
    if (token.startsWith('mlsn.')) {
      if (!fromEmail || fromEmail.includes('@example.com')) {
        fromEmail = 'MS_noreply@test-p7kx4xw0ny7g9yjr.mlsender.net';
      }

      const mailerSendRes = await fetch('https://api.mailersend.com/v1/email', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: {
            email: fromEmail,
            name: 'UMARA TAX Reminder',
          },
          to: recipients.map((em) => ({
            email: em,
          })),
          subject: subject,
          html: html,
          text: text,
        }),
      });

      if (mailerSendRes.status === 202 || mailerSendRes.status === 200) {
        return res.status(200).json({ success: true, provider: 'mailersend' });
      }

      const msData = await mailerSendRes.json().catch(() => ({}));
      return res.status(mailerSendRes.status).json({
        error:
          msData.message ||
          msData.errors?.from?.email?.[0] ||
          'Gagal mengirim email via MailerSend API',
      });
    }

    // 2. Dukungan Resend (Default)
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from:
          fromEmail && !fromEmail.includes('@example.com')
            ? fromEmail
            : 'UMARA TAX Reminder <onboarding@resend.dev>',
        to: recipients,
        subject: subject,
        html: html,
        text: text,
      }),
    });

    const resendData = await resendRes.json();
    if (!resendRes.ok) {
      return res.status(resendRes.status).json({
        error: resendData.message || 'Gagal mengirim email via Resend API',
      });
    }

    return res.status(200).json({ success: true, id: resendData.id });
  } catch (err) {
    console.error('send-email error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan saat mengirim email.' });
  }
}

// Supabase Edge Function: send-meeting-reminder
// Mengirim email notifikasi H-3 meeting secara otomatis via Resend API
// Deploy command (JWT aktif): supabase functions deploy send-meeting-reminder

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const MEETING_REMINDER_SECRET = Deno.env.get("MEETING_REMINDER_SECRET") || "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";

const ALLOWED_ORIGINS = [
  "https://umara.ajscompany.id",
  "https://www.umara.ajscompany.id",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getCorsHeaders(req: Request) {
  const origin = (req.headers.get("origin") || "").replace(/\/+$/, "");
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
  };
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    // 1. Verifikasi autentikasi: izinkan cron secret ATAU JWT Supabase valid
    const cronSecret = req.headers.get("x-cron-secret") || "";
    const authHeader = req.headers.get("authorization") || "";
    const isValidCron = Boolean(MEETING_REMINDER_SECRET && cronSecret === MEETING_REMINDER_SECRET);

    if (!isValidCron) {
      if (!authHeader.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
        return new Response(JSON.stringify({ error: "Akses ditolak: autentikasi diperlukan." }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const token = authHeader.slice(7);
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      const { data: { user }, error: authErr } = await client.auth.getUser(token);
      if (authErr || !user) {
        return new Response(JSON.stringify({ error: "Akses ditolak: sesi tidak valid." }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const { eventTitle, eventDate, startTime, endTime, location, notes, recipients } = await req.json();

    if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
      return new Response(JSON.stringify({ error: "Recipients list is empty" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const emailAddresses = recipients
      .map((r: { email?: string }) => String(r?.email || "").trim())
      .filter((em) => EMAIL_RE.test(em));

    if (emailAddresses.length === 0) {
      return new Response(JSON.stringify({ error: "No valid recipient email addresses" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!RESEND_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Konfigurasi pengiriman email server belum tersedia." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const formattedDate = new Date(String(eventDate) + "T00:00:00").toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const timeStr = `${startTime || "09:00"} - ${endTime || "Selesai"} WIB`;
    const safeTitle = escapeHtml(eventTitle);
    const safeDate = escapeHtml(formattedDate);
    const safeTime = escapeHtml(timeStr);
    const safeLocation = escapeHtml(location || "Kantor UMARA TAX / Online");
    const safeNotes = notes ? escapeHtml(notes) : "";

    const subject = `[Pengingat H-3] Agenda: ${String(eventTitle || "").slice(0, 120)} (${formattedDate})`;

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="background-color: #0f172a; padding: 24px; text-align: center; color: #ffffff;">
          <h2 style="margin: 0; color: #fbbf24; font-size: 14px; text-transform: uppercase;">Pengingat H-3 Meeting</h2>
          <h1 style="margin: 8px 0 0; font-size: 20px;">UMARA TAX CONSULTANT</h1>
        </div>
        <div style="padding: 24px;">
          <p style="font-size: 15px; color: #334155;">Halo Bapak/Ibu Staf,</p>
          <p style="font-size: 14px; color: #475569;">Anda dijadwalkan menghadiri agenda/meeting dalam 3 hari ke depan (H-3):</p>
          <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 16px; margin: 20px 0;">
            <h3 style="margin: 0 0 10px; color: #0f172a;">${safeTitle}</h3>
            <p style="margin: 4px 0; font-size: 13px;"><strong>Tanggal:</strong> ${safeDate}</p>
            <p style="margin: 4px 0; font-size: 13px;"><strong>Waktu:</strong> ${safeTime}</p>
            <p style="margin: 4px 0; font-size: 13px;"><strong>Lokasi:</strong> ${safeLocation}</p>
            ${safeNotes ? `<p style="margin: 4px 0; font-size: 13px;"><strong>Catatan:</strong> ${safeNotes}</p>` : ""}
          </div>
          <p style="font-size: 13px; color: #64748b;">Mohon persiapkan materi yang diperlukan. Terima kasih.</p>
        </div>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "UMARA TAX Reminder <onboarding@resend.dev>",
        to: emailAddresses,
        subject: subject,
        html: htmlBody,
      }),
    });

    const resendData = await resendRes.json();
    if (!resendRes.ok) {
      throw new Error(resendData.message || "Failed to send email via Resend");
    }

    return new Response(JSON.stringify({ success: true, id: resendData.id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-meeting-reminder error:", error);
    return new Response(JSON.stringify({ error: "Terjadi kesalahan saat mengirim pengingat email." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

import { createClient } from '@supabase/supabase-js';
import { applyCors, parseJsonBody } from './_security.js';

export default async function handler(req, res) {
  applyCors(req, res, false);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const parsed = await parseJsonBody(req);
    const input = String(parsed.input || '').trim().toLowerCase();
    if (!input || input.length > 120) {
      return res.status(400).json({ error: 'Input wajib diisi dan tidak valid' });
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      // Fallback
      const fallbackEmail = !input.includes('@') ? `${input}@umaratax.com` : input;
      return res.status(200).json({ email: fallbackEmail });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    let targetEmail = input;
    if (!input.includes('@')) {
      const { data: userRow } = await supabaseAdmin
        .from('users')
        .select('email')
        .ilike('name', input)
        .maybeSingle();

      targetEmail = userRow?.email || `${input}@umaratax.com`;
    } else {
      const { data: userRow } = await supabaseAdmin
        .from('users')
        .select('email')
        .ilike('personal_email', input)
        .maybeSingle();

      if (userRow?.email) {
        targetEmail = userRow.email;
      }
    }

    return res.status(200).json({ email: targetEmail });
  } catch (err) {
    console.error('resolve-login error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan saat memproses permintaan.' });
  }
}

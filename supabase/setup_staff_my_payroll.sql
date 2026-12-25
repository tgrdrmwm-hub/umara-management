-- ==============================================================
-- Non-Destructive Setup: Akses Slip Gaji Pribadi per Staff
-- UMARA TAX CONSULTANT
--
-- Aman dijalankan berulang kali:
-- - Tidak menghapus tabel, kolom, maupun data eksisting
-- - Menambahkan kolom opsional user_id (nullable)
-- - Menyediakan RPC SECURITY DEFINER get_my_payroll_data()
--   yang hanya mengembalikan data gaji milik auth.uid() yang login
-- ==============================================================

-- 1. Tambah kolom opsional user_id (non-destructive)
ALTER TABLE IF EXISTS public.staff_salary_settings
  ADD COLUMN IF NOT EXISTS user_id uuid;

ALTER TABLE IF EXISTS public.payroll_records
  ADD COLUMN IF NOT EXISTS user_id uuid;

-- 2. RPC: Ambil pengaturan gaji & penyesuaian bulan tertentu
--    HANYA untuk user yang sedang login (auth.uid()).
CREATE OR REPLACE FUNCTION public.get_my_payroll_data(p_month text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_user_name text;
  v_user_email text;
  v_email_prefix text;
  v_setting jsonb;
  v_record jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('setting', null, 'record', null);
  END IF;

  SELECT name, email
    INTO v_user_name, v_user_email
    FROM public.users
   WHERE id = v_uid
   LIMIT 1;

  v_email_prefix := split_part(lower(coalesce(v_user_email, '')), '@', 1);

  SELECT to_jsonb(s)
    INTO v_setting
    FROM public.staff_salary_settings s
   WHERE s.user_id = v_uid
      OR lower(trim(s.staff_name)) = lower(trim(coalesce(v_user_name, '')))
      OR (v_email_prefix <> '' AND lower(trim(s.staff_name)) = v_email_prefix)
   ORDER BY (CASE WHEN s.user_id = v_uid THEN 0 ELSE 1 END), s.updated_at DESC
   LIMIT 1;

  SELECT to_jsonb(r)
    INTO v_record
    FROM public.payroll_records r
   WHERE r.month = p_month
     AND (
       r.user_id = v_uid
       OR lower(trim(r.staff_name)) = lower(trim(coalesce(v_user_name, '')))
       OR (v_email_prefix <> '' AND lower(trim(r.staff_name)) = v_email_prefix)
     )
   ORDER BY (CASE WHEN r.user_id = v_uid THEN 0 ELSE 1 END), r.updated_at DESC
   LIMIT 1;

  RETURN jsonb_build_object(
    'setting', v_setting,
    'record', v_record
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_payroll_data(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_payroll_data(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_payroll_data(text) TO service_role;

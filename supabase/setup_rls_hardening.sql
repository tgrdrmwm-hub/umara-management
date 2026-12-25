-- ==============================================================
-- RLS Hardening Script (NON-DESTRUCTIVE DATA)
-- UMARA TAX CONSULTANT
--
-- PENTING (baca sebelum menjalankan di Supabase SQL Editor):
-- 1. Script ini TIDAK menghapus tabel, kolom, maupun baris data.
-- 2. Namun script ini mengganti policy akses (RLS) pada tabel sensitif
--    (staff_salary_settings, payroll_records, dan proteksi eskalasi role).
-- 3. Jalankan supabase/setup_staff_my_payroll.sql terlebih dahulu agar
--    staff reguler tetap bisa membaca slip gajinya sendiri via RPC
--    public.get_my_payroll_data(p_month).
-- 4. Pastikan akun Owner/Developer memiliki role 'owner' atau 'developer'
--    di tabel public.users sebelum menjalankan bagian RLS.
-- ==============================================================

-- Helper function: ambil role user saat ini dari public.users
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO service_role;

-- 1. Perketat tabel staff_salary_settings:
--    Hanya owner/developer/manager/admin yang bisa membaca/mengelola seluruh data gaji.
--    Staff biasa tetap membaca miliknya sendiri melalui RPC get_my_payroll_data().
DROP POLICY IF EXISTS "authenticated users can manage salary settings" ON public.staff_salary_settings;
DROP POLICY IF EXISTS "payroll admins can manage salary settings" ON public.staff_salary_settings;

CREATE POLICY "payroll admins can manage salary settings"
  ON public.staff_salary_settings
  FOR ALL
  TO authenticated
  USING (public.get_my_role() IN ('owner', 'developer', 'manager', 'admin'))
  WITH CHECK (public.get_my_role() IN ('owner', 'developer', 'manager', 'admin'));

-- 2. Perketat tabel payroll_records:
--    Hanya owner/developer/manager/admin yang bisa membaca/mengelola seluruh rekap gaji.
--    Staff biasa tetap membaca miliknya sendiri melalui RPC get_my_payroll_data().
DROP POLICY IF EXISTS "authenticated users can manage payroll records" ON public.payroll_records;
DROP POLICY IF EXISTS "payroll admins can manage payroll records" ON public.payroll_records;

CREATE POLICY "payroll admins can manage payroll records"
  ON public.payroll_records
  FOR ALL
  TO authenticated
  USING (public.get_my_role() IN ('owner', 'developer', 'manager', 'admin'))
  WITH CHECK (public.get_my_role() IN ('owner', 'developer', 'manager', 'admin'));

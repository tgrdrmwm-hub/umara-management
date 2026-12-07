-- Migration for Client Cases (Case Berjalan & Case Close)
-- Table to record tax letters with columns:
-- No, Nomor Surat, Jenis Surat, Tahun Pajak, Wajib Pajak, PIC, Tanggal, SKK, TTD, BA, SJ, Uraian, Penyelesaian, Status

create table if not exists public.client_cases (
  id uuid primary key default gen_random_uuid(),
  case_number text not null,
  jenis_surat text not null default 'SP2DK',
  tahun_pajak text,
  wajib_pajak text not null,
  pic text not null,
  tanggal date not null default current_date,
  ar_name text,
  skk boolean not null default false,
  ttd boolean not null default false,
  ba boolean not null default false,
  sj boolean not null default false,
  uraian text,
  penyelesaian text,
  status text not null default 'Case Berjalan',
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

-- Safe migration if table already exists
alter table if exists public.client_cases add column if not exists invoice_url text;

-- Enable RLS
alter table public.client_cases enable row level security;

-- Policy for authenticated users (non-destructive)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'client_cases'
      AND policyname = 'authenticated users can manage client cases'
  ) THEN
    CREATE POLICY "authenticated users can manage client cases"
      ON public.client_cases FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- Grants
GRANT ALL ON TABLE public.client_cases TO anon, authenticated, service_role;

-- Ensure Realtime publication includes client_cases
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'client_cases'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.client_cases;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

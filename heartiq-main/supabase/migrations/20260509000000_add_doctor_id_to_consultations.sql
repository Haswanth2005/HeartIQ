-- Add doctor_id to consultations so doctors can query their own appointments
ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS doctor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Allow doctors to SELECT consultations booked with them
DROP POLICY IF EXISTS "consult_select_doctor" ON public.consultations;
CREATE POLICY "consult_select_doctor" ON public.consultations
  FOR SELECT TO authenticated
  USING (auth.uid() = doctor_id);

-- Allow doctors to UPDATE status of their consultations (e.g. cancel/complete)
DROP POLICY IF EXISTS "consult_update_doctor" ON public.consultations;
CREATE POLICY "consult_update_doctor" ON public.consultations
  FOR UPDATE TO authenticated
  USING (auth.uid() = doctor_id);

-- Allow patients to INSERT consultations for a doctor (needed since doctor_id now required)
DROP POLICY IF EXISTS "consult_insert_own" ON public.consultations;
CREATE POLICY "consult_insert_own" ON public.consultations
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

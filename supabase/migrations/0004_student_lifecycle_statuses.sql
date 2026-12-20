-- Extend the student lifecycle statuses used by the Registry.
-- Keep the new enum values in a separate migration so later migrations can safely use them.
alter type public.student_status add value if not exists 'PAST';
alter type public.student_status add value if not exists 'SUSPENDED';
alter type public.student_status add value if not exists 'EXPELLED';

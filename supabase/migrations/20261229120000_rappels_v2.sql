-- Rappels : interface allemande et portugaise, mot déjà appris et prochaine leçon cités dans les messages.
alter table public.reminders drop constraint if exists reminders_ui_check;
alter table public.reminders add constraint reminders_ui_check check (ui in ('fr', 'en', 'es', 'de', 'pt'));
alter table public.reminders add column if not exists word text check (char_length(word) <= 120);
alter table public.reminders add column if not exists next text check (char_length(next) <= 100);

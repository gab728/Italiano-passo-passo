-- Notizie : étapes de l'allemand (k1…k6) et du portugais (p1…p6), et versions des articles pour les élèves germanophones et lusophones.
alter table public.news_lessons drop constraint if exists news_lessons_id_check;
alter table public.news_lessons drop constraint if exists news_lessons_level_check;
alter table public.news_lessons add constraint news_lessons_id_check check (id ~ '^n-[0-9a-f]{16}-(a2|b1|s[1-6]|h[0-4]|e[1-6]|f[1-6]|g[1-6]|k[1-6]|p[1-6])(-(en|es|de|pt))?$');
alter table public.news_lessons add constraint news_lessons_level_check check (level in ('a2', 'b1', 's1', 's2', 's3', 's4', 's5', 's6', 'h0', 'h1', 'h2', 'h3', 'h4', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'));

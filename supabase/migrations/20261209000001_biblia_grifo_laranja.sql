-- Bíblia: quinta cor de marcação, laranja (protótipo Bíblia de 06/12/2026: amarelo, verde, azul, rosa e laranja).
-- Só amplia a lista aceita; marcações existentes não mudam.

alter table public.bible_highlights drop constraint bible_highlights_color_check;
alter table public.bible_highlights
  add constraint bible_highlights_color_check check (color in ('yellow', 'green', 'blue', 'pink', 'orange'));

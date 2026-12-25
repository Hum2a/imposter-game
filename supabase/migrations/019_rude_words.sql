-- The wider word list from server/src/word-profanity.ts, for shared packs (a test compares them).
-- Safe to run again. Packs already shared are not checked again.
create or replace function public.has_rude_word(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- ñ keeps its tilde: "cono" is an ice cream cone.
  select translate(lower(p_text), 'ÁÀÂÃÉÊÍÓÔÕÚÜÇÑáàâãéêíóôõúüç', 'aaaaeeiooouucñaaaaeeiooouuc')
    ~ ('(^|[^a-z0-9ñ])('
      || '(fuck|motherfuck|shit|bullshit|bitch|cunt|whore|nigger|nigga|faggot|tranny)[a-zñ]*'
      || '|(asshole|arsehole|bastard|dick|dickhead|cock|cocksucker|piss|slut|slag|wanker|twat|retard|kike|paki|rapist|pedo|paedo'
      || '|puta|mierda|cabron|gilipollas|maricon|pendejo|hijueputa|coño'
      || '|caralho|merda|buceta|viado|foder|foda|arrombado)s?'
      || ')([^a-z0-9ñ]|$)');
$$;

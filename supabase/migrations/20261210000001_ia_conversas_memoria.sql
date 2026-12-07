-- Glife IA v2 (protótipo de 04/12/2026): conversas salvas, memória com consentimento e ajustes, sincronizados
-- entre aparelhos (decisão do usuário, 07/12/2026). O registro de ações para desfazer (`ai_actions`) continua só local.
-- O servidor da IA não lê estas tabelas: o app manda o perfil (jeito, contexto, memórias) em cada pedido.

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  icon text not null default 'chat' check (icon in ('chat', 'wallet', 'alarm', 'calendar', 'note', 'book')),
  preview text not null default '' check (char_length(preview) <= 200),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
select public.vida_apply_standard('public.ai_conversations');
create index on public.ai_conversations (user_id, last_message_at desc);
alter publication powersync add table public.ai_conversations;

-- parts: JSON das partes da mensagem (AI SDK), com o texto já desmascarado; cards: cartões mostrados (ação, número, lista).
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  conversation_id uuid not null,
  seq integer not null check (seq >= 1),
  role text not null check (role in ('user', 'assistant')),
  parts text not null check (char_length(parts) <= 200000),
  voice boolean not null default false,
  cards text not null default '[]' check (char_length(cards) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (conversation_id, user_id) references public.ai_conversations (id, user_id) on delete cascade
);
select public.vida_apply_standard('public.ai_messages');
create index on public.ai_messages (user_id, conversation_id, seq);
alter publication powersync add table public.ai_messages;

create table public.ai_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 200),
  source text not null default 'chat' check (source in ('chat', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
select public.vida_apply_standard('public.ai_memories');
alter publication powersync add table public.ai_memories;

-- Uma linha por usuário: o id é o próprio user_id (dois aparelhos gravam a mesma linha; vence a última gravação).
create table public.ai_preferences (
  id uuid primary key default auth.uid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  memory_enabled boolean not null default true,
  style text not null default 'balanced' check (style in ('direct', 'balanced', 'detailed', 'custom')),
  custom_style text not null default '' check (char_length(custom_style) <= 400),
  context text not null default '' check (char_length(context) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (id = user_id)
);
select public.vida_apply_standard('public.ai_preferences');
alter publication powersync add table public.ai_preferences;

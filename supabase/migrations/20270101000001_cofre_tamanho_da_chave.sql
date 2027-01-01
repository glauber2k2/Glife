-- A chave embrulhada tem 61 bytes (versão 1, nonce 12, chave 32, marca 16): em base64, 82 letras e `==`.
-- A regra de 20261231000002 pedia 83 letras e `=`, e o servidor recusava todo cofre novo. As tabelas estão vazias.
alter table public.vaults
  drop constraint vaults_wrapped_master_check,
  drop constraint vaults_wrapped_recovery_check,
  add constraint vaults_wrapped_master_check check (wrapped_master ~ '^[A-Za-z0-9+/]{82}==$'),
  add constraint vaults_wrapped_recovery_check check (wrapped_recovery ~ '^[A-Za-z0-9+/]{82}==$');

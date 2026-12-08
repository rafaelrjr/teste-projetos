-- =====================================================================
-- Correção — numeração de patrimônio persistente entre impressões
-- =====================================================================
-- Antes, o número de patrimônio das etiquetas era só um contador
-- temporário na tela (sempre começava do 1 de novo). Agora o projeto
-- guarda qual é o PRÓXIMO número a usar — a tela de etiquetas já abre
-- sugerindo esse número, e ele avança automaticamente depois de
-- imprimir (a pessoa pode desligar esse avanço automático quando for só
-- reimprimir uma etiqueta específica, sem "gastar" um número novo).

alter table public.projects add column next_patrimony_number integer not null default 1;

comment on column public.projects.next_patrimony_number is 'Próximo número de patrimônio a sugerir na tela de etiquetas deste projeto — avança automaticamente após impressão (a menos que a pessoa desligue esse avanço, ex: para reimprimir uma etiqueta específica).';

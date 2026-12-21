-- Fotos: data em que foi tirada, se a data já foi estampada na imagem e enquadramento
-- (posição e zoom) da miniatura no relatório fotográfico.
alter table public.project_photos
  add column if not exists taken_at date,
  add column if not exists stamped boolean not null default false,
  add column if not exists frame_x numeric not null default 50,
  add column if not exists frame_y numeric not null default 50,
  add column if not exists frame_zoom numeric not null default 1;

-- A work whose real form is digital (video, 3D, web) is experienced at its link, not in the photo.
alter table arte_works add column if not exists experiential boolean not null default false;

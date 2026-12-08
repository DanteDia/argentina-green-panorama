-- A work can point to where it is experienced (3D, web, video) and carry a conceptual text next to its technical one.
-- Re-runnable.
alter table arte_works add column if not exists link text;
alter table arte_works add column if not exists concept text;

alter table camera_photos
  add column if not exists teaser_object_key text unique;

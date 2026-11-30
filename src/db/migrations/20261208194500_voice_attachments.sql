update storage.buckets set allowed_mime_types = array(select distinct mime from unnest(allowed_mime_types || array['audio/webm','audio/ogg','audio/mp4','audio/wav']::text[]) mime)
where id = 'task-attachments';

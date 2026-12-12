-- Backfill missing evidence fingerprints from their immutable source revision.
-- Existing non-null fingerprints are left untouched; mismatches remain held by the harness gate.
update public.evidence e
set content_hash = v.content_hash
from public.document_versions v
where e.document_version_id = v.id
  and e.organization_id = v.organization_id
  and e.content_hash is null
  and v.content_hash ~ '^[a-fA-F0-9]{64}$';

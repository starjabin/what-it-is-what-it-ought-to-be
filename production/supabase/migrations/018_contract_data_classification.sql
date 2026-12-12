-- Explicit contract data classification. Existing records default to confidential and remain ineligible for the public/synthetic staging runner.
alter table public.contracts
  add column if not exists data_classification text not null default 'confidential'
  check (data_classification in ('public','synthetic','confidential','restricted'));

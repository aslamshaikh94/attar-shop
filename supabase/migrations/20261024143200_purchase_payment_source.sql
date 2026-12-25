alter table purchases
  add column if not exists payment_source text not null default 'reinvested' check (payment_source in ('reinvested', 'fresh_capital'));

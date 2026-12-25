create or replace function record_purchase_variant(
  p_product_id bigint default null,
  p_name text default null,
  p_type text default null,
  p_unit text default null,
  p_qty numeric default null,
  p_unit_price numeric default null,
  p_total_price numeric default null,
  p_supplier text default null,
  p_date date default null,
  p_note text default null,
  p_update_buying_price boolean default true,
  p_payment_source text default 'reinvested',
  p_selling_price numeric default null
) returns bigint as $$
declare
  v_product_id bigint;
  v_purchase_id bigint;
begin
  if p_qty is null or p_qty <= 0 or p_unit_price is null or p_unit_price < 0 then
    raise exception 'Quantity must be positive and cost cannot be negative';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Product name is required';
  end if;
  if p_unit is null or btrim(p_unit) = '' then
    raise exception 'Product size is required';
  end if;

  if p_product_id is not null then
    select id into v_product_id
    from products
    where id = p_product_id
      and lower(btrim(name)) = lower(btrim(p_name))
      and lower(btrim(type)) = lower(btrim(coalesce(p_type, '')))
      and btrim(unit) = btrim(p_unit)
    for update;
  end if;

  if v_product_id is null then
    select id into v_product_id
    from products
    where lower(btrim(name)) = lower(btrim(p_name))
      and lower(btrim(type)) = lower(btrim(coalesce(p_type, '')))
      and btrim(unit) = btrim(p_unit)
    order by id
    limit 1
    for update;
  end if;

  if v_product_id is null then
    insert into products (name, type, category, buying_price, selling_price, stock_qty, unit)
    values (
      btrim(p_name),
      btrim(coalesce(p_type, 'Attar')),
      null,
      p_unit_price,
      coalesce(p_selling_price, 0),
      0,
      btrim(p_unit)
    )
    returning id into v_product_id;
  end if;

  insert into purchases (
    product_id, qty, unit_price, total_price, supplier, date, note, payment_source
  )
  values (
    v_product_id, p_qty, p_unit_price, p_total_price, p_supplier, p_date, p_note, p_payment_source
  )
  returning id into v_purchase_id;

  update products
  set stock_qty = stock_qty + p_qty,
      buying_price = case when p_update_buying_price then p_unit_price else buying_price end,
      selling_price = case when p_selling_price is not null then p_selling_price else selling_price end
  where id = v_product_id;

  return v_purchase_id;
end;
$$ language plpgsql;

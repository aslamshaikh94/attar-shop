create or replace function resolve_purchase_product_variant(
  p_product_id bigint,
  p_name text,
  p_type text,
  p_unit text,
  p_unit_price numeric,
  p_selling_price numeric
) returns bigint as $$
declare
  v_product_id bigint;
  v_name text := btrim(coalesce(p_name, ''));
  v_type text := btrim(coalesce(p_type, 'Attar'));
  v_unit text := btrim(coalesce(p_unit, ''));
begin
  if v_name = '' then
    raise exception 'Product name is required';
  end if;
  if v_unit = '' then
    raise exception 'Product size is required';
  end if;
  if p_selling_price < 0 then
    raise exception 'Selling price cannot be negative';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(lower(v_name) || '|' || lower(v_type) || '|' || lower(v_unit), 0)
  );

  if p_product_id is not null then
    select id into v_product_id
    from products
    where id = p_product_id
      and lower(btrim(name)) = lower(v_name)
      and lower(btrim(type)) = lower(v_type)
      and lower(btrim(unit)) = lower(v_unit);
  end if;

  if v_product_id is null then
    select id into v_product_id
    from products
    where lower(btrim(name)) = lower(v_name)
      and lower(btrim(type)) = lower(v_type)
      and lower(btrim(unit)) = lower(v_unit)
    order by id
    limit 1;
  end if;

  if v_product_id is null then
    insert into products (name, type, category, buying_price, selling_price, stock_qty, unit)
    values (v_name, v_type, null, p_unit_price, coalesce(p_selling_price, 0), 0, v_unit)
    returning id into v_product_id;
  end if;

  return v_product_id;
end;
$$ language plpgsql;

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

  v_product_id := resolve_purchase_product_variant(
    p_product_id, p_name, p_type, p_unit, p_unit_price, p_selling_price
  );

  perform id from products where id = v_product_id for update;

  insert into purchases (
    product_id, qty, unit_price, total_price, supplier, date, note, payment_source
  )
  values (
    v_product_id, p_qty, p_unit_price, p_qty * p_unit_price,
    p_supplier, p_date, p_note, p_payment_source
  )
  returning id into v_purchase_id;

  update products
  set stock_qty = stock_qty + p_qty,
      buying_price = case when coalesce(p_update_buying_price, true) then p_unit_price else buying_price end,
      selling_price = case when p_selling_price is not null then p_selling_price else selling_price end
  where id = v_product_id;

  return v_purchase_id;
end;
$$ language plpgsql;

create or replace function record_purchase_batch(
  p_items jsonb,
  p_supplier text,
  p_date date,
  p_note text,
  p_payment_source text default 'reinvested'
) returns bigint[] as $$
declare
  v_item jsonb;
  v_lock_key bigint;
  v_purchase_ids bigint[] := '{}';
begin
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Purchase items must be an array';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'At least one purchase item is required';
  end if;

  for v_lock_key in
    select distinct hashtextextended(
      lower(btrim(coalesce(item->>'product_name', ''))) || '|' ||
      lower(btrim(coalesce(item->>'product_type', 'Attar'))) || '|' ||
      lower(btrim(coalesce(item->>'product_unit', ''))),
      0
    )
    from jsonb_array_elements(p_items) as items(item)
    order by 1
  loop
    perform pg_advisory_xact_lock(v_lock_key);
  end loop;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_purchase_ids := array_append(v_purchase_ids, record_purchase_variant(
      nullif(v_item->>'product_id', '')::bigint,
      v_item->>'product_name',
      v_item->>'product_type',
      v_item->>'product_unit',
      nullif(v_item->>'qty', '')::numeric,
      nullif(v_item->>'unit_price', '')::numeric,
      nullif(v_item->>'total_price', '')::numeric,
      p_supplier,
      p_date,
      p_note,
      coalesce((v_item->>'update_buying_price')::boolean, true),
      p_payment_source,
      nullif(v_item->>'selling_price', '')::numeric
    ));
  end loop;

  return v_purchase_ids;
end;
$$ language plpgsql;

create or replace function update_purchase_variant(
  p_purchase_id bigint,
  p_product_id bigint,
  p_name text,
  p_type text,
  p_unit text,
  p_qty numeric,
  p_unit_price numeric,
  p_supplier text,
  p_date date,
  p_note text,
  p_payment_source text,
  p_selling_price numeric default null
) returns void as $$
declare
  v_old_product_id bigint;
  v_old_qty numeric;
  v_new_product_id bigint;
  v_old_stock numeric;
  v_new_stock numeric;
begin
  if p_qty is null or p_qty <= 0 or p_unit_price is null or p_unit_price < 0 then
    raise exception 'Quantity must be positive and cost cannot be negative';
  end if;
  if p_selling_price < 0 then
    raise exception 'Selling price cannot be negative';
  end if;

  select product_id, qty into v_old_product_id, v_old_qty
  from purchases
  where id = p_purchase_id
  for update;
  if not found then
    raise exception 'Purchase not found';
  end if;

  v_new_product_id := resolve_purchase_product_variant(
    p_product_id, p_name, p_type, p_unit, p_unit_price, p_selling_price
  );

  perform id
  from products
  where id in (v_old_product_id, v_new_product_id)
  order by id
  for update;

  select stock_qty into v_old_stock from products where id = v_old_product_id;
  select stock_qty into v_new_stock from products where id = v_new_product_id;

  if v_old_product_id = v_new_product_id then
    if v_old_stock - v_old_qty + p_qty < 0 then
      raise exception 'Cannot reduce this purchase because some of its stock has already been sold';
    end if;
    update products
    set stock_qty = stock_qty - v_old_qty + p_qty,
        selling_price = case when p_selling_price is not null then p_selling_price else selling_price end
    where id = v_old_product_id;
  else
    if v_old_stock < v_old_qty then
      raise exception 'Cannot change this purchase product because some of its stock has already been sold';
    end if;
    update products set stock_qty = stock_qty - v_old_qty where id = v_old_product_id;
    update products
    set stock_qty = stock_qty + p_qty,
        selling_price = case when p_selling_price is not null then p_selling_price else selling_price end
    where id = v_new_product_id;
  end if;

  update purchases
  set product_id = v_new_product_id,
      qty = p_qty,
      unit_price = p_unit_price,
      total_price = p_qty * p_unit_price,
      supplier = p_supplier,
      date = p_date,
      note = p_note,
      payment_source = p_payment_source
  where id = p_purchase_id;
end;
$$ language plpgsql;

create or replace function update_recorded_sale(
  p_sale_id bigint,
  p_product_id bigint,
  p_qty numeric,
  p_unit_price numeric,
  p_customer text,
  p_date date,
  p_payment_method text,
  p_note text
) returns void as $$
declare
  v_old_product_id bigint;
  v_old_qty numeric;
  v_old_cost numeric;
  v_old_stock numeric;
  v_new_stock numeric;
  v_new_cost numeric;
begin
  if p_qty is null or p_qty <= 0 or p_unit_price is null or p_unit_price < 0 then
    raise exception 'Quantity must be positive and price cannot be negative';
  end if;
  if p_product_id is null then
    raise exception 'Product is required';
  end if;

  select product_id, qty, cost_price
  into v_old_product_id, v_old_qty, v_old_cost
  from sales
  where id = p_sale_id
  for update;
  if not found then
    raise exception 'Sale not found';
  end if;

  perform id
  from products
  where id in (v_old_product_id, p_product_id)
  order by id
  for update;

  select stock_qty into v_old_stock from products where id = v_old_product_id;
  select stock_qty, buying_price into v_new_stock, v_new_cost
  from products where id = p_product_id;
  if v_new_stock is null then
    raise exception 'Product not found';
  end if;

  if v_old_product_id = p_product_id then
    if v_old_stock + v_old_qty < p_qty then
      raise exception 'Insufficient stock';
    end if;
    update products set stock_qty = stock_qty + v_old_qty - p_qty where id = p_product_id;
  else
    if v_new_stock < p_qty then
      raise exception 'Insufficient stock';
    end if;
    update products set stock_qty = stock_qty + v_old_qty where id = v_old_product_id;
    update products set stock_qty = stock_qty - p_qty where id = p_product_id;
  end if;

  update sales
  set product_id = p_product_id,
      qty = p_qty,
      unit_price = p_unit_price,
      total_price = p_qty * p_unit_price,
      cost_price = case when p_product_id = v_old_product_id then v_old_cost else v_new_cost end,
      customer = p_customer,
      date = p_date,
      payment_method = p_payment_method,
      note = p_note
  where id = p_sale_id;
end;
$$ language plpgsql;

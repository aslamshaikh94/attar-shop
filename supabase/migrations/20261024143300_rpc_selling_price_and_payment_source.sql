create or replace function record_purchase_with_details(
  p_product_id bigint,
  p_qty numeric,
  p_unit_price numeric,
  p_total_price numeric,
  p_supplier text,
  p_date date,
  p_note text,
  p_update_buying_price boolean,
  p_payment_source text default 'reinvested',
  p_selling_price numeric default null
) returns bigint as $$
declare
  v_id bigint;
begin
  if p_qty <= 0 or p_unit_price < 0 then
    raise exception 'Quantity must be positive and cost cannot be negative';
  end if;

  perform 1 from products where id = p_product_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  insert into purchases (product_id, qty, unit_price, total_price, supplier, date, note, payment_source)
  values (p_product_id, p_qty, p_unit_price, p_total_price, p_supplier, p_date, p_note, p_payment_source)
  returning id into v_id;

  update products
  set stock_qty = stock_qty + p_qty,
      buying_price = case when p_update_buying_price then p_unit_price else buying_price end,
      selling_price = case when p_selling_price is not null then p_selling_price else selling_price end
  where id = p_product_id;

  return v_id;
end;
$$ language plpgsql;

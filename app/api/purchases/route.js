import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export async function GET() {
    const supabase = await createClient();
    const { data: purchases, error: e2 } = await supabase
        .from('purchases')
        .select('*, products(name, unit)')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });
    if (e2)
        return NextResponse.json({ error: e2.message }, { status: 500 });
    return NextResponse.json(purchases);
}
export async function POST(req) {
    const supabase = await createClient();
    const body = await req.json();
    if (Array.isArray(body.items)) {
        if (body.items.length === 0)
            return NextResponse.json({ error: 'At least one purchase item is required' }, { status: 400 });
        const { data, error } = await supabase.rpc('record_purchase_batch', {
            p_items: body.items,
            p_supplier: body.supplier,
            p_date: body.date,
            p_note: body.note,
            p_payment_source: body.payment_source,
        });
        if (error)
            return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ ids: data });
    }
    const { data, error } = await supabase.rpc('record_purchase_variant', {
        p_product_id: body.product_id ?? null,
        p_name: body.product_name,
        p_type: body.product_type,
        p_unit: body.product_unit,
        p_qty: body.qty,
        p_unit_price: body.unit_price,
        p_total_price: body.total_price,
        p_supplier: body.supplier,
        p_date: body.date,
        p_note: body.note,
        p_update_buying_price: body.update_buying_price,
        p_payment_source: body.payment_source,
        p_selling_price: body.selling_price ?? null,
    });
    if (error)
        return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ id: data });
}
export async function PATCH(req) {
    const purchaseId = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isSafeInteger(purchaseId) || purchaseId <= 0)
        return NextResponse.json({ error: 'A valid purchase id is required' }, { status: 400 });
    const supabase = await createClient();
    const body = await req.json();
    const { error } = await supabase.rpc('update_purchase_variant', {
        p_purchase_id: purchaseId,
        p_product_id: body.product_id ?? null,
        p_name: body.product_name,
        p_type: body.product_type,
        p_unit: body.product_unit,
        p_qty: body.qty,
        p_unit_price: body.unit_price,
        p_supplier: body.supplier,
        p_date: body.date,
        p_note: body.note,
        p_payment_source: body.payment_source,
        p_selling_price: body.selling_price ?? null,
    });
    if (error)
        return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
}
export async function DELETE(req) {
    const purchaseId = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isSafeInteger(purchaseId) || purchaseId <= 0)
        return NextResponse.json({ error: 'A valid purchase id is required' }, { status: 400 });
    const supabase = await createClient();
    const { error } = await supabase.rpc('delete_recorded_purchase', { p_purchase_id: purchaseId });
    if (error)
        return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
}

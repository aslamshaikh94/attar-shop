import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export async function GET() {
    const supabase = await createClient();
    const [salesRes, purchasesRes, expensesRes, drawingsRes] = await Promise.all([
        supabase.from('sales').select('id, date, total_price, customer, payment_method, products(name)').order('date').order('created_at'),
        supabase.from('purchases').select('id, date, total_price, supplier, payment_source, products(name)').order('date').order('created_at'),
        supabase.from('expenses').select('id, date, amount, category, note').order('date').order('created_at'),
        supabase.from('partner_drawings').select('id, date, amount, note, partners(name)').order('date').order('created_at'),
    ]);
    if (salesRes.error) return NextResponse.json({ error: salesRes.error.message }, { status: 500 });

    const transactions = [
        ...(salesRes.data || []).map((s) => ({
            id: `sale-${s.id}`,
            date: s.date,
            type: 'sale',
            label: s.products?.name || 'Sale',
            sublabel: s.customer || 'Walk-in',
            amount: Number(s.total_price),
            direction: 'in',
        })),
        ...(purchasesRes.data || []).map((p) => ({
            id: `purchase-${p.id}`,
            date: p.date,
            type: p.payment_source === 'fresh_capital' ? 'fresh_capital' : 'purchase',
            label: p.products?.name || 'Purchase',
            sublabel: p.supplier || '—',
            amount: Number(p.total_price),
            direction: 'out',
        })),
        ...(expensesRes.data || []).map((e) => ({
            id: `expense-${e.id}`,
            date: e.date,
            type: 'expense',
            label: e.category || 'Expense',
            sublabel: e.note || '—',
            amount: Number(e.amount),
            direction: 'out',
        })),
        ...(drawingsRes.data || []).map((d) => ({
            id: `drawing-${d.id}`,
            date: d.date,
            type: 'drawing',
            label: `Drawing — ${d.partners?.name || 'Partner'}`,
            sublabel: d.note || '—',
            amount: Number(d.amount),
            direction: 'out',
        })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    let balance = 0;
    const withBalance = transactions.map((t) => {
        balance += t.direction === 'in' ? t.amount : -t.amount;
        return { ...t, balance };
    });

    const totalIn = transactions.filter((t) => t.direction === 'in').reduce((s, t) => s + t.amount, 0);
    const totalOut = transactions.filter((t) => t.direction === 'out').reduce((s, t) => s + t.amount, 0);
    const totalReinvested = (purchasesRes.data || []).filter((p) => p.payment_source !== 'fresh_capital').reduce((s, p) => s + Number(p.total_price), 0);
    const totalFreshCapital = (purchasesRes.data || []).filter((p) => p.payment_source === 'fresh_capital').reduce((s, p) => s + Number(p.total_price), 0);
    const totalExpenses = (expensesRes.data || []).reduce((s, e) => s + Number(e.amount), 0);
    const totalDrawings = (drawingsRes.data || []).reduce((s, d) => s + Number(d.amount), 0);

    return NextResponse.json({
        transactions: withBalance.reverse(),
        summary: { totalIn, totalOut, balance: totalIn - totalOut, totalReinvested, totalFreshCapital, totalExpenses, totalDrawings },
    });
}

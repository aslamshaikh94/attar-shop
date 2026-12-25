'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Layout from '@/components/Layout';
import { ArrowDownLeft, ArrowUpRight, Banknote, RefreshCw, ReceiptText, Users, Landmark } from 'lucide-react';

function currency(v) {
    return `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}
function formatDate(v) {
    return new Date(`${v}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const TYPE_META = {
    sale:          { label: 'Sale',          color: 'text-[#19c875]', bg: 'bg-[#19c875]/10 border-[#19c875]/20',   icon: ArrowUpRight },
    purchase:      { label: 'Reinvested',    color: 'text-[#f4a6ba]', bg: 'bg-[#f4a6ba]/10 border-[#f4a6ba]/20',   icon: RefreshCw },
    fresh_capital: { label: 'Fresh Capital', color: 'text-[#d4b063]', bg: 'bg-[#d4b063]/10 border-[#d4b063]/20',   icon: Landmark },
    expense:       { label: 'Expense',       color: 'text-[#e07819]', bg: 'bg-[#e07819]/10 border-[#e07819]/20',   icon: ReceiptText },
    drawing:       { label: 'Drawing',       color: 'text-[#d8618e]', bg: 'bg-[#d8618e]/10 border-[#d8618e]/20',   icon: Users },
};

const FILTERS = ['All', 'Sale', 'Reinvested', 'Fresh Capital', 'Expense', 'Drawing'];

export default function CashFlow() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('All');

    useEffect(() => {
        fetch('/api/cashflow')
            .then((r) => r.json())
            .then((d) => { setData(d); setLoading(false); })
            .catch((e) => { setError(e.message); setLoading(false); });
    }, []);

    if (loading) return <Layout><div className="py-20 text-center text-[#aeb8c6]">Loading cash flow…</div></Layout>;

    const summary = data?.summary || {};
    const transactions = (data?.transactions || []).filter((t) => {
        if (filter === 'All') return true;
        const label = TYPE_META[t.type]?.label || '';
        return label.toLowerCase() === filter.toLowerCase();
    });

    const summaryCards = [
        { label: 'Cash collected', value: currency(summary.totalIn), sub: 'From all sales', color: 'text-[#19c875]', border: 'border-[#19c875]/20', icon: ArrowUpRight },
        { label: 'Reinvested', value: currency(summary.totalReinvested), sub: 'From profit', color: 'text-[#f4a6ba]', border: 'border-[#f4a6ba]/20', icon: RefreshCw },
        { label: 'Fresh Capital', value: currency(summary.totalFreshCapital), sub: 'New investment', color: 'text-[#d4b063]', border: 'border-[#d4b063]/20', icon: Landmark },
        { label: 'Expenses', value: currency(summary.totalExpenses), sub: 'Operating costs', color: 'text-[#e07819]', border: 'border-[#e07819]/20', icon: ReceiptText },
        { label: 'Drawings', value: currency(summary.totalDrawings), sub: 'Partner payouts', color: 'text-[#d8618e]', border: 'border-[#d8618e]/20', icon: Users },
    ];

    return (
        <Layout>
            <div className="space-y-6 pb-8">
                <div>
                    <div className="text-[11px] uppercase tracking-[0.28em] text-[#d4b063]">Finance</div>
                    <h1 className="mt-2 text-3xl font-semibold sm:text-4xl tracking-[-0.05em] text-[#f4f0ea]">Cash Flow</h1>
                    <p className="mt-1 text-sm text-[#aeb8c6]">Running balance of all money in and out of the shop.</p>
                </div>

                {error && <p className="text-sm text-red-400">{error}</p>}

                {/* Balance hero */}
                <div className="rounded-2xl border border-[#d4b063]/40 bg-[#171d2e] px-6 py-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <div className="text-[11px] uppercase tracking-[0.24em] text-[#d9c078]">Current cash balance</div>
                            <div className={`mt-2 text-4xl font-semibold tracking-tight ${summary.balance >= 0 ? 'text-[#19c875]' : 'text-[#f07878]'}`}>
                                {currency(summary.balance)}
                            </div>
                            <div className="mt-1 text-xs text-[#9ca9bc]">Cash in − (reinvested + expenses + drawings)</div>
                        </div>
                        <div className="flex gap-4 text-sm">
                            <div>
                                <div className="text-[10px] uppercase tracking-[0.18em] text-[#9aa8bd]">Total in</div>
                                <div className="mt-1 font-semibold text-[#19c875]">{currency(summary.totalIn)}</div>
                            </div>
                            <div>
                                <div className="text-[10px] uppercase tracking-[0.18em] text-[#9aa8bd]">Total out</div>
                                <div className="mt-1 font-semibold text-[#f07878]">{currency(summary.totalOut)}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Summary cards */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    {summaryCards.map((card) => {
                        const Icon = card.icon;
                        return (
                            <div key={card.label} className={`rounded-2xl border bg-[#111318] p-4 ${card.border}`}>
                                <div className="flex items-center justify-between">
                                    <div className="text-[10px] uppercase tracking-[0.18em] text-[#aaa69f]">{card.label}</div>
                                    <Icon className={`h-4 w-4 ${card.color}`} />
                                </div>
                                <div className={`mt-3 text-xl font-semibold ${card.color}`}>{card.value}</div>
                                <div className="mt-1 text-[10px] text-[#9ca9bc]">{card.sub}</div>
                            </div>
                        );
                    })}
                </div>

                {/* Transaction ledger */}
                <section className="rounded-2xl border border-[#242833] bg-[#111318] p-4 sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-xl text-[#f2eee7]">Transaction ledger</h2>
                        <div className="flex flex-wrap gap-2">
                            {FILTERS.map((f) => (
                                <button key={f} type="button" onClick={() => setFilter(f)}
                                    className={`rounded-full border px-3 py-1 text-xs transition ${filter === f ? 'border-[#d4b063] bg-[#d4b063] font-semibold text-[#15120a]' : 'border-[#30313b] bg-[#111218] text-[#aaa6a0] hover:border-[#d4b063]/50 hover:text-[#f4f0ea]'}`}>
                                    {f}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] border-collapse text-left">
                            <thead>
                                <tr className="border-b border-[#252832] text-[11px] text-[#d6d0c7]">
                                    <th className="px-2 py-3 font-medium">Date</th>
                                    <th className="px-2 py-3 font-medium">Type</th>
                                    <th className="px-2 py-3 font-medium">Description</th>
                                    <th className="px-2 py-3 text-right font-medium">Amount</th>
                                    <th className="px-2 py-3 text-right font-medium">Balance</th>
                                </tr>
                            </thead>
                            <tbody>
                                {transactions.map((t) => {
                                    const meta = TYPE_META[t.type];
                                    const Icon = meta.icon;
                                    return (
                                        <tr key={t.id} className="border-b border-[#20232b] text-sm last:border-0 hover:bg-white/[0.02]">
                                            <td className="whitespace-nowrap px-2 py-3 font-mono text-xs text-[#a4a3a0]">{formatDate(t.date)}</td>
                                            <td className="px-2 py-3">
                                                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${meta.bg} ${meta.color}`}>
                                                    <Icon className="h-3 w-3" />{meta.label}
                                                </span>
                                            </td>
                                            <td className="px-2 py-3">
                                                <div className="text-[#eeeae4]">{t.label}</div>
                                                <div className="text-[10px] text-[#8c8c92]">{t.sublabel}</div>
                                            </td>
                                            <td className={`whitespace-nowrap px-2 py-3 text-right font-semibold ${t.direction === 'in' ? 'text-[#19c875]' : 'text-[#f07878]'}`}>
                                                {t.direction === 'in' ? '+' : '−'}{currency(t.amount)}
                                            </td>
                                            <td className={`whitespace-nowrap px-2 py-3 text-right font-medium ${t.balance >= 0 ? 'text-[#f3efe9]' : 'text-[#f07878]'}`}>
                                                {currency(t.balance)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {transactions.length === 0 && (
                                    <tr><td colSpan={5} className="py-10 text-center text-sm text-[#9ca9bc]">No transactions found.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </Layout>
    );
}

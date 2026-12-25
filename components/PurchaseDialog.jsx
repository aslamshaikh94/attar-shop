'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X, Plus, Trash2 } from 'lucide-react';

function localDate() {
    const date = new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function emptyForm() {
    return { productId: '', productName: '', productType: 'Attar', productUnit: '', search: '', qty: '', unitPrice: '', sellingPrice: '', updateCost: true, dropdownOpen: false };
}

export default function PurchaseDialog({ open, onClose, onSaved, initialProductId, initialData }) {
    const [products, setProducts] = useState([]);
    const [loadingProducts, setLoadingProducts] = useState(false);
    const [stagedItems, setStagedItems] = useState([]);
    const [form, setForm] = useState(emptyForm());
    const [supplier, setSupplier] = useState('');
    const [date, setDate] = useState(localDate);
    const [note, setNote] = useState('');
    const [paymentSource, setPaymentSource] = useState('reinvested');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [formError, setFormError] = useState('');
    const dropdownRef = useRef(null);

    const isEditing = !!initialData;
    const selectedProduct = products.find((p) => String(p.id) === form.productId);
    const uniqueByName = products.filter((p, idx, arr) =>
        arr.findIndex((q) => q.name === p.name && q.type === p.type) === idx
    );
    const filteredProducts = uniqueByName.filter((p) =>
        `${p.name} ${p.type} ${p.category || ''}`.toLowerCase().includes(form.search.toLowerCase())
    );
    const sizeVariants = selectedProduct
        ? products.filter((p) => p.name === selectedProduct.name && p.type === selectedProduct.type)
        : [];
    const formTotal = (Number(form.qty) || 0) * (Number(form.unitPrice) || 0);
    const grandTotal = stagedItems.reduce((s, i) => s + i.total, 0) + formTotal;

    const resetAndClose = useCallback(() => {
        setStagedItems([]);
        setForm(emptyForm());
        setSupplier('');
        setDate(localDate());
        setNote('');
        setPaymentSource('reinvested');
        setError('');
        setFormError('');
        onClose();
    }, [onClose]);

    // Pre-fill when editing
    useEffect(() => {
        if (!open || !initialData) return;
        const product = products.find((p) => String(p.id) === String(initialData.product_id));
        setForm({
            productId: String(initialData.product_id),
            productName: product?.name || '',
            productType: product?.type || 'Attar',
            productUnit: product?.unit || '',
            search: '',
            qty: String(initialData.qty),
            unitPrice: String(initialData.unit_price),
            sellingPrice: String(product?.selling_price ?? ''),
            updateCost: false,
            dropdownOpen: false,
        });
        setStagedItems([]);
        setSupplier(initialData.supplier || '');
        setDate(initialData.date || localDate());
        setNote(initialData.note || '');
        setPaymentSource(initialData.payment_source || 'reinvested');
    }, [open, initialData, products]);

    // Close dropdown on outside click
    useEffect(() => {
        if (!open) return;
        function handleOutside(e) {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target))
                setForm((prev) => ({ ...prev, dropdownOpen: false }));
        }
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [open]);

    // Load products
    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        async function load() {
            setLoadingProducts(true);
            setError('');
            try {
                const res = await fetch('/api/products');
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Unable to load products');
                if (!cancelled) {
                    setProducts(data);
                    if (!initialData && initialProductId !== undefined) {
                        const p = data.find((item) => String(item.id) === String(initialProductId));
                        if (p) setForm((prev) => ({ ...prev, productId: String(p.id), productName: p.name, unitPrice: String(p.buying_price), sellingPrice: String(p.selling_price) }));
                    }
                }
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to load products');
            } finally {
                if (!cancelled) setLoadingProducts(false);
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [open, initialProductId, initialData]);

    // Escape key
    useEffect(() => {
        if (!open) return;
        function onKey(e) { if (e.key === 'Escape' && !saving) resetAndClose(); }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, saving, resetAndClose]);

    function selectProduct(product) {
        setForm((prev) => ({
            ...prev,
            productId: String(product.id),
            productName: product.name,
            productType: product.type,
            productUnit: product.unit || '',
            search: '',
            unitPrice: String(product.buying_price),
            sellingPrice: String(product.selling_price),
            dropdownOpen: false,
        }));
        setFormError('');
    }

    function handleAddItem() {
        setFormError('');
        if (!form.productName.trim()) { setFormError('Enter a product name.'); return; }
        if (!form.productUnit.trim()) { setFormError('Enter the size in ml.'); return; }
        if (!Number(form.qty) || Number(form.qty) <= 0) { setFormError('Enter a valid quantity.'); return; }
        if (form.unitPrice === '' || Number(form.unitPrice) < 0) { setFormError('Enter a valid cost.'); return; }

        const total = (Number(form.qty) || 0) * (Number(form.unitPrice) || 0);
        setStagedItems((prev) => [{
            productId: form.productId,
            productName: form.productName,
            productType: form.productType,
            productUnit: form.productUnit,
            qty: Number(form.qty),
            unitPrice: Number(form.unitPrice),
            sellingPrice: Number(form.sellingPrice) || 0,
            updateCost: form.updateCost,
            total,
        }, ...prev]);
        setForm(emptyForm());
    }

    async function savePurchase(e) {
        e.preventDefault();
        setError('');
        const currentItem = form.productName.trim() && form.productUnit.trim() && Number(form.qty) > 0
            ? [{
                productId: form.productId,
                productName: form.productName.trim(),
                productType: form.productType,
                productUnit: form.productUnit.trim(),
                qty: Number(form.qty),
                unitPrice: Number(form.unitPrice),
                sellingPrice: Number(form.sellingPrice) || 0,
                updateCost: form.updateCost,
                total: formTotal,
            }]
            : [];
        const allItems = [...stagedItems, ...currentItem];
        if (allItems.length === 0) { setError('Add at least one product.'); return; }
        if (!date) { setError('Date is required.'); return; }

        setSaving(true);
        try {
            if (isEditing) {
                const item = allItems[0];
                const res = await fetch(`/api/purchases?id=${initialData.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        product_id: item.productId ? Number(item.productId) : null,
                        product_name: item.productName,
                        product_type: item.productType,
                        product_unit: item.productUnit,
                        qty: item.qty,
                        unit_price: item.unitPrice,
                        total_price: item.total,
                        selling_price: form.sellingPrice ? Number(form.sellingPrice) : null,
                        supplier,
                        date,
                        note,
                        payment_source: paymentSource,
                    }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to update purchase');
            } else {
                const res = await fetch('/api/purchases', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        items: allItems.map((item) => ({
                            product_id: item.productId ? Number(item.productId) : null,
                            product_name: item.productName,
                            product_type: item.productType,
                            product_unit: item.productUnit,
                            qty: item.qty,
                            unit_price: item.unitPrice,
                            total_price: item.total,
                            selling_price: item.sellingPrice || null,
                            update_buying_price: item.updateCost,
                        })),
                        supplier,
                        date,
                        note,
                        payment_source: paymentSource,
                    }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to record purchase');
            }
            resetAndClose();
            onSaved?.();
            window.dispatchEvent(new Event('ledger:data-changed'));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to record purchase');
        } finally {
            setSaving(false);
        }
    }

    if (!open) return null;

    const inputCls = 'w-full rounded-xl border border-[#2b3040] bg-[#1a1b24] px-3.5 py-3 text-sm text-[#f4f0ea] outline-none transition placeholder:text-[#96939a] focus:border-[#d4b063]/70';
    const labelCls = 'mb-2 block text-xs font-medium text-[#c9c1b6]';

    return (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-3 sm:items-center sm:p-6">
            <button type="button" aria-label="Close" className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={resetAndClose} />
            <section role="dialog" aria-modal="true" aria-labelledby="purchase-dialog-title" className="relative z-10 my-auto w-full max-w-[710px] rounded-[22px] border border-[#28282f] bg-[#121318] shadow-2xl">
                <div className="p-5 sm:p-6">
                    <button type="button" aria-label="Close" onClick={resetAndClose} className="absolute right-5 top-5 rounded-md p-1 text-[#d7d2ca] transition hover:bg-white/10 hover:text-white">
                        <X className="h-5 w-5" />
                    </button>
                    <h2 id="purchase-dialog-title" className="pr-10 text-3xl font-semibold tracking-tight text-[#f4efe7]">
                        {isEditing ? 'Edit purchase' : 'Record a purchase'}
                    </h2>
                    <p className="mt-2 text-sm text-[#a9a39a]">Stock increases automatically for each added product.</p>

                    <form onSubmit={savePurchase} noValidate className="mt-6 space-y-5">

                        {/* Staged items list */}
                        {stagedItems.length > 0 && (
                            <div className="rounded-2xl border border-[#2b3040] bg-[#1a1b24] overflow-hidden">
                                <div className="px-4 py-2.5 border-b border-[#2b3040] flex items-center justify-between">
                                    <span className="text-xs font-semibold uppercase tracking-widest text-[#6b7280]">
                                        Added items ({stagedItems.length})
                                    </span>
                                    <span className="text-xs font-semibold text-[#d4b063]">
                                        ₹{stagedItems.reduce((s, i) => s + i.total, 0).toLocaleString('en-IN')}
                                    </span>
                                </div>
                                <ul className="divide-y divide-[#1e2030]">
                                    {stagedItems.map((item, idx) => (
                                        <li key={idx} className="flex items-center justify-between gap-3 px-4 py-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-[#f4f0ea] truncate">{item.productName}</p>
                                                <p className="text-xs text-[#6b7280]">
                                                    {item.productType && <span className="mr-1.5">{item.productType} ·</span>}
                                                    {item.productUnit && <span className="mr-1.5">{item.productUnit}ml ·</span>}
                                                    {item.qty} × ₹{Number(item.unitPrice).toLocaleString('en-IN')}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                <span className="text-sm font-semibold text-[#d4b063]">₹{item.total.toLocaleString('en-IN')}</span>
                                                <button type="button" onClick={() => setStagedItems((prev) => prev.filter((_, i) => i !== idx))} className="text-[#6b7280] hover:text-red-400 transition">
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {/* Product search dropdown */}
                        <div className="relative" ref={dropdownRef}>
                            <label className={labelCls}>Product</label>
                            <div className={`flex items-center gap-2 rounded-xl border bg-[#1a1b24] px-3.5 py-3 transition ${form.dropdownOpen ? 'border-[#d4b063]/70' : 'border-[#2b3040]'}`}>
                                <Search className="h-4 w-4 shrink-0 text-[#6b7280]" />
                                <input
                                    className="flex-1 bg-transparent text-sm text-[#f4f0ea] outline-none placeholder:text-[#96939a]"
                                    placeholder={loadingProducts ? 'Loading…' : selectedProduct ? selectedProduct.name : 'Search product…'}
                                    value={form.search}
                                    disabled={loadingProducts}
                                    onChange={(e) => setForm((prev) => ({ ...prev, search: e.target.value, dropdownOpen: true }))}
                                    onFocus={() => setForm((prev) => ({ ...prev, dropdownOpen: true }))}
                                />
                                {(form.search || selectedProduct) && (
                                    <button type="button" onClick={() => setForm(emptyForm())} className="text-[#6b7280] hover:text-[#f4f0ea]">
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                            {form.dropdownOpen && (
                                <ul className="absolute z-20 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-[#2b3040] bg-[#1a1b24] py-1 shadow-xl">
                                    {filteredProducts.length === 0 ? (
                                        <li className="px-4 py-3 text-sm text-[#9ca9bc]">No products match.</li>
                                    ) : filteredProducts.map((product) => {
                                        const variants = products.filter((q) => q.name === product.name && q.type === product.type);
                                        const isSelected = sizeVariants.some((v) => String(v.id) === form.productId) && selectedProduct?.name === product.name;
                                        return (
                                            <li key={product.id}>
                                                <button
                                                    type="button"
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                        const pick = variants[0];
                                                        setForm((prev) => ({ ...prev, productId: String(pick.id), productName: pick.name, productType: pick.type, productUnit: pick.unit || '', search: '', unitPrice: String(pick.buying_price), sellingPrice: String(pick.selling_price ?? ''), dropdownOpen: false }));
                                                        setFormError('');
                                                    }}
                                                    className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-white/5 ${isSelected ? 'bg-[#d4b063]/10 text-[#f4efe7]' : 'text-[#d6d0c7]'}`}
                                                >
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium">{product.name}</div>
                                                        <div className="text-[10px] text-[#8c8c92]">
                                                            {product.type}{product.category ? ` · ${product.category}` : ''}
                                                            {variants.length > 1 && <span className="ml-1.5 text-[#d4b063]/70">{variants.length} sizes</span>}
                                                        </div>
                                                    </div>
                                                    <div className="shrink-0 text-right">
                                                        <div className="text-xs font-semibold text-[#9ca9bc]">
                                                            {variants.length > 1 ? variants.map((v) => `${v.unit}ml`).join(', ') : `${Number(product.stock_qty)} ${product.unit}ml`}
                                                        </div>
                                                        {variants.length === 1 && <div className="text-[10px] text-[#6b7280]">cost ₹{Number(product.buying_price).toLocaleString('en-IN')}</div>}
                                                    </div>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        {/* Size picker */}
                        {sizeVariants.length > 1 && (
                            <div>
                                <label className={labelCls}>Size</label>
                                <div className="flex flex-wrap gap-2">
                                    {sizeVariants.map((v) => (
                                        <button
                                            key={v.id}
                                            type="button"
                                            onClick={() => setForm((prev) => ({ ...prev, productId: String(v.id), productName: v.name, productType: v.type, productUnit: v.unit || '', unitPrice: String(v.buying_price), sellingPrice: String(v.selling_price ?? '') }))}
                                            className={`rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                                                String(v.id) === form.productId
                                                    ? 'border-[#d4b063]/60 bg-[#d4b063]/10 text-[#d4b063]'
                                                    : 'border-[#2b3040] bg-[#1a1b24] text-[#96939a] hover:border-[#3a3f50] hover:text-[#f4f0ea]'
                                            }`}
                                        >
                                            {v.unit ? `${v.unit}ml` : 'Default'}
                                            <span className="ml-1.5 text-xs opacity-60">cost ₹{Number(v.buying_price).toLocaleString('en-IN')}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Product detail fields — same style as Add product */}
                        <div className="grid grid-cols-[1fr_auto_auto] gap-3">
                            <div>
                                <label className={labelCls}>Name</label>
                                <input
                                    className={inputCls}
                                    placeholder="e.g. Oud Al Shams"
                                    value={form.productName}
                                    onChange={(e) => setForm((prev) => {
                                        const productName = e.target.value;
                                        const match = products.find((p) =>
                                            p.name.trim().toLowerCase() === productName.trim().toLowerCase()
                                            && p.type === prev.productType
                                            && String(p.unit || '') === String(prev.productUnit || '')
                                        );
                                        return match
                                            ? { ...prev, productName, productId: String(match.id), unitPrice: String(match.buying_price), sellingPrice: String(match.selling_price ?? '') }
                                            : { ...prev, productName, productId: '' };
                                    })}
                                />
                            </div>
                            <div className="w-[120px]">
                                <label className={labelCls}>Type</label>
                                <select
                                    className={inputCls}
                                    value={form.productType}
                                    onChange={(e) => setForm((prev) => {
                                        const productType = e.target.value;
                                        const match = products.find((p) =>
                                            p.name.trim().toLowerCase() === prev.productName.trim().toLowerCase()
                                            && p.type === productType
                                            && String(p.unit || '') === String(prev.productUnit || '')
                                        );
                                        return match
                                            ? { ...prev, productType, productId: String(match.id), unitPrice: String(match.buying_price), sellingPrice: String(match.selling_price ?? '') }
                                            : { ...prev, productType, productId: '' };
                                    })}
                                >
                                    {['Attar', 'Perfume', 'Oud Oil', 'Bakhoor', 'Other'].map((t) => <option key={t}>{t}</option>)}
                                </select>
                            </div>
                            <div className="w-[90px]">
                                <label className={labelCls}>Size (ml)</label>
                                <input
                                    className={inputCls}
                                    placeholder="e.g. 50"
                                    value={form.productUnit}
                                    onChange={(e) => setForm((prev) => {
                                        const productUnit = e.target.value;
                                        const match = products.find((p) =>
                                            p.name.trim().toLowerCase() === prev.productName.trim().toLowerCase()
                                            && p.type === prev.productType
                                            && String(p.unit || '') === String(productUnit)
                                        );
                                        return match
                                            ? { ...prev, productUnit, productId: String(match.id), unitPrice: String(match.buying_price), sellingPrice: String(match.selling_price ?? '') }
                                            : { ...prev, productUnit, productId: '' };
                                    })}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                            <div>
                                <label className={labelCls}>Quantity</label>
                                <input
                                    className={inputCls}
                                    type="number" min="0.01" step="0.01"
                                    placeholder="0"
                                    value={form.qty}
                                    onChange={(e) => setForm((prev) => ({ ...prev, qty: e.target.value }))}
                                />
                            </div>
                            <div>
                                <label className={labelCls}>Cost per unit (₹)</label>
                                <input
                                    className={inputCls}
                                    type="number" min="0" step="0.01"
                                    placeholder="0.00"
                                    value={form.unitPrice}
                                    onChange={(e) => setForm((prev) => ({ ...prev, unitPrice: e.target.value }))}
                                />
                            </div>
                            <div>
                                <label className={labelCls}>Selling price (₹)</label>
                                <input
                                    className={inputCls}
                                    type="number" min="0" step="0.01"
                                    placeholder="0.00"
                                    value={form.sellingPrice}
                                    onChange={(e) => setForm((prev) => ({ ...prev, sellingPrice: e.target.value }))}
                                />
                            </div>
                        </div>

                        {/* Selling price + stock info when existing product selected */}
                        {selectedProduct && (
                            <div className="rounded-xl border border-[#2b3040] bg-[#0c0d12] px-4 py-3 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-[#9ca9bc]">Current stock</span>
                                    <span className="font-semibold text-[#19c875]">{Number(selectedProduct.stock_qty)} {selectedProduct.unit}ml → will increase by {Number(form.qty) || 0}</span>
                                </div>
                            </div>
                        )}

                        {!isEditing && (
                            <label className="flex cursor-pointer items-center gap-3 text-sm text-[#c9c1b6]">
                                <input type="checkbox" checked={form.updateCost} onChange={(e) => setForm((prev) => ({ ...prev, updateCost: e.target.checked }))} className="h-4 w-4 accent-[#d4b063]" />
                                Update product cost price to this purchase cost
                            </label>
                        )}

                        {formError && <p className="text-sm text-red-400">{formError}</p>}

                        {/* Add Item button */}
                        {!isEditing && (
                            <button
                                type="button"
                                onClick={handleAddItem}
                                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#3a3f50] py-3 text-sm text-[#96939a] transition hover:border-[#d4b063]/50 hover:text-[#d4b063]"
                            >
                                <Plus className="h-4 w-4" /> Add item
                            </button>
                        )}

                        {/* Shared fields */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={labelCls} htmlFor="purchase-supplier">Supplier</label>
                                <input id="purchase-supplier" className={inputCls} value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="e.g. Kannauj Attar House" />
                            </div>
                            <div>
                                <label className={labelCls} htmlFor="purchase-date">Date</label>
                                <input id="purchase-date" className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                            </div>
                        </div>

                        <div>
                            <label className={labelCls} htmlFor="purchase-note">Note</label>
                            <input id="purchase-note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Invoice no. / remarks" />
                        </div>

                        <div>
                            <label className="mb-2 block text-xs font-medium text-[#c9c1b6]">Payment source</label>
                            <div className="flex gap-3">
                                {[{ value: 'reinvested', label: 'Reinvested profit' }, { value: 'fresh_capital', label: 'Fresh capital' }].map(({ value, label }) => (
                                    <button key={value} type="button" onClick={() => setPaymentSource(value)}
                                        className={`flex-1 rounded-xl border py-3 text-sm font-medium transition ${paymentSource === value
                                            ? value === 'reinvested' ? 'border-[#19c875]/50 bg-[#19c875]/10 text-[#19c875]' : 'border-[#d4b063]/50 bg-[#d4b063]/10 text-[#d4b063]'
                                            : 'border-[#2b3040] bg-[#1a1b24] text-[#96939a] hover:border-[#3a3f50]'}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Grand total */}
                        <div className="flex items-center justify-between rounded-[20px] border border-[#5a4720] bg-[#211b10] px-5 py-4">
                            <div className="text-xs uppercase tracking-[0.18em] text-[#d4b66f]">
                                {stagedItems.length > 0 ? `Total (${stagedItems.length + (form.productId ? 1 : 0)} products)` : 'Purchase total'}
                            </div>
                            <div className="text-2xl font-semibold text-[#f5ead0]">₹{grandTotal.toLocaleString('en-IN')}</div>
                        </div>

                        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

                        <div className="-mx-5 -mb-5 flex justify-end gap-3 border-t border-[#24252c] px-5 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
                            <button type="button" onClick={resetAndClose} className="rounded-xl border border-[#353743] px-5 py-3 text-sm text-[#d3cfc9] transition hover:bg-white/5">
                                Cancel
                            </button>
                            <button type="submit" disabled={saving || loadingProducts || products.length === 0} className="rounded-xl bg-[#d4b063] px-5 py-3 text-sm font-semibold text-[#15120a] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                                {saving ? 'Saving…' : isEditing ? 'Save changes' : `Save purchase${stagedItems.length > 0 ? 's' : ''}`}
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </div>
    );
}

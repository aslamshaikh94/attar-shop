'use client';
import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
function localDate() {
    const date = new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}
export default function SaleDialog({ open, onClose, onSaved, initialProductId, initialData }) {
    const [products, setProducts] = useState([]);
    const [productId, setProductId] = useState('');
    const [search, setSearch] = useState('');
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const searchRef = useRef(null);
    const dropdownRef = useRef(null);
    const [qty, setQty] = useState('1');
    const [unitPrice, setUnitPrice] = useState('');
    const [customer, setCustomer] = useState('Walk-in');
    const [payment, setPayment] = useState('Cash');
    const [date, setDate] = useState(localDate);
    const [note, setNote] = useState('');
    const [loadingProducts, setLoadingProducts] = useState(false);
    // Pre-fill when editing
    useEffect(() => {
        if (!open || !initialData) return;
        setProductId(String(initialData.product_id));
        setQty(String(initialData.qty));
        setUnitPrice(String(initialData.unit_price));
        setCustomer(initialData.customer || 'Walk-in');
        setPayment(initialData.payment_method || 'Cash');
        setDate(initialData.date || localDate());
        setNote(initialData.note || '');
    }, [open, initialData]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const selectedProduct = products.find((product) => String(product.id) === productId);
    // Deduplicate dropdown by name+type — show each fragrance once
    const uniqueByName = products.filter((p, idx, arr) =>
        arr.findIndex((q) => q.name === p.name && q.type === p.type) === idx
    );
    const filteredProducts = uniqueByName.filter((p) =>
        `${p.name} ${p.type} ${p.category || ''}`.toLowerCase().includes(search.toLowerCase())
    );
    const sizeVariants = selectedProduct
        ? products.filter((p) => p.name === selectedProduct.name && p.type === selectedProduct.type)
        : [];
    const quantity = Number(qty) || 0;
    const price = Number(unitPrice) || 0;
    const total = quantity * price;
    const profit = quantity * (price - (Number(selectedProduct?.buying_price) || 0));
    const stockAvailable = Number(selectedProduct?.stock_qty) || 0;
    const overStock = selectedProduct && quantity > stockAvailable;
    useEffect(() => {
        if (!open) return;
        function handleOutside(e) {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target))
                setDropdownOpen(false);
        }
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [open]);
    useEffect(() => {
        if (!open)
            return;
        let cancelled = false;
        async function loadProducts() {
            setLoadingProducts(true);
            setError('');
            try {
                const response = await fetch('/api/products');
                const data = await response.json();
                if (!response.ok)
                    throw new Error(data.error || 'Unable to load products');
                if (!cancelled) {
                    const loadedProducts = data;
                    setProducts(loadedProducts);
                    if (initialProductId !== undefined) {
                        const product = loadedProducts.find((item) => String(item.id) === String(initialProductId));
                        setProductId(product ? String(product.id) : '');
                        setUnitPrice(product ? String(product.selling_price) : '');
                    }
                }
            }
            catch (loadError) {
                if (!cancelled) {
                    setError(loadError instanceof Error ? loadError.message : 'Unable to load products');
                }
            }
            finally {
                if (!cancelled)
                    setLoadingProducts(false);
            }
        }
        void loadProducts();
        return () => {
            cancelled = true;
        };
    }, [open, initialProductId]);
    useEffect(() => {
        if (!open)
            return;
        function handleKeyDown(event) {
            if (event.key === 'Escape' && !saving)
                onClose();
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onClose, saving]);
    function resetAndClose() {
        setProductId('');
        setSearch('');
        setDropdownOpen(false);
        setQty('1');
        setUnitPrice('');
        setCustomer('Walk-in');
        setPayment('Cash');
        setDate(localDate());
        setNote('');
        setError('');
        onClose();
        // don't reset productId/price here — parent controls initialData
    }
    async function saveSale(event) {
        event.preventDefault();
        setError('');
        setSaving(true);
        try {
            const method = initialData ? 'PATCH' : 'POST';
            const url = initialData ? `/api/sales?id=${initialData.id}` : '/api/sales';
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    product_id: Number(productId),
                    qty: quantity,
                    unit_price: price,
                    total_price: total,
                    customer,
                    date,
                    payment_method: payment,
                    note,
                }),
            });
            const data = await response.json();
            if (!response.ok)
                throw new Error(data.error || 'Failed to record sale');
            resetAndClose();
            onSaved?.();
            window.dispatchEvent(new Event('ledger:data-changed'));
        }
        catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'Failed to record sale');
        }
        finally {
            setSaving(false);
        }
    }
    if (!open)
        return null;
    const inputClassName = 'h-12 w-full rounded-xl border border-[#2b3040] bg-[#1a1b24] px-3.5 text-base text-[#f4f0ea] outline-none transition placeholder:text-[#96939a] focus:border-[#d4b063]/70';
    const labelClassName = 'mb-2 block text-sm font-medium text-[#c9c1b6]';
    return (<div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-3 sm:items-center sm:p-6">
      <button type="button" aria-label="Close sale form" className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={resetAndClose}/>
      <section role="dialog" aria-modal="true" aria-labelledby="sale-dialog-title" className="relative z-10 my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-[710px] overflow-y-auto rounded-[22px] border border-[#28282f] bg-[#121318] shadow-2xl sm:max-h-[calc(100dvh-3rem)]">
        <div className="p-5 sm:p-6">
          <button type="button" aria-label="Close sale form" onClick={resetAndClose} className="absolute right-5 top-5 rounded-md p-1 text-[#d7d2ca] transition hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5"/>
          </button>

          <h2 id="sale-dialog-title" className="pr-10 text-3xl font-semibold tracking-tight text-[#f4efe7]">
            {initialData ? 'Edit sale' : 'Record a sale'}
          </h2>
          <p className="mt-2 text-base text-[#a9a39a]">
            {initialData ? 'Update the sale details below.' : 'Stock reduces automatically. Profit = (price − cost) × qty.'}
          </p>

          <form onSubmit={saveSale} className="mt-6 space-y-5">
            <div className="relative" ref={dropdownRef}>
              <label className={labelClassName}>Fragrance</label>
              <div className={`flex h-12 items-center gap-2 rounded-xl border bg-[#1a1b24] px-3.5 transition ${
                dropdownOpen ? 'border-[#d4b063]/70' : 'border-[#2b3040]'
              }`}>
                <Search className="h-4 w-4 shrink-0 text-[#6b7280]" />
                <input
                  ref={searchRef}
                  className="flex-1 bg-transparent text-base text-[#f4f0ea] outline-none placeholder:text-[#96939a]"
                  placeholder={loadingProducts ? 'Loading…' : selectedProduct ? selectedProduct.name : 'Search fragrance…'}
                  value={search}
                  disabled={loadingProducts}
                  onChange={(e) => { setSearch(e.target.value); setDropdownOpen(true); }}
                  onFocus={() => setDropdownOpen(true)}
                />
                {(search || selectedProduct) && (
                  <button type="button" onClick={() => { setSearch(''); setProductId(''); setUnitPrice(''); searchRef.current?.focus(); }}
                    className="text-[#6b7280] hover:text-[#f4f0ea]">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {/* hidden native input for form validation */}
              <input type="text" required value={productId} onChange={() => {}} className="sr-only" aria-hidden="true" tabIndex={-1} />
              {dropdownOpen && (
                <ul className="absolute z-20 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-[#2b3040] bg-[#1a1b24] py-1 shadow-xl">
                  {filteredProducts.length === 0 ? (
                    <li className="px-4 py-3 text-sm text-[#9ca9bc]">No products match.</li>
                  ) : filteredProducts.map((product) => {
                    const selected = String(product.id) === productId || sizeVariants.some((v) => String(v.id) === String(product.id) && selectedProduct?.name === product.name);
                    const variants = products.filter((q) => q.name === product.name && q.type === product.type);
                    const low = variants.every((v) => Number(v.stock_qty) <= 4);
                    return (
                      <li key={product.id}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            // find all sizes for this name+type
                            const variants = products.filter((q) => q.name === product.name && q.type === product.type);
                            const pick = variants[0];
                            setProductId(String(pick.id));
                            setUnitPrice(String(pick.selling_price));
                            setSearch('');
                            setDropdownOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-white/5 ${
                            selected ? 'bg-[#d4b063]/10 text-[#f4efe7]' : 'text-[#d6d0c7]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{product.name}</div>
                            <div className="text-[10px] text-[#8c8c92]">
                              {product.type}{product.category ? ` · ${product.category}` : ''}
                              {variants.length > 1 && <span className="ml-1.5 text-[#d4b063]/70">{variants.length} sizes</span>}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className={`text-xs font-semibold ${low ? 'text-[#f4a6ba]' : 'text-[#9ca9bc]'}`}>
                              {variants.length > 1 ? variants.map((v) => `${v.unit}ml`).join(', ') : `${Number(product.stock_qty)} ${product.unit}`}
                            </div>
                            {variants.length === 1 && <div className="text-[10px] text-[#6b7280]">₹{Number(product.selling_price).toLocaleString('en-IN')}</div>}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Size picker — shown when selected product has siblings with same name */}
            {sizeVariants.length > 1 && (
              <div>
                <label className={labelClassName}>Size</label>
                <div className="flex flex-wrap gap-2">
                  {sizeVariants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => { setProductId(String(v.id)); setUnitPrice(String(v.selling_price)); }}
                      className={`rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                        String(v.id) === productId
                          ? 'border-[#d4b063]/60 bg-[#d4b063]/10 text-[#d4b063]'
                          : 'border-[#2b3040] bg-[#1a1b24] text-[#96939a] hover:border-[#3a3f50] hover:text-[#f4f0ea]'
                      }`}
                    >
                      {v.unit ? `${v.unit}ml` : 'Default'}
                      <span className="ml-1.5 text-xs opacity-60">₹{Number(v.selling_price).toLocaleString('en-IN')}</span>
                      <span className="ml-1.5 text-xs opacity-60">{Number(v.stock_qty)} in stock</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClassName} htmlFor="sale-quantity">Quantity</label>
                <input id="sale-quantity" className={inputClassName} type="number" min="0.01" step="0.01" value={qty} onChange={(event) => setQty(event.target.value)} required/>
                {overStock && (
                  <p className="mt-1.5 text-xs text-[#f4a6ba]">⚠ Only {stockAvailable} {selectedProduct?.unit || 'units'} in stock</p>
                )}
              </div>
              <div>
                <label className={labelClassName} htmlFor="sale-price">Price per unit (₹)</label>
                <input id="sale-price" className={inputClassName} type="number" min="0.01" step="0.01" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} required/>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClassName} htmlFor="sale-customer">Customer</label>
                <input id="sale-customer" className={inputClassName} value={customer} onChange={(event) => setCustomer(event.target.value)} placeholder="Walk-in"/>
              </div>
              <div>
                <label className={labelClassName} htmlFor="sale-payment">Payment</label>
                <select id="sale-payment" className={inputClassName} value={payment} onChange={(event) => setPayment(event.target.value)}>
                  <option>Cash</option>
                  <option>UPI</option>
                  <option>Card</option>
                  <option>Bank transfer</option>
                  <option>Credit</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClassName} htmlFor="sale-date">Date</label>
                <input id="sale-date" className={inputClassName} type="date" value={date} onChange={(event) => setDate(event.target.value)} required/>
              </div>
              <div>
                <label className={labelClassName} htmlFor="sale-note">Note</label>
                <input id="sale-note" className={inputClassName} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional"/>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-[20px] border border-[#5a4720] bg-[#211b10] px-5 py-4">
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-[#d4b66f]">Total</div>
                <div className="mt-2 text-2xl font-semibold text-[#f5ead0]">₹{total.toLocaleString('en-IN')}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-[#d4b66f]">Profit</div>
                <div className={`mt-2 text-2xl font-semibold ${profit >= 0 ? 'text-[#1ed579]' : 'text-[#f07878]'}`}>
                  ₹{profit.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

            <div className="-mx-5 -mb-5 flex justify-end border-t border-[#24252c] px-5 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
              <button type="submit" disabled={saving || loadingProducts || products.length === 0} className="rounded-xl bg-[#d4b063] px-5 py-3 text-sm font-semibold text-[#15120a] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? 'Saving…' : initialData ? 'Save changes' : 'Save sale'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>);
}

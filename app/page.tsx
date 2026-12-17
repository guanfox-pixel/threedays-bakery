'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  image_url: string;
  category: string;
  is_active: boolean;
  display_order?: number;
}

interface CartItem extends Product {
  quantity: number;
}

interface LookedUpOrder {
  id: number;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  pickup_type: string;
  pickup_date: string;
  total_amount: number;
  items: any[];
  note: string;
  status: string;
  payment_method?: string;
  transaction_id?: string;
}

interface CategorySetting {
  category_name: string;
  category_order?: number;
}

interface PickupLocation {
  id: number;
  name: string;
  address: string;
  pickup_time_slots: string;
  is_active: boolean;
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categorySettings, setCategorySettings] = useState<CategorySetting[]>([]);
  const [pickupLocations, setPickupLocations] = useState<PickupLocation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const [cart, setCart] = useState<{ [key: number]: number }>({});
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupType, setPickupType] = useState('到店自取 (復興店)');
  const [selectedLocationAddress, setSelectedLocationAddress] = useState<string>('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('14:00');
  const [isDateTimeLocked, setIsDateTimeLocked] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [dateError, setDateError] = useState<string>('');

  const [showLookupModal, setShowLookupModal] = useState(false);
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResults, setLookupResults] = useState<LookedUpOrder[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [showNoticeModal, setShowNoticeModal] = useState(false);

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lastOrderId, setLastOrderId] = useState<number | null>(null);
  const [lastOrderItems, setLastOrderItems] = useState<CartItem[]>([]);
  const [lastOrderAmount, setLastOrderAmount] = useState<number>(0);
  const [lastOrderDateTime, setLastOrderDateTime] = useState<string>('');
  const [linePayLoading, setLinePayLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const [paymentBanner, setPaymentBanner] = useState<{
    type: 'success' | 'cancelled' | 'failed';
    message: string;
    orderId?: string;
  } | null>(null);

  const [minDate, setMinDate] = useState('');
  const [maxDate, setMaxDate] = useState('');

  const parseLocalDate = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    const parts = dateStr.split('-');
    if (parts.length !== 3) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day);
  };

  const formatDateString = (d: Date): string => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const isClosedDay = (dateStr: string): boolean => {
    const d = parseLocalDate(dateStr);
    if (!d) return false;
    const day = d.getDay();
    return day === 0 || day === 1;
  };

  useEffect(() => {
    const today = new Date();
    today.setDate(today.getDate() + 2);

    while (today.getDay() === 0 || today.getDay() === 1) {
      today.setDate(today.getDate() + 1);
    }
    setMinDate(formatDateString(today));

    const max = new Date();
    max.setMonth(max.getMonth() + 1);
    setMaxDate(formatDateString(max));
  }, []);

  // 偵測 LINE Pay 刷卡導回網址參數
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const orderId = params.get('orderId') || undefined;
    const code = params.get('code');

    if (payment === 'success') {
      setPaymentBanner({
        type: 'success',
        orderId,
        message: `🎉 LINE Pay 付款成功！訂單${orderId ? ` #${orderId}` : ''} 已確認成立，我們將依預約時間為您準備。`,
      });
    } else if (payment === 'cancelled') {
      setPaymentBanner({
        type: 'cancelled',
        message: '您已取消 LINE Pay 付款。訂單已為您保留，您也可以點擊右上角「查詢預約訂單」確認狀態，或聯繫官方客服協助。',
      });
    } else if (payment === 'failed' || payment === 'error') {
      setPaymentBanner({
        type: 'failed',
        message: `⚠️ LINE Pay 付款未完成${code ? ` (錯誤代碼：${code})` : ''}，請稍後再試或聯繫 LINE 官方客服協助。`,
      });
    }

    if (payment) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [prodRes, catRes, locRes] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true),
        supabase.from('category_settings').select('*'),
        supabase.from('pickup_locations').select('*').eq('is_active', true),
      ]);

      if (prodRes.error) {
        setErrorMsg(`無法讀取商品：${prodRes.error.message}`);
      } else if (prodRes.data) {
        setProducts(prodRes.data);
      }

      if (catRes.data) setCategorySettings(catRes.data);
      if (locRes.data) setPickupLocations(locRes.data);
    } catch (err: any) {
      setErrorMsg(`連線例外：${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handlePickupTypeChange = (selectedName: string) => {
    setPickupType(selectedName);
    setDateError('');

    const matchedLoc = pickupLocations.find((loc) => loc.name === selectedName);

    if (matchedLoc) {
      setSelectedLocationAddress(matchedLoc.address || '');

      if (matchedLoc.pickup_time_slots) {
        const timeSlots = matchedLoc.pickup_time_slots.trim();
        const spaceIdx = timeSlots.indexOf(' ');

        if (spaceIdx !== -1) {
          const datePart = timeSlots.substring(0, spaceIdx);
          const timePart = timeSlots.substring(spaceIdx + 1);
          setPickupDate(datePart);
          setPickupTime(timePart);
        } else {
          setPickupTime(timeSlots);
        }

        setIsDateTimeLocked(true);
        return;
      }
    } else {
      setSelectedLocationAddress('');
    }

    setIsDateTimeLocked(false);
  };

  const handleLookupOrders = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupPhone.trim()) return alert('請輸入電話號碼！');

    setLookupLoading(true);
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('customer_phone', lookupPhone.trim())
        .or('is_deleted.is.null,is_deleted.eq.false')
        .order('id', { ascending: false });

      if (error) alert(`查詢失敗：${error.message}`);
      else setLookupResults(data || []);
    } catch (err: any) {
      alert(`查詢發生例外：${err.message}`);
    } finally {
      setLookupLoading(false);
    }
  };

  const updateCartQuantity = (productId: number, delta: number) => {
    setCart((prev) => {
      const currentQty = prev[productId] || 0;
      const newQty = Math.max(0, currentQty + delta);
      if (newQty === 0) {
        const newCart = { ...prev };
        delete newCart[productId];
        return newCart;
      }
      return { ...prev, [productId]: newQty };
    });
  };

  const cartItems: CartItem[] = products
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({ ...p, quantity: cart[p.id] }));

  const productSubtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const calculateDeliveryFee = (): number => {
    if (pickupType !== '宅配快遞' || productSubtotal <= 0) return 0;

    if (productSubtotal > 1000) return 290;
    if (productSubtotal > 500) return 220;
    return 160;
  };

  const deliveryFee = calculateDeliveryFee();
  const totalPrice = productSubtotal + deliveryFee;

  const categorizedProducts = products.reduce<{ [category: string]: Product[] }>((acc, product) => {
    const cat = product.category || '未分類';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(product);
    return acc;
  }, {});

  Object.keys(categorizedProducts).forEach((cat) => {
    categorizedProducts[cat].sort((a, b) => {
      const orderA = a.display_order ?? 999;
      const orderB = b.display_order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.id - b.id;
    });
  });

  const categoryOrderMap: { [cat: string]: number } = {};
  categorySettings.forEach((c) => {
    if (c.category_order !== undefined) {
      categoryOrderMap[c.category_name] = c.category_order;
    }
  });

  const sortedCategoryNames = Object.keys(categorizedProducts).sort((a, b) => {
    const orderA = categoryOrderMap[a] ?? 999;
    const orderB = categoryOrderMap[b] ?? 999;
    return orderA - orderB;
  });

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedDate = e.target.value;
    setDateError('');

    if (!selectedDate) {
      setPickupDate('');
      return;
    }

    if (isClosedDay(selectedDate)) {
      setDateError('⚠️ 週日與週一為公休日，無法安排取貨／寄送，請改選其他日期！');
      setPickupDate('');
      return;
    }

    if (minDate && selectedDate < minDate) {
      setDateError(`⚠️ 需提前至少 2 天預訂，最早可預約日期為：${minDate}`);
      setPickupDate('');
      return;
    }

    if (maxDate && selectedDate > maxDate) {
      setDateError(`⚠️ 僅接受預約一個月內之訂單，最晚可預約日期為：${maxDate}`);
      setPickupDate('');
      return;
    }

    setPickupDate(selectedDate);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (cartItems.length === 0) return alert('請至少選擇一項麵包商品！');

    if (productSubtotal < 200) {
      return alert('⚠️ 預訂金額未滿 200 元，無法送出預約！\n請直接至現場選購（12:00–13:00品項最齊全），或增加訂購數量。');
    }

    if (!customerName.trim() || !customerPhone.trim() || !pickupDate) {
      return alert('請完整填寫姓名、電話與有效的預約取貨日期！');
    }

    if (pickupType === '宅配快遞' && !deliveryAddress.trim()) {
      return alert('選擇宅配快遞時，請務必填寫宅配收件地址！');
    }

    if (!isDateTimeLocked && isClosedDay(pickupDate)) {
      return alert('⚠️ 週日與週一為公休日，無法安排取貨，請選擇其他日期！');
    }

    if (!isDateTimeLocked && minDate && pickupDate < minDate) {
      return alert(`⚠️ 預約失敗：取貨日需提前至少 2 天預訂！\n最早可預約日期為：${minDate}`);
    }

    if (!isDateTimeLocked && maxDate && pickupDate > maxDate) {
      return alert(`⚠️ 預約失敗：僅接受預約一個月內之訂單！\n最晚可預約日期為：${maxDate}`);
    }

    setSubmitting(true);

    const selectedTime = pickupTime || '14:00';
    const fullPickupDateTime = `${pickupDate.trim()} ${selectedTime.trim()}`;

    const finalNote = pickupType === '宅配快遞'
      ? `【宅配地址】：${deliveryAddress.trim()}${note.trim() ? `\n【備註】：${note.trim()}` : ''}`
      : selectedLocationAddress
      ? `【門市地址】：${selectedLocationAddress}${note.trim() ? `\n【備註】：${note.trim()}` : ''}`
      : note.trim();

    const snapshotItems = [...cartItems];

    try {
      const { data: insertedOrder, error } = await supabase
        .from('orders')
        .insert([
          {
            customer_name: customerName.trim(),
            customer_phone: customerPhone.trim(),
            pickup_type: pickupType,
            pickup_date: fullPickupDateTime,
            total_amount: totalPrice,
            items: cartItems.map((item) => ({
              id: item.id,
              name: item.name,
              price: item.price,
              quantity: item.quantity,
            })),
            note: finalNote,
            status: 'pending',
          },
        ])
        .select('id')
        .single();

      if (error) {
        alert(`❌ 預約失敗：${error.message}`);
      } else {
        fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            pickupType,
            pickupDate: fullPickupDateTime,
            items: cartItems,
            productSubtotal,
            deliveryFee,
            totalAmount: totalPrice,
            note: finalNote,
          }),
        }).catch((err) => console.error('推播失敗:', err));

        setLastOrderId(insertedOrder?.id ?? null);
        setLastOrderItems(snapshotItems);
        setLastOrderAmount(totalPrice);
        setLastOrderDateTime(fullPickupDateTime);
        setShowSuccessModal(true);

        setCart({});
        setCustomerName('');
        setCustomerPhone('');
        setDeliveryAddress('');
        setSelectedLocationAddress('');
        setPickupDate('');
        setPickupTime('14:00');
        setIsDateTimeLocked(false);
        setNote('');
        setDateError('');
        fetchData();
      }
    } catch (err: any) {
      alert(`系統例外錯誤: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartLinePay = async () => {
    if (!lastOrderId) {
      alert('找不到訂單編號，請聯繫 LINE 官方客服協助！');
      return;
    }

    setLinePayLoading(true);
    try {
      const res = await fetch('/api/linepay/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: lastOrderId,
          amount: lastOrderAmount,
          items: lastOrderItems,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.paymentUrl) {
        alert(`❌ 無法建立 LINE Pay 付款連結：${data.error || '請稍後再試或改用官方客服轉帳'}`);
        return;
      }

      window.location.href = data.paymentUrl;
    } catch (err: any) {
      alert(`連線例外錯誤：${err.message}`);
    } finally {
      setLinePayLoading(false);
    }
  };

  const handleCopyAmount = () => {
    navigator.clipboard.writeText(lastOrderAmount.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="min-h-screen text-stone-800 p-3 sm:p-6 md:p-12 bg-stone-50 overflow-x-hidden flex flex-col justify-between">
      <div>
        <header className="-mx-3 -mt-3 sm:mx-auto sm:mt-0 max-w-5xl text-center mb-6 md:mb-10 flex flex-col items-center relative">
          <div className="w-full flex justify-end mb-2 px-3">
            <button
              onClick={() => {
                setShowLookupModal(true);
                setLookupResults(null);
              }}
              className="bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold px-3.5 py-1.5 rounded-full shadow-sm flex items-center space-x-1.5 transition"
            >
              <span>🔍 查詢預約訂單</span>
            </button>
          </div>

          <div className="w-full sm:max-w-md md:max-w-lg">
            <img
              src="/logo.png"
              alt="三日酵 THREEDAYS"
              className="w-full h-auto block object-cover drop-shadow-sm mb-3"
            />
          </div>
          
          <p className="text-xs md:text-sm font-semibold text-stone-600 bg-white/80 backdrop-blur-sm px-4 py-1 rounded-full border border-stone-200/80 shadow-xs mx-3">
            熱量就該浪費在美好的菠蘿上
          </p>
        </header>

        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
          <section className="lg:col-span-2 space-y-8">
            {loading && <p className="text-stone-400 animate-pulse text-sm">載入麵包品項中...</p>}
            {errorMsg && <p className="text-red-500 font-semibold text-sm">{errorMsg}</p>}

            {!loading && !errorMsg && products.length === 0 && (
              <p className="text-stone-400 text-sm bg-white p-4 rounded-xl text-center border border-stone-200">
                目前尚無上架商品，請至後台新增！
              </p>
            )}

            {!loading &&
              sortedCategoryNames.map((categoryName) => (
                <div key={categoryName} className="space-y-3">
                  <h2 className="text-lg md:text-xl font-bold text-amber-950 border-b border-amber-300/80 pb-2 flex items-center bg-white px-3 py-1.5 rounded-lg border border-stone-200">
                    <span>{categoryName}</span>
                  </h2>

                  <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6">
                    {categorizedProducts[categoryName].map((item) => {
                      const qty = cart[item.id] || 0;
                      return (
                        <div
                          key={item.id}
                          className="bg-white rounded-xl md:rounded-2xl overflow-hidden shadow-sm border border-stone-200 flex flex-col justify-between hover:shadow-md transition"
                        >
                          <div>
                            {item.image_url ? (
                              <div
                                onClick={() => setPreviewImage(item.image_url)}
                                className="w-full h-28 sm:h-36 md:h-40 overflow-hidden cursor-zoom-in relative group"
                                title="點擊放大檢視圖片"
                              >
                                <img
                                  src={item.image_url}
                                  alt={item.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                />
                                <div className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-semibold">
                                  🔍 點擊放大
                                </div>
                              </div>
                            ) : (
                              <div className="w-full h-28 sm:h-36 md:h-40 bg-stone-100 flex items-center justify-center text-stone-400 text-xs">
                                尚無圖片
                              </div>
                            )}

                            <div className="p-2.5 sm:p-4">
                              <h3 className="text-sm sm:text-base font-bold text-stone-900 leading-snug break-words">
                                {item.name}
                              </h3>
                              <p className="text-stone-500 text-xs mt-1 leading-relaxed break-words whitespace-pre-line">
                                {item.description || '新鮮美味手作'}
                              </p>
                              <div className="flex justify-between items-center mt-2">
                                <span className="text-amber-900 font-bold text-sm sm:text-base">
                                  ${item.price} 元
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="p-2.5 sm:p-4 pt-0 flex items-center justify-between">
                            <span className="text-[10px] sm:text-xs text-stone-500 hidden sm:inline">
                              數量：
                            </span>
                            <div className="flex items-center space-x-1.5 sm:space-x-2 w-full sm:w-auto justify-between sm:justify-end">
                              <button
                                onClick={() => updateCartQuantity(item.id, -1)}
                                className="w-6 h-6 sm:w-8 sm:h-8 rounded bg-stone-100 text-stone-700 font-bold hover:bg-stone-200 text-xs sm:text-sm flex items-center justify-center"
                              >
                                -
                              </button>
                              <span className="w-5 text-center font-bold text-xs sm:text-sm">
                                {qty}
                              </span>
                              <button
                                onClick={() => updateCartQuantity(item.id, 1)}
                                className="w-6 h-6 sm:w-8 sm:h-8 rounded bg-amber-800 text-white font-bold hover:bg-amber-900 text-xs sm:text-sm flex items-center justify-center"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
          </section>

          <section className="space-y-6 h-fit sticky top-6">
            <div className="bg-amber-50 p-5 rounded-2xl border border-amber-200 shadow-sm text-stone-800 space-y-4">
              <h3 className="font-bold text-amber-950 text-base flex items-center border-b border-amber-200/60 pb-2">
                <span className="mr-1.5">📌</span> 預訂注意事項
              </h3>

              <div className="space-y-3 text-xs text-stone-700 leading-relaxed">
                <div className="font-bold text-rose-800 bg-rose-50 p-2.5 rounded-lg border border-rose-200 text-center space-y-0.5">
                  <p>🔸 不接受當日預訂</p>
                  <p>🔸 當日請直接至現場購買</p>
                </div>

                <div className="space-y-1 pt-1">
                  <p className="font-bold text-amber-950">
                    ▪ 消費滿 200 元，請於 2 天前完成預訂；付款完成後才算訂單成立。
                  </p>
                </div>

                <div className="space-y-0.5">
                  <p className="font-bold text-amber-950">▪ 預訂未滿 200 元，請直接至現場選購。</p>
                  <p className="pl-3 text-stone-600 font-medium">（12:00–13:00 品項最齊全）</p>
                </div>

                <div className="bg-white/80 p-3 rounded-xl border border-amber-300/80 space-y-2">
                  <p className="font-bold text-amber-950 flex items-center">
                    🚚 宅配運費說明：
                  </p>
                  
                  <div className="space-y-1 pl-1">
                    <p className="font-bold text-amber-900">📦 麵包冷凍宅配運費：</p>
                    <ul className="pl-3 text-stone-600 space-y-0.5 text-[11px]">
                      <li>• 訂購金額 0～500 元……運費 160 元</li>
                      <li>• 訂購金額 501～1000 元……運費 220 元</li>
                      <li>• 訂購金額 1000～2000 元……運費 290 元</li>
                    </ul>
                  </div>
                </div>

                <div className="space-y-0.5 bg-amber-100/60 p-2 rounded-lg border border-amber-200/80">
                  <p className="font-bold text-amber-900">
                    ▪ 訂單送出後，可直接使用 LINE Pay 線上付款，或點擊客服核對訂單並取得匯款帳號；付款完成後才算完成訂單。
                  </p>
                </div>

                <hr className="border-amber-200/60 my-2" />

                <div className="space-y-1 text-[11px] text-stone-800">
                  <p className="font-bold text-stone-900">⏰ 取餐時段：</p>
                  <p className="pl-2">• 14:00–18:00 ｜ 櫃檯取餐</p>
                  <p className="pl-2">• 18:00–00:00 ｜ 無人商店（冷藏保存）取餐</p>
                </div>
              </div>

              <a
                href="[https://line.me/R/ti/p/@399mteem](https://line.me/R/ti/p/@399mteem)"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#06C755] hover:bg-[#05b34c] text-white py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center space-x-2 shadow-sm transition transform active:scale-95"
              >
                <span>點擊加入 LINE 官方客服對談</span>
              </a>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-stone-200">
              <div className="flex justify-between items-center mb-2">
                <h2 className="text-lg md:text-xl font-bold text-amber-950">🛒 預約結帳單</h2>
                <button
                  type="button"
                  onClick={() => setShowNoticeModal(true)}
                  className="text-xs font-bold text-amber-800 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200/80 transition flex items-center space-x-1"
                >
                  <span>📖 訂購與配送須知</span>
                </button>
              </div>
              <p className="text-xs font-bold text-rose-700 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200/80 mb-4">
                ※ 僅接受預約一個月內之訂單
              </p>

              {cartItems.length === 0 ? (
                <p className="text-stone-400 text-xs sm:text-sm py-4 text-center">尚未選擇任何麵包品項</p>
              ) : (
                <div className="divide-y divide-stone-100 mb-4">
                  {cartItems.map((item) => (
                    <div key={item.id} className="py-2 flex justify-between text-xs sm:text-sm">
                      <span>
                        {item.name} x {item.quantity}
                      </span>
                      <span className="font-semibold text-amber-900">
                        ${item.price * item.quantity}
                      </span>
                    </div>
                  ))}

                  <div className="pt-3 space-y-1">
                    <div className="flex justify-between text-xs text-stone-600">
                      <span>商品小計：</span>
                      <span>${productSubtotal} 元</span>
                    </div>
                    {pickupType === '宅配快遞' && (
                      <div className="flex justify-between text-xs text-amber-900 font-medium">
                        <span>🚚 宅配運費：</span>
                        <span>+${deliveryFee} 元</span>
                      </div>
                    )}
                    <div className="pt-2 flex justify-between font-bold text-sm sm:text-base text-amber-950 border-t border-stone-200">
                      <span>總計金額：</span>
                      <span>${totalPrice} 元</span>
                    </div>
                  </div>
                </div>
              )}

              {productSubtotal > 0 && productSubtotal < 200 && (
                <div className="bg-rose-50 text-rose-700 text-xs p-2.5 rounded-lg border border-rose-200 mb-3 font-medium">
                  ⚠️ 預訂金額未滿 200 元（目前 ${productSubtotal} 元），無法線上預約，請至現場購買或加購商品。
                </div>
              )}

              <form onSubmit={handleSubmitOrder} className="space-y-3 mt-4 pt-4 border-t border-stone-200">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">訂購人姓名 *</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="王小明"
                    className="w-full p-2 border border-stone-300 rounded-lg text-xs sm:text-sm bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">聯絡電話 *</label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0912345678"
                    className="w-full p-2 border border-stone-300 rounded-lg text-xs sm:text-sm bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">取貨方式 *</label>
                  <select
                    value={pickupType}
                    onChange={(e) => handlePickupTypeChange(e.target.value)}
                    className="w-full p-2 border border-stone-300 rounded-lg text-xs sm:text-sm bg-white"
                  >
                    <option value="到店自取 (復興店)">到店自取 (復興店)</option>
                    
                    {pickupLocations.map((loc) => (
                      <option key={loc.id} value={loc.name}>
                        {loc.name}{loc.pickup_time_slots ? ` — ${loc.pickup_time_slots}` : ''}
                      </option>
                    ))}

                    <option value="宅配快遞">宅配快遞</option>
                  </select>

                  {selectedLocationAddress && (
                    <div className="mt-2 p-2.5 bg-amber-50/80 rounded-lg border border-amber-200 text-xs text-amber-950 font-medium flex items-start space-x-1 animate-fadeIn">
                      <span className="shrink-0">📍</span>
                      <span><strong>門市地址：</strong>{selectedLocationAddress}</span>
                    </div>
                  )}
                </div>

                {pickupType === '宅配快遞' && (
                  <div className="animate-fadeIn">
                    <label className="block text-xs font-medium text-amber-900 mb-1">
                      🚚 宅配收件地址 *
                    </label>
                    <input
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="請輸入完整的縣市、區域與街道門牌"
                      className="w-full p-2 border border-amber-400 rounded-lg text-xs sm:text-sm bg-amber-50/50 focus:bg-white"
                      required
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      {pickupType === '宅配快遞' ? '預計寄送日 *' : '預約取貨日 *'}
                      {isDateTimeLocked && <span className="text-amber-800 text-[10px] ml-1 font-bold">(固定)</span>}
                    </label>
                    <input
                      type="date"
                      min={minDate}
                      max={maxDate}
                      value={pickupDate}
                      onChange={handleDateChange}
                      disabled={isDateTimeLocked}
                      className={`w-full p-2 border rounded-lg text-xs sm:text-sm ${
                        isDateTimeLocked
                          ? 'bg-stone-100 text-stone-600 font-bold cursor-not-allowed border-amber-300'
                          : dateError
                          ? 'border-rose-500 bg-rose-50'
                          : 'border-stone-300 bg-white'
                      }`}
                      required
                    />
                    {dateError && !isDateTimeLocked && (
                      <p className="text-[11px] text-rose-600 font-bold mt-1 bg-rose-50 p-1.5 rounded border border-rose-200">
                        {dateError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      {pickupType === '宅配快遞' ? '希望送達時間 *' : '取貨時間區間 *'}
                      {isDateTimeLocked && <span className="text-amber-800 text-[10px] ml-1 font-bold">(固定)</span>}
                    </label>

                    {isDateTimeLocked ? (
                      <input
                        type="text"
                        value={pickupTime}
                        disabled
                        className="w-full p-2 border border-amber-300 rounded-lg text-xs sm:text-sm bg-stone-100 text-stone-600 font-bold cursor-not-allowed"
                      />
                    ) : (
                      <select
                        value={pickupTime}
                        onChange={(e) => setPickupTime(e.target.value)}
                        className="w-full p-2 border border-stone-300 rounded-lg text-xs sm:text-sm bg-white"
                        required
                      >
                        <option value="14:00">14:00</option>
                        <option value="15:00">15:00</option>
                        <option value="16:00">16:00</option>
                        <option value="17:00">17:00</option>
                        <option value="18:00">18:00</option>
                        <option value="19:00">19:00</option>
                        <option value="20:00">20:00</option>
                        <option value="21:00">21:00</option>
                        <option value="22:00">22:00</option>
                        <option value="23:00">23:00</option>
                        <option value="00:00">00:00</option>
                      </select>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">備註說明</label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="如有特殊需求請註明"
                    className="w-full p-2 border border-stone-300 rounded-lg text-xs sm:text-sm bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || cartItems.length === 0 || productSubtotal < 200 || !pickupDate}
                  className="w-full bg-amber-800 text-white py-3 rounded-lg font-bold text-xs sm:text-sm hover:bg-amber-900 transition disabled:bg-stone-300 mt-2 shadow-sm"
                >
                  {submitting ? '送出預約中...' : '送出麵包預約單'}
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>

      {/* 🌟 店家營業資訊與統編頁尾 */}
      <footer className="max-w-5xl mx-auto w-full mt-12 pt-6 border-t border-stone-200/80 text-center text-xs text-stone-500 space-y-1">
        <p className="font-semibold text-stone-700">三日酵麵包店 ｜ 統編：85488235</p>
        <p className="text-[11px] text-stone-400">© {new Date().getFullYear()} THREEDAYS BAKERY. All Rights Reserved.</p>
      </footer>

      {/* LINE Pay 付款結果提示彈窗 Modal */}
      {paymentBanner && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white p-6 rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 text-center space-y-4">
            <div
              className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto text-3xl ${
                paymentBanner.type === 'success'
                  ? 'bg-emerald-100 text-emerald-700'
                  : paymentBanner.type === 'cancelled'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              {paymentBanner.type === 'success' ? '✅' : paymentBanner.type === 'cancelled' ? '⚠️' : '❌'}
            </div>
            <h3 className="text-lg font-bold text-amber-950">
              {paymentBanner.type === 'success'
                ? 'LINE Pay 付款成功！'
                : paymentBanner.type === 'cancelled'
                ? '已取消 LINE Pay 付款'
                : '付款未完成'}
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{paymentBanner.message}</p>
            <div className="space-y-2 pt-2">
              {paymentBanner.type !== 'success' && (
                <a
                  href="[https://line.me/R/ti/p/@399mteem](https://line.me/R/ti/p/@399mteem)"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-[#06C755] hover:bg-[#05b34c] text-white py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center shadow-sm transition"
                >
                  <span>💬 聯繫 LINE 官方客服協助</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setPaymentBanner(null)}
                className="w-full bg-amber-800 hover:bg-amber-900 text-white py-2.5 rounded-xl font-bold text-xs sm:text-sm transition"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 訂購與配送須知彈窗 Modal */}
      {showNoticeModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white p-6 rounded-2xl max-w-xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-stone-200">
            <div className="flex justify-between items-center border-b pb-3 mb-4 sticky top-0 bg-white z-10">
              <h3 className="font-bold text-amber-950 text-base flex items-center space-x-1.5">
                <span>📖 訂購與配送須知</span>
              </h3>
              <button
                onClick={() => setShowNoticeModal(false)}
                className="text-stone-400 hover:text-stone-600 font-bold text-xl leading-none"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6 text-xs sm:text-sm text-stone-700 leading-relaxed">
              <section className="space-y-2">
                <h4 className="font-bold text-amber-950 text-sm border-l-4 border-amber-800 pl-2">
                  【訂購與配送須知】
                </h4>
                <div className="space-y-2 bg-stone-50 p-3 rounded-xl border border-stone-200 text-stone-600">
                  <p className="font-semibold text-stone-900">一、配送方式與收貨須知</p>
                  <ul className="list-disc pl-5 space-y-1 text-xs">
                    <li><strong>宅配訂單：</strong> 全程採冷凍宅配，確保商品品質與風味。</li>
                    <li><strong>外送訂單：</strong> 採常溫配送，建議收到商品後儘早食用，並依商品保存方式妥善保存。</li>
                    <li>請務必填寫正確的收件地址及聯絡電話。宅配訂單請確保到貨當日有收件人，或事先確認管理室具備冷凍保存設備，以避免商品失溫。</li>
                    <li>若因收件人拒收、地址填寫錯誤或無人收貨，導致商品失溫或變質，恕無法提供退款或重新寄送。</li>
                  </ul>
                </div>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-amber-950 text-sm border-l-4 border-rose-800 pl-2">
                  【退換貨政策】
                </h4>
                <div className="space-y-2 bg-rose-50/50 p-3 rounded-xl border border-rose-200 text-stone-600 text-xs">
                  <p>• 本店販售之菠蘿麵包及奶油等商品，屬於易於腐敗、保存期限較短之食品，依《消費者保護法》第19條及相關規定，排除適用7日解除權之合理例外情事。</p>
                  <p>• 商品一經出貨，除商品本身瑕疵或配送過程中發生失溫等可歸責於本店或物流之情形外，恕不接受退換貨。</p>
                  
                  <div className="bg-white p-2.5 rounded-lg border border-rose-200 space-y-1">
                    <p className="font-bold text-rose-900">🚨 商品異常處理：</p>
                    <p>收到商品後請立即開箱確認。若發現因物流配送問題造成奶油融化、商品嚴重壓毀等情形，請於收件後 24 小時內提供以下資料並聯繫客服：</p>
                    <ol className="list-decimal pl-5 font-medium text-stone-800 space-y-0.5 mt-1">
                      <li>紙箱外觀及物流託運單照片。</li>
                      <li>商品外觀照片或影片。</li>
                    </ol>
                    <p className="text-[11px] text-stone-500 pt-1">本店確認後將盡速協助處理。</p>
                  </div>
                </div>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-amber-950 text-sm border-l-4 border-amber-800 pl-2">
                  【美味食用與保存建議】
                </h4>
                <p className="text-xs text-stone-500">為了讓每一份商品都能呈現最佳風味，建議依照以下方式保存及加熱。</p>

                <div className="space-y-3 pt-1">
                  <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 space-y-1 text-xs">
                    <p className="font-bold text-amber-950">一、建議加熱方式</p>
                    <p>建議使用烤箱、氣炸鍋或平底鍋，使用前請先預熱至 160～180°C，約 3 分鐘。</p>
                    <div className="bg-white p-2 rounded-lg border border-amber-200/80 mt-1 space-y-0.5">
                      <p className="font-semibold text-amber-900">🔥 各商品建議回烤時間：</p>
                      <ul className="pl-3 space-y-0.5 text-stone-600">
                        <li>• 包餡菠蘿：6～8 分鐘</li>
                        <li>• 鹽奶油卷：4～5 分鐘</li>
                        <li>• 原味菠蘿：4～5 分鐘</li>
                        <li>• 冰火菠蘿：建議當日食用</li>
                        <li>• 吐司系列：退冰後即可食用。</li>
                      </ul>
                    </div>
                    <p className="text-[11px] text-stone-400 pt-0.5">※ 實際加熱時間可依設備功率及個人喜好調整。</p>
                  </div>

                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 space-y-1 text-xs">
                    <p className="font-bold text-stone-900">二、商品保存方式</p>
                    <ul className="pl-3 space-y-0.5 text-stone-600">
                      <li>• 一般室溫（25°C以下）：建議保存 1 天。</li>
                      <li>• 冷凍保存：建議保存 7 天。</li>
                      <li>• 吐司系列：密封保存，室溫可保存 3 天。</li>
                    </ul>
                    <p className="text-[11px] text-stone-400 pt-0.5">※ 需密封保存，以維持商品口感。</p>
                  </div>

                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 space-y-1 text-xs">
                    <p className="font-bold text-stone-900">三、食用注意事項</p>
                    <ol className="list-decimal pl-5 space-y-1 text-stone-600">
                      <li><strong>回烤前請先解凍：</strong> 建議前一晚將冷凍商品移至冷藏退冰，或於食用前放置室溫退冰。</li>
                      <li><strong>包餡商品：</strong> 包餡菠蘿建議當天食用完畢，若未食用完畢，請放入冷凍保存。</li>
                      <li><strong>菠蘿系列：</strong> 菠蘿系列建議隔日食用前再次回烤，才能恢復接近當天出爐的口感。因菠蘿外皮容易受潮，回烤後風味更佳。</li>
                      <li><strong>加熱設備：</strong> 不建議使用微波爐及電鍋加熱，以免商品受潮，影響外皮酥脆度及整體口感。</li>
                    </ol>
                  </div>
                </div>
              </section>

              <div className="text-center pt-3 border-t border-stone-200 text-amber-950 font-semibold text-xs">
                感謝您的支持與喜愛，希望每一份烘焙都能為您帶來美好的味覺體驗。
              </div>
            </div>

            <div className="mt-6 pt-2">
              <button
                type="button"
                onClick={() => setShowNoticeModal(false)}
                className="w-full bg-amber-800 hover:bg-amber-900 text-white py-2.5 rounded-xl font-bold text-xs sm:text-sm transition shadow-sm"
              >
                我已瞭解並同意說明
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 預約成功彈窗 Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white p-6 rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 text-center">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center mx-auto mb-3 text-2xl font-bold">
              🎉
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-amber-950 mb-2 leading-snug">
              請至官方帳號留下姓名電話，確認訂單（需轉帳完成後成立訂單）
            </h3>
            
            <p className="text-xs text-stone-600 mb-3 font-semibold">
              {lastOrderId ? `訂單編號：#${lastOrderId} ｜ ` : ''}
              📅 預約日期與時間：<span className="text-amber-900 font-bold">{lastOrderDateTime}</span>
            </p>

            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 mb-4">
              <p className="text-xs text-stone-600">本次預約應付總金額：</p>
              <div className="flex items-center justify-center space-x-2 mt-1">
                <span className="text-2xl font-extrabold text-amber-950">${lastOrderAmount} 元</span>
                <button
                  type="button"
                  onClick={handleCopyAmount}
                  className="bg-amber-800 hover:bg-amber-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg transition"
                >
                  {copied ? '✅ 已複製' : '📋 複製金額'}
                </button>
              </div>
            </div>

            <p className="text-xs text-stone-500 mb-4 leading-relaxed">
              可直接點擊下方「LINE Pay 線上付款」自動帶入金額完成刷卡；若選擇轉帳，請聯繫 LINE 官方客服確認訂單！
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleStartLinePay}
                disabled={linePayLoading || !lastOrderId}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-stone-300 text-white py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center space-x-2 shadow-sm transition"
              >
                <span>
                  {linePayLoading
                    ? '連線 LINE Pay 中...'
                    : `💳 立即前往 LINE Pay 線上付款 ($${lastOrderAmount} 元)`}
                </span>
              </button>

              <a
                href="[https://line.me/R/ti/p/@399mteem](https://line.me/R/ti/p/@399mteem)"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-[#06C755] hover:bg-[#05b34c] text-white py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center space-x-2 shadow-sm transition"
              >
                <span>💬 聯繫 LINE 官方客服對話</span>
              </a>

              <button
                type="button"
                onClick={() => setShowSuccessModal(false)}
                className="w-full bg-stone-100 hover:bg-stone-200 text-stone-600 py-2 rounded-xl text-xs font-semibold mt-1"
              >
                關閉視窗
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 電話查詢預約訂單彈窗 Modal */}
      {showLookupModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white p-6 rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-stone-200">
            <div className="flex justify-between items-center border-b pb-3 mb-4">
              <h3 className="font-bold text-amber-950 text-base flex items-center">
                <span>🔍 查詢您的預約訂單</span>
              </h3>
              <button
                onClick={() => setShowLookupModal(false)}
                className="text-stone-400 hover:text-stone-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleLookupOrders} className="flex gap-2 mb-4">
              <input
                type="tel"
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                placeholder="請輸入訂購時留的電話號碼"
                className="flex-1 p-2.5 border border-stone-300 rounded-xl text-xs sm:text-sm bg-white"
                required
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="bg-amber-800 hover:bg-amber-900 text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition disabled:bg-stone-300"
              >
                {lookupLoading ? '查詢中...' : '查詢'}
              </button>
            </form>

            {lookupResults !== null && (
              <div className="space-y-3 pt-2">
                {lookupResults.length === 0 ? (
                  <p className="text-center text-stone-500 text-xs py-6 bg-stone-50 rounded-xl border border-stone-200">
                    查無電話相符的預約紀錄，請確認電話是否正確！
                  </p>
                ) : (
                  lookupResults.map((order) => {
                    const isShipped = order.status === 'completed' || order.status === '已確認訂單' || order.status === '已出貨';
                    const isDelivery = order.pickup_type === '宅配快遞';
                    const isLinePay = order.payment_method === 'linepay';

                    return (
                      <div
                        key={order.id}
                        className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-2 text-xs"
                      >
                        <div className="flex justify-between items-start border-b border-stone-200 pb-2">
                          <div>
                            <span className="font-bold text-amber-950 text-sm">
                              #{order.id} {order.customer_name}
                            </span>
                            <div className="flex items-center flex-wrap gap-1.5 mt-1">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  isDelivery
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {isDelivery ? '🚚 宅配快遞' : '🏪 到店自取'}
                              </span>
                              {isLinePay && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                  💳 LINE Pay 已付款
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            className={`text-xs px-2.5 py-1 rounded-lg font-bold ${
                              isShipped
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isShipped ? '✅ 已確認訂單' : '⏳ 處理中'}
                          </span>
                        </div>

                        <p className="text-stone-700">
                          <strong>⏰ 預約日期與時間：</strong>
                          <span className="font-bold text-amber-950">{order.pickup_date}</span>
                        </p>

                        {order.note && (
                          <div className="bg-white p-2 rounded-lg border border-stone-200 text-stone-600 whitespace-pre-line">
                            <strong>備註 / 地址：</strong> {order.note}
                          </div>
                        )}

                        <div className="pt-1">
                          <p className="font-bold text-stone-800 mb-1">🛒 訂購內容：</p>
                          <ul className="space-y-0.5 text-stone-600 pl-2">
                            {order.items?.map((item: any, idx: number) => (
                              <li key={idx}>
                                • {item.name} x {item.quantity} (${item.price * item.quantity}元)
                              </li>
                            ))}
                          </ul>
                          <div className="text-right font-bold text-amber-950 text-sm mt-2 border-t pt-1">
                            總計：${order.total_amount} 元
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 全螢幕圖片放大燈箱 Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs cursor-zoom-out animate-fadeIn"
        >
          <div className="relative max-w-3xl max-h-[90vh] w-full flex items-center justify-center">
            <button
              onClick={() => setPreviewImage(null)}
              className="absolute -top-10 right-0 text-white bg-white/20 hover:bg-white/40 w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg transition"
            >
              ✕
            </button>
            <img
              src={previewImage}
              alt="商品圖片放大"
              className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </main>
  );
}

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

interface Order {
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
  is_deleted?: boolean;
  payment_method?: string;
  transaction_id?: string;
}

interface CategorySetting {
  category_name: string;
  is_pinned?: boolean;
  category_order?: number;
}

interface PickupLocation {
  id: number;
  name: string;
  address: string;
  pickup_time_slots: string;
  is_active: boolean;
  display_order?: number;
}

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'locations' | 'trash'>('products');

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categorySettings, setCategorySettings] = useState<CategorySetting[]>([]);
  const [locations, setLocations] = useState<PickupLocation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // 🌟 新增門市 State (改為自由設定的開始與結束時間)
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locDate, setLocDate] = useState('');
  const [locStartTime, setLocStartTime] = useState('14:00');
  const [locEndTime, setLocEndTime] = useState('18:00');

  // 新增商品 State
  const [name, setName] = useState<string>('');
  const [desc, setDesc] = useState<string>('');
  const [price, setPrice] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [customCategory, setCustomCategory] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // 編輯商品 Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editUploadingImage, setEditUploadingImage] = useState<boolean>(false);

  useEffect(() => {
    const loggedIn = sessionStorage.getItem('threedays_admin_logged');
    if (loggedIn === 'true') {
      setIsAuthenticated(true);
    }
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'threedays2026') {
      setIsAuthenticated(true);
      sessionStorage.setItem('threedays_admin_logged', 'true');
    } else {
      alert('❌ 管理員密碼錯誤！');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('threedays_admin_logged');
    setIsAuthenticated(false);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [prodRes, orderRes, catRes, locRes] = await Promise.all([
        supabase.from('products').select('*'),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('category_settings').select('*'),
        supabase.from('pickup_locations').select('*').order('id', { ascending: true }),
      ]);

      if (prodRes.data) {
        setProducts(prodRes.data);
        if (prodRes.data.length > 0 && !selectedCategory) {
          setSelectedCategory(prodRes.data[0].category || '吐司類');
        }
      }
      if (orderRes.data) setOrders(orderRes.data);
      if (catRes.data) setCategorySettings(catRes.data);
      if (locRes.data) setLocations(locRes.data);
    } catch (err) {
      console.error('抓取資料失敗:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated]);

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locName.trim()) return alert('請填寫門市/取貨點名稱！');

    const timeRangeStr = `${locStartTime}-${locEndTime}`;
    const formattedDateTime = locDate ? `${locDate.trim()} ${timeRangeStr}` : timeRangeStr;

    try {
      const { error } = await supabase.from('pickup_locations').insert([
        {
          name: locName.trim(),
          address: locAddress.trim(),
          pickup_time_slots: formattedDateTime,
          is_active: true,
        },
      ]);

      if (error) {
        alert(`❌ 新增地點失敗：${error.message}`);
      } else {
        alert('🎉 成功新增自訂取貨地點！');
        setLocName('');
        setLocAddress('');
        setLocDate('');
        setLocStartTime('14:00');
        setLocEndTime('18:00');
        fetchData();
      }
    } catch (err: any) {
      alert(`例外錯誤：${err.message}`);
    }
  };

  const handleToggleLocationActive = async (id: number, currentActive: boolean) => {
    try {
      const { error } = await supabase
        .from('pickup_locations')
        .update({ is_active: !currentActive })
        .eq('id', id);

      if (error) alert(`❌ 更新失敗：${error.message}`);
      else fetchData();
    } catch (err: any) {
      alert(`例外錯誤：${err.message}`);
    }
  };

  const handleDeleteLocation = async (id: number, name: string) => {
    if (!confirm(`確定要刪除【${name}】取貨地點嗎？`)) return;
    try {
      const { error } = await supabase.from('pickup_locations').delete().eq('id', id);
      if (error) alert(`❌ 刪除失敗：${error.message}`);
      else {
        alert('🗑️ 已成功刪除地點！');
        fetchData();
      }
    } catch (err: any) {
      alert(`例外錯誤：${err.message}`);
    }
  };

  const existingCategories = Array.from(
    new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c) && c.trim() !== ''))
  );
  const defaultCategories = ['吐司類', '甜點類'];
  const allAvailableCategories = Array.from(
    new Set([...existingCategories, ...defaultCategories])
  );

  const categoryOrderMap: { [cat: string]: number } = {};
  categorySettings.forEach((c) => {
    if (c.category_order !== undefined) {
      categoryOrderMap[c.category_name] = c.category_order;
    }
  });

  const sortedCategories = [...allAvailableCategories].sort((a, b) => {
    const orderA = categoryOrderMap[a] ?? 999;
    const orderB = categoryOrderMap[b] ?? 999;
    return orderA - orderB;
  });

  const handleMoveCategory = async (catName: string, direction: 'left' | 'right') => {
    const index = sortedCategories.indexOf(catName);
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sortedCategories.length) return;

    const newSorted = [...sortedCategories];
    const temp = newSorted[index];
    newSorted[index] = newSorted[targetIndex];
    newSorted[targetIndex] = temp;

    const updates = newSorted.map((cat, idx) => ({
      category_name: cat,
      category_order: idx,
    }));

    try {
      const { error } = await supabase.from('category_settings').upsert(updates);
      if (error) alert(`❌ 類別順序更新失敗：${error.message}`);
      else fetchData();
    } catch (err: any) {
      alert(`更新例外：${err.message}`);
    }
  };

  const handleToggleProductActive = async (productId: number, currentIsActive: boolean) => {
    const targetState = !currentIsActive;
    try {
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, is_active: targetState } : p))
      );

      const { error } = await supabase
        .from('products')
        .update({ is_active: targetState })
        .eq('id', productId);

      if (error) {
        alert(`❌ 更新狀態失敗：${error.message}`);
        fetchData();
      }
    } catch (err: any) {
      alert(`例外錯誤：${err.message}`);
      fetchData();
    }
  };

  const handleMoveProductInCategory = async (category: string, productIndexInCat: number, direction: 'up' | 'down') => {
    const catProducts = products
      .filter((p) => (p.category || '未分類') === category)
      .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999));

    const targetIndex = direction === 'up' ? productIndexInCat - 1 : productIndexInCat + 1;
    if (targetIndex < 0 || targetIndex >= catProducts.length) return;

    const temp = catProducts[productIndexInCat];
    catProducts[productIndexInCat] = catProducts[targetIndex];
    catProducts[targetIndex] = temp;

    const updates = catProducts.map((p, idx) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      category: p.category,
      display_order: idx,
    }));

    try {
      const { error } = await supabase.from('products').upsert(updates);
      if (error) alert(`❌ 商品順序更新失敗：${error.message}`);
      else fetchData();
    } catch (err: any) {
      alert(`更新例外：${err.message}`);
    }
  };

  const handleUpdateOrderStatus = async (orderId: number, newStatus: string) => {
    try {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );

      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', orderId);

      if (error) {
        alert(`❌ 更新狀態失敗：${error.message}`);
        fetchData();
      }
    } catch (err: any) {
      alert(`例外錯誤：${err.message}`);
      fetchData();
    }
  };

  const handleToggleTrash = async (orderId: number, targetIsDeleted: boolean) => {
    try {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, is_deleted: targetIsDeleted } : o))
      );

      const { error } = await supabase
        .from('orders')
        .update({ is_deleted: targetIsDeleted })
        .eq('id', orderId);

      if (error) {
        alert(`❌ 操作失敗：${error.message}`);
        fetchData();
      }
    } catch (err: any) {
      alert(`例外錯誤：${err.message}`);
      fetchData();
    }
  };

  const handleClearAllTrash = async () => {
    const trashedOrders = orders.filter((o) => o.is_deleted);
    if (trashedOrders.length === 0) return alert('垃圾桶目前沒有任何資料！');

    if (!confirm(`⚠️ 確定要永久清空垃圾桶中的 ${trashedOrders.length} 筆訂單嗎？`)) return;

    try {
      const trashedIds = trashedOrders.map((o) => o.id);
      const { error } = await supabase.from('orders').delete().in('id', trashedIds);

      if (error) alert(`❌ 清空失敗：${error.message}`);
      else {
        alert('💥 垃圾桶已全部清空！');
        fetchData();
      }
    } catch (err: any) {
      alert(`清空發生例外：${err.message}`);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) return alert('圖片大小不能超過 5MB！');

    if (isEdit) setEditUploadingImage(true);
    else setUploadingImage(true);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `bread_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(fileName, file, { cacheControl: '3600', upsert: true });

      if (uploadError) return alert(`❌ 圖片上傳失敗：${uploadError.message}`);

      const { data: urlData } = supabase.storage
        .from('product-images')
        .getPublicUrl(fileName);

      if (isEdit && editingProduct) {
        setEditingProduct({ ...editingProduct, image_url: urlData.publicUrl });
      } else {
        setImageUrl(urlData.publicUrl);
      }
      alert('🎉 圖片上傳成功！');
    } catch (err: any) {
      alert(`上傳例外：${err.message}`);
    } finally {
      if (isEdit) setEditUploadingImage(false);
      else setUploadingImage(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !price) return alert('請填寫完整商品名稱與價格！');

    const finalCategory =
      selectedCategory === '➕ 新增自訂類別'
        ? customCategory.trim() || '未分類'
        : selectedCategory || '未分類';

    const catProductsCount = products.filter((p) => (p.category || '未分類') === finalCategory).length;

    setSubmitting(true);
    try {
      const { error } = await supabase.from('products').insert([
        {
          name: name.trim(),
          description: desc.trim(),
          price: Number(price),
          category: finalCategory,
          image_url: imageUrl.trim(),
          is_active: true,
          display_order: catProductsCount,
        },
      ]);

      if (error) alert(`❌ 上架失敗：${error.message}`);
      else {
        alert(`🎉 成功新增麵包商品至【${finalCategory}】！`);
        setName('');
        setDesc('');
        setPrice('');
        setCustomCategory('');
        setImageUrl('');
        fetchData();
      }
    } catch (err: any) {
      alert(`系統例外錯誤: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    try {
      const { error } = await supabase
        .from('products')
        .update({
          name: editingProduct.name.trim(),
          description: editingProduct.description.trim(),
          price: Number(editingProduct.price),
          category: editingProduct.category.trim() || '未分類',
          image_url: editingProduct.image_url,
        })
        .eq('id', editingProduct.id);

      if (error) alert(`❌ 更新失敗：${error.message}`);
      else {
        alert('🎉 成功更新麵包商品資訊！');
        setEditingProduct(null);
        fetchData();
      }
    } catch (err: any) {
      alert(`更新發生例外：${err.message}`);
    }
  };

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen bg-stone-100 flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-stone-200 max-w-md w-full">
          <h1 className="text-2xl font-bold text-amber-950 mb-2 text-center">🔐 管理員登入</h1>
          <p className="text-stone-500 text-sm text-center mb-6">請輸入後台管理密碼以繼續</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="請輸入密碼..."
              className="w-full p-3 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              required
            />
            <button
              type="submit"
              className="w-full bg-amber-800 text-white py-3 rounded-lg font-bold hover:bg-amber-900 transition"
            >
              登入後台
            </button>
          </form>
        </div>
      </main>
    );
  }

  const activeOrders = orders.filter((o) => !o.is_deleted);
  const trashedOrders = orders.filter((o) => o.is_deleted);

  return (
    <main className="min-h-screen bg-stone-100 p-6 md:p-10 text-stone-800">
      <div className="max-w-5xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-amber-950">⚙️ threedays 後台管理系統</h1>
          <button
            onClick={handleLogout}
            className="text-sm bg-stone-200 text-stone-700 px-4 py-2 rounded-lg hover:bg-stone-300 transition"
          >
            登出
          </button>
        </div>

        <div className="flex space-x-3 mb-6 border-b border-stone-200 pb-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('products')}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm transition whitespace-nowrap ${
              activeTab === 'products'
                ? 'bg-amber-800 text-white shadow-sm'
                : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            🍞 商品管理與上架
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm transition whitespace-nowrap ${
              activeTab === 'orders'
                ? 'bg-amber-800 text-white shadow-sm'
                : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            📋 客戶預約單 ({activeOrders.length})
          </button>
          <button
            onClick={() => setActiveTab('locations')}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm transition whitespace-nowrap ${
              activeTab === 'locations'
                ? 'bg-amber-800 text-white shadow-sm'
                : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
            }`}
          >
            📍 取貨門市設定 ({locations.length})
          </button>
          <button
            onClick={() => setActiveTab('trash')}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm transition whitespace-nowrap ${
              activeTab === 'trash'
                ? 'bg-rose-800 text-white shadow-sm'
                : 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50'
            }`}
          >
            🗑️ 垃圾桶 ({trashedOrders.length})
          </button>
        </div>

        {activeTab === 'products' && (
          <div className="space-y-10">
            <section className="bg-amber-50/60 p-5 rounded-2xl border border-amber-200 shadow-sm">
              <h2 className="text-base font-bold text-amber-950 mb-2 flex items-center">
                📁 調整類別顯示順序
              </h2>
              <p className="text-xs text-stone-600 mb-4">
                利用按鈕左右調整類別順序，前台會依照此處排定的順序顯示！
              </p>

              <div className="flex flex-wrap gap-3">
                {sortedCategories.map((catName, index) => (
                  <div
                    key={catName}
                    className="bg-white border border-amber-300 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 shadow-xs"
                  >
                    <span>📁 {catName}</span>
                    <div className="flex space-x-1 pl-1 border-l border-stone-200 items-center">
                      <button
                        type="button"
                        onClick={() => handleMoveCategory(catName, 'left')}
                        disabled={index === 0}
                        className="px-1.5 py-0.5 bg-stone-100 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-30"
                      >
                        ⬅️
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveCategory(catName, 'right')}
                        disabled={index === sortedCategories.length - 1}
                        className="px-1.5 py-0.5 bg-stone-100 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-30"
                      >
                        ➡️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
              <h2 className="text-xl font-bold text-amber-900 mb-4">➕ 新增麵包品項</h2>
              <form onSubmit={handleAddProduct} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">麵包名稱 *</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="例如：日式鹽可頌"
                      className="w-full p-2.5 border border-stone-300 rounded-lg"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">商品類別 *</label>
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="w-full p-2.5 border border-stone-300 rounded-lg bg-white"
                    >
                      {sortedCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          📁 {cat}
                        </option>
                      ))}
                      <option value="➕ 新增自訂類別">➕ 新增自訂類別...</option>
                    </select>

                    {selectedCategory === '➕ 新增自訂類別' && (
                      <input
                        type="text"
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value)}
                        placeholder="請輸入新類別名稱"
                        className="w-full p-2.5 border border-stone-300 rounded-lg mt-2 text-sm bg-amber-50/50"
                        required
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">商品描述</label>
                  <textarea
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    placeholder="請輸入麵包口感或成分..."
                    className="w-full p-2.5 border border-stone-300 rounded-lg h-20"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">價格 (NTD) *</label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="45"
                    className="w-full p-2.5 border border-stone-300 rounded-lg"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">上傳麵包照片</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, false)}
                    disabled={uploadingImage}
                    className="w-full p-2 border border-stone-300 rounded-lg text-sm bg-stone-50"
                  />
                  {uploadingImage && <p className="text-xs text-amber-800 mt-1 animate-pulse">圖片上傳中...</p>}
                  {imageUrl && (
                    <div className="mt-2">
                      <img src={imageUrl} alt="預覽" className="w-20 h-20 object-cover rounded-lg border" />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || uploadingImage}
                  className="w-full bg-amber-800 text-white py-3 rounded-lg font-bold hover:bg-amber-900 transition disabled:bg-stone-300"
                >
                  {submitting ? '商品上架中...' : '確認上架商品'}
                </button>
              </form>
            </section>

            <section className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
              <h2 className="text-xl font-bold text-amber-900 mb-6">📋 已建立商品清單 (依類別分區)</h2>
              {loading ? (
                <p className="text-stone-400">載入商品清單中...</p>
              ) : (
                <div className="space-y-8">
                  {sortedCategories.map((catName) => {
                    const catProducts = products
                      .filter((p) => (p.category || '未分類') === catName)
                      .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999));

                    return (
                      <div key={catName} className="border border-stone-200 rounded-2xl p-4 bg-stone-50/50">
                        <h3 className="font-bold text-amber-950 text-base mb-3 pb-2 border-b border-stone-200 flex items-center justify-between">
                          <div className="flex items-center">
                            <span>📁 {catName}</span>
                            <span className="ml-2 text-xs text-stone-500 font-normal">({catProducts.length} 個商品)</span>
                          </div>
                        </h3>

                        {catProducts.length === 0 ? (
                          <p className="text-stone-400 text-xs py-2">此類別目前無商品</p>
                        ) : (
                          <div className="divide-y divide-stone-200 bg-white rounded-xl px-4 border border-stone-100">
                            {catProducts.map((p, index) => (
                              <div key={p.id} className="py-3 flex justify-between items-center">
                                <div className="flex items-center space-x-3">
                                  <div className="flex flex-col space-y-1">
                                    <button
                                      type="button"
                                      onClick={() => handleMoveProductInCategory(catName, index, 'up')}
                                      disabled={index === 0}
                                      className="p-1 text-[10px] bg-stone-100 hover:bg-stone-200 text-stone-700 rounded disabled:opacity-30 font-bold"
                                    >
                                      ⬆️
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveProductInCategory(catName, index, 'down')}
                                      disabled={index === catProducts.length - 1}
                                      className="p-1 text-[10px] bg-stone-100 hover:bg-stone-200 text-stone-700 rounded disabled:opacity-30 font-bold"
                                    >
                                      ⬇️
                                    </button>
                                  </div>

                                  {p.image_url ? (
                                    <img src={p.image_url} alt={p.name} className="w-12 h-12 object-cover rounded-lg" />
                                  ) : (
                                    <div className="w-12 h-12 bg-stone-100 rounded-lg flex items-center justify-center text-[10px] text-stone-400">無圖</div>
                                  )}

                                  <div>
                                    <div className="flex items-center space-x-2">
                                      <h4 className="font-bold text-sm text-stone-900">{p.name}</h4>
                                      <span
                                        className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                          p.is_active
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-stone-200 text-stone-600'
                                        }`}
                                      >
                                        {p.is_active ? '🟢 已上架' : '🔴 已下架'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-amber-800 font-semibold mt-0.5">單價: ${p.price} 元</p>
                                  </div>
                                </div>

                                <div className="flex items-center space-x-2">
                                  <button
                                    onClick={() => handleToggleProductActive(p.id, p.is_active)}
                                    className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                                      p.is_active
                                        ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                        : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    }`}
                                  >
                                    {p.is_active ? '下架' : '上架'}
                                  </button>

                                  <button
                                    onClick={() => setEditingProduct(p)}
                                    className="bg-amber-100 text-amber-900 px-2.5 py-1 rounded-lg font-bold text-xs hover:bg-amber-200 transition"
                                  >
                                    ✏️ 編輯
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 頁籤 2：客戶預約單 */}
        {activeTab === 'orders' && (
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
            <h2 className="text-xl font-bold text-amber-900 mb-4">📋 客戶預約訂單紀錄</h2>
            {loading ? (
              <p className="text-stone-400">載入預約單中...</p>
            ) : activeOrders.length === 0 ? (
              <p className="text-stone-400">目前尚無未處理或未出貨的訂單。</p>
            ) : (
              <div className="space-y-4">
                {activeOrders.map((order) => {
                  const isConfirmed = order.status === 'completed' || order.status === '已確認訂單' || order.status === '已出貨';
                  const isDelivery = order.pickup_type === '宅配快遞';
                  const isLinePay = order.payment_method === 'linepay';

                  return (
                    <div
                      key={order.id}
                      className="p-5 rounded-xl border border-stone-200 bg-stone-50 flex flex-col md:flex-row justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <span className="font-bold text-lg text-amber-950">
                            #{order.id} {order.customer_name}
                          </span>
                          <span className="text-stone-600 text-sm">📞 {order.customer_phone}</span>
                          
                          <span
                            className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                              isDelivery
                                ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                : 'bg-amber-100 text-amber-900 border border-amber-200'
                            }`}
                          >
                            {isDelivery ? '🚚 宅配快遞' : `🏪 ${order.pickup_type}`}
                          </span>

                          {isLinePay && (
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              💳 LINE Pay 已付款
                            </span>
                          )}
                        </div>

                        {isLinePay && order.transaction_id && (
                          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg inline-block font-mono">
                            交易序號：{order.transaction_id}
                          </p>
                        )}

                        <div className="bg-amber-100/90 border border-amber-300 p-2.5 rounded-lg inline-block">
                          <p className="text-xs font-bold text-amber-950">
                            ⏰ {isDelivery ? '預計寄送日期與時間：' : '預約取貨日期與時間：'}
                            <span className="text-sm font-extrabold text-amber-900 ml-1">
                              {order.pickup_date}
                            </span>
                          </p>
                        </div>

                        <p className="text-[11px] text-stone-500">
                          📝 顧客下單時間：{new Date(order.created_at).toLocaleString('zh-TW')}
                        </p>

                        {order.note && (
                          <div className={`p-3 rounded-lg text-xs border ${
                            isDelivery ? 'bg-blue-50/80 border-blue-200 text-blue-950' : 'bg-white border-stone-200 text-stone-700'
                          }`}>
                            <p className="font-bold mb-1">{isDelivery ? '🚚 宅配地址與備註：' : '📝 備註事項：'}</p>
                            <p className="whitespace-pre-line font-medium leading-relaxed">{order.note}</p>
                          </div>
                        )}

                        <div className="mt-3 pt-2 border-t border-stone-200">
                          <p className="text-xs font-bold text-stone-700 mb-1">預約品項：</p>
                          <ul className="text-xs space-y-1 text-stone-600">
                            {order.items &&
                              order.items.map((item: any, idx: number) => (
                                <li key={idx}>
                                  • {item.name} × {item.quantity} (NTD ${item.price * item.quantity})
                                </li>
                              ))}
                          </ul>
                        </div>
                      </div>

                      <div className="flex flex-col justify-between items-end min-w-[150px]">
                        <span className="text-xl font-bold text-amber-900 mb-2 md:mb-0">
                          ${order.total_amount} 元
                        </span>

                        <div className="flex flex-col items-end space-y-2">
                          <span
                            className={`text-xs px-3 py-1 rounded-full font-bold ${
                              isConfirmed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800 animate-pulse'
                            }`}
                          >
                            狀態：{isConfirmed ? '✅ 已確認訂單' : '⏳ 待處理'}
                          </span>

                          <div className="flex items-center space-x-2">
                            {isConfirmed ? (
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, 'pending')}
                                className="text-xs text-stone-500 underline hover:text-stone-800"
                              >
                                標記為待處理
                              </button>
                            ) : (
                              <button
                                onClick={() => handleUpdateOrderStatus(order.id, '已確認訂單')}
                                className="bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-lg font-bold hover:bg-emerald-800 transition shadow-sm"
                              >
                                改為已確認訂單
                              </button>
                            )}

                            <button
                              onClick={() => handleToggleTrash(order.id, true)}
                              className="bg-stone-200 text-stone-700 text-xs px-2.5 py-1.5 rounded-lg font-bold hover:bg-rose-100 hover:text-rose-800 transition"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 🌟 頁籤 3：取貨門市與自訂時間區間 */}
        {activeTab === 'locations' && (
          <div className="space-y-6">
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
              <h2 className="text-xl font-bold text-amber-950 mb-4">📍 新增自訂取貨門市 / 地點</h2>
              <form onSubmit={handleAddLocation} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">門市/地點名稱 *</label>
                    <input
                      type="text"
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      placeholder="例如：站前快閃店"
                      className="w-full p-2.5 border border-stone-300 rounded-lg text-sm bg-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">指定取貨日期 (選填)</label>
                    <input
                      type="date"
                      value={locDate}
                      onChange={(e) => setLocDate(e.target.value)}
                      className="w-full p-2.5 border border-stone-300 rounded-lg text-sm bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-amber-50/50 p-4 rounded-xl border border-amber-200">
                  <div>
                    <label className="block text-sm font-medium text-amber-950 mb-1">
                      ⏰ 取貨開始時間 *
                    </label>
                    <input
                      type="time"
                      value={locStartTime}
                      onChange={(e) => setLocStartTime(e.target.value)}
                      className="w-full p-2.5 border border-stone-300 rounded-lg text-sm bg-white font-semibold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-amber-950 mb-1">
                      ⏰ 取貨結束時間 *
                    </label>
                    <input
                      type="time"
                      value={locEndTime}
                      onChange={(e) => setLocEndTime(e.target.value)}
                      className="w-full p-2.5 border border-stone-300 rounded-lg text-sm bg-white font-semibold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">門市地址</label>
                  <input
                    type="text"
                    value={locAddress}
                    onChange={(e) => setLocAddress(e.target.value)}
                    placeholder="請輸入詳細門市地址..."
                    className="w-full p-2.5 border border-stone-300 rounded-lg text-sm bg-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-amber-800 text-white py-3 rounded-lg font-bold hover:bg-amber-900 transition"
                >
                  ➕ 確認新增取貨地點
                </button>
              </form>
            </section>

            <section className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
              <h2 className="text-xl font-bold text-amber-950 mb-4">📍 已建立取貨地點清單</h2>
              {locations.length === 0 ? (
                <p className="text-stone-400 text-sm py-4">目前無新增任何自訂地點。</p>
              ) : (
                <div className="space-y-3">
                  {locations.map((loc) => (
                    <div
                      key={loc.id}
                      className="p-4 bg-stone-50 rounded-xl border border-stone-200 flex justify-between items-center"
                    >
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="font-bold text-amber-950 text-base">{loc.name}</h3>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                              loc.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {loc.is_active ? '🟢 啟用中' : '🔴 已停用'}
                          </span>
                        </div>
                        {loc.address && <p className="text-xs text-stone-600 mt-1">📍 地址：{loc.address}</p>}
                        {loc.pickup_time_slots && (
                          <p className="text-xs text-amber-900 font-semibold mt-0.5">
                            📅 自動勾稽日期與時間區間：{loc.pickup_time_slots}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => handleToggleLocationActive(loc.id, loc.is_active)}
                          className={`px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                            loc.is_active
                              ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                              : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          }`}
                        >
                          {loc.is_active ? '停用' : '啟用'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLocation(loc.id, loc.name)}
                          className="bg-stone-200 hover:bg-rose-100 hover:text-rose-800 text-stone-700 px-2.5 py-1.5 rounded-lg text-xs font-bold transition"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'trash' && (
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-stone-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-rose-900">🗑️ 資源回收垃圾桶</h2>
              {trashedOrders.length > 0 && (
                <button
                  onClick={handleClearAllTrash}
                  className="bg-rose-800 text-white text-xs px-4 py-2 rounded-xl font-bold hover:bg-rose-900 transition shadow-sm"
                >
                  💥 一鍵刪除全部資料
                </button>
              )}
            </div>

            {loading ? (
              <p className="text-stone-400">載入垃圾桶資料中...</p>
            ) : trashedOrders.length === 0 ? (
              <p className="text-stone-400 py-6 text-center">垃圾桶內空空如也！</p>
            ) : (
              <div className="space-y-4">
                {trashedOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-5 rounded-xl border border-rose-100 bg-rose-50/50 flex flex-col md:flex-row justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2 flex-wrap">
                        <span className="font-bold text-stone-800">
                          {order.customer_name}
                        </span>
                        <span className="text-stone-600 text-sm">📞 {order.customer_phone}</span>
                        {order.payment_method === 'linepay' && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800">
                            💳 LINE Pay 已付款
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-amber-900 font-bold bg-amber-100/80 p-1.5 rounded inline-block">
                        ⏰ 預約日期與時間：{order.pickup_date}
                      </p>
                    </div>

                    <div className="flex items-center space-x-4">
                      <span className="text-lg font-bold text-stone-700">${order.total_amount} 元</span>
                      <button
                        onClick={() => handleToggleTrash(order.id, false)}
                        className="bg-stone-800 text-white text-xs px-3 py-2 rounded-lg font-bold hover:bg-stone-900 transition"
                      >
                        ↩️ 還原訂單
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {editingProduct && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white p-6 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-stone-200">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-amber-950">✏️ 編輯麵包商品 (ID: {editingProduct.id})</h3>
                <button
                  onClick={() => setEditingProduct(null)}
                  className="text-stone-400 hover:text-stone-600 font-bold text-lg"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleUpdateProduct} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">麵包名稱</label>
                  <input
                    type="text"
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full p-2 border border-stone-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">商品類別</label>
                  <input
                    type="text"
                    value={editingProduct.category || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                    className="w-full p-2 border border-stone-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">商品描述</label>
                  <textarea
                    value={editingProduct.description || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    className="w-full p-2 border border-stone-300 rounded-lg text-sm h-20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">價格 (NTD)</label>
                  <input
                    type="number"
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                    className="w-full p-2 border border-stone-300 rounded-lg text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">更換照片</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, true)}
                    disabled={editUploadingImage}
                    className="w-full p-2 border border-stone-300 rounded-lg text-xs bg-stone-50"
                  />
                  {editUploadingImage && <p className="text-xs text-amber-800 mt-1 animate-pulse">新圖片上傳中...</p>}
                  {editingProduct.image_url && (
                    <img src={editingProduct.image_url} alt="目前照片" className="w-20 h-20 object-cover rounded-lg border mt-2" />
                  )}
                </div>

                <div className="flex space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="w-1/2 bg-stone-100 text-stone-700 py-2.5 rounded-lg font-bold text-sm hover:bg-stone-200"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={editUploadingImage}
                    className="w-1/2 bg-amber-800 text-white py-2.5 rounded-lg font-bold text-sm hover:bg-amber-900 transition"
                  >
                    儲存修改
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

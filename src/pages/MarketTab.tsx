import { Coins, QrCode, Search, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Product } from '../types';
import { formatCoins } from '../utils/format';
import { getProductImageSrc } from '../utils/image';
import { isMarketOpenToday, MARKET_OPEN_LABEL } from '../utils/marketSchedule';

interface MarketTabProps {
  products: Product[];
  userCoins: number;
  onGoToQrPay: () => void;
}

export function MarketTab({ products, userCoins, onGoToQrPay }: MarketTabProps) {
  const marketOpen = isMarketOpenToday();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('전체');
  const [selected, setSelected] = useState<Product | null>(null);

  const visibleProducts = products.filter((p) => p.isActive);
  const categories = useMemo(() => {
    const cats = Array.from(new Set(visibleProducts.map((p) => p.category || '기타')));
    return ['전체', ...cats];
  }, [visibleProducts]);

  const filtered = visibleProducts.filter((p) => {
    const matchCat = category === '전체' || p.category === category;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.creatorName.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-gradient-to-r from-[#FFF5EF] to-[#FFE7DD] p-4 border border-[#D96B4F]/20">
        <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D96B4F]">
          <Sparkles className="h-3.5 w-3.5" />
          학생들이 직접 만든 세상에 하나뿐인 작품
        </p>
        <h2 className="mt-1 text-base font-extrabold text-[#2C2420]">사.사 (사람을 사랑하자) 전시대</h2>
        <p className="mt-0.5 text-xs text-[#786B62]">
          {marketOpen
            ? '오늘 현장 마켓이 열렸어요! 교실에서 QR 코드를 카메라로 스캔해 구매할 수 있습니다.'
            : `공예품 구매는 ${MARKET_OPEN_LABEL} 현장 마켓 당일 교실 QR 결제로만 가능합니다. 미리 구경해 보세요!`}
        </p>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#786B62]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="공예품 이름, 만든 학생 검색..."
          className="w-full rounded-2xl border border-[#EDE6DB] bg-white py-2.5 pr-4 pl-10 text-xs text-[#2C2420] outline-none focus:border-[#D96B4F]"
        />
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              category === cat
                ? 'bg-[#2C2420] text-white'
                : 'border border-[#EDE6DB] bg-white text-[#786B62] hover:bg-[#FAF7F2]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-10 text-center text-xs text-[#786B62]">
          검색 조건에 맞는 공예품이 없습니다.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {filtered.map((product) => {
            const soldOut = product.stock <= 0;
            const affordable = userCoins >= product.priceCoins;
            return (
              <button
                key={product.productId}
                type="button"
                onClick={() => setSelected(product)}
                className="group relative overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white text-left shadow-2xs transition hover:-translate-y-0.5"
              >
                <div className="relative">
                  <img
                    src={getProductImageSrc(product.productId, product.imageUrl, product.category)}
                    alt={product.name}
                    className={`h-32 w-full object-cover ${soldOut ? 'grayscale opacity-60' : ''}`}
                  />
                  {soldOut && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#2C2420]">
                        품절
                      </span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#786B62]">
                    {product.category}
                  </span>
                </div>

                <div className="p-3.5">
                  <h3 className="line-clamp-1 text-xs font-extrabold text-[#2C2420]">
                    {product.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#786B62]">
                    {product.creatorName || '우리반'} · {soldOut ? '재고 없음' : `남은 ${product.stock}개`}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF6E0] px-2 py-0.5 text-xs font-black text-[#9A6300]">
                      <Coins className="h-3 w-3 text-[#E8A838]" />
                      {formatCoins(product.priceCoins)}
                    </span>
                    {!soldOut && affordable && (
                      <span className="text-[10px] font-bold text-[#2F6F5E]">구매 가능</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="relative">
              <img
                src={getProductImageSrc(selected.productId, selected.imageUrl, selected.category)}
                alt={selected.name}
                className="h-56 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="absolute top-4 right-4 rounded-full bg-black/45 p-2 text-white hover:bg-black/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-6">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-bold text-[#D96B4F]">
                  {selected.category}
                </span>
                <span className="text-xs font-semibold text-[#786B62]">
                  남은 수량 {selected.stock}개
                </span>
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-[#2C2420]">{selected.name}</h3>
                <p className="mt-0.5 text-xs font-medium text-[#786B62]">
                  만든 학생: {selected.creatorName || '우리반'}
                </p>
              </div>
              <p className="rounded-2xl bg-[#FAF7F2] p-3.5 text-xs leading-relaxed text-[#2C2420]">
                {selected.description || '우리반 학생이 정성을 담아 만든 작품입니다.'}
              </p>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-[11px] text-[#786B62]">필요 코인</p>
                  <p className="text-xl font-black text-[#D96B4F]">
                    {formatCoins(selected.priceCoins)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={selected.stock <= 0 || !marketOpen}
                  onClick={() => {
                    setSelected(null);
                    onGoToQrPay();
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#D96B4F] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#C0563B] disabled:opacity-40"
                >
                  <QrCode className="h-4 w-4" />
                  {selected.stock <= 0
                    ? '품절된 작품입니다'
                    : marketOpen
                      ? '현장 QR로 구매하기'
                      : `${MARKET_OPEN_LABEL} 현장 QR 오픈`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

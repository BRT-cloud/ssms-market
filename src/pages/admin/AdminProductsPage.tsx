import { Coins, Edit3, Plus, Printer, QrCode, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { ProductPrintModal } from '../../components/ProductPrintModal';
import { QrCodeDisplay } from '../../components/QrCodeDisplay';
import type { Product } from '../../types';
import { formatCoins } from '../../utils/format';
import { getProductImageSrc, resizeImageFileToDataUrl } from '../../utils/image';
import { encodeProductQr } from '../../utils/qr';

const EMPTY_FORM: Partial<Product> = {
  name: '',
  creatorName: '',
  description: '',
  priceCoins: 30,
  stock: 5,
  category: '악세서리',
  imageUrl: '',
  isActive: true,
};

export function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [qrPreview, setQrPreview] = useState<Product | null>(null);
  const [printTargets, setPrintTargets] = useState<Product[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const list = await api.listProducts();
      setProducts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : '공예품 목록을 불러오지 못했습니다.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 320);
      setEditing((prev) => (prev ? { ...prev, imageUrl: dataUrl } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : '이미지 처리에 실패했습니다.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setSaving(true);
    try {
      await api.saveProduct(editing);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (productId: string, name: string) => {
    if (!window.confirm(`'${name}' 공예품을 삭제할까요?`)) return;
    setError('');
    try {
      await api.deleteProduct(productId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '삭제에 실패했습니다.');
    }
  };

  return (
    <div className="space-y-4">
      {error && !editing && (
        <div className="rounded-2xl bg-[#FDECE8] px-4 py-3 text-xs font-semibold text-[#A93D23]">
          {error}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#2C2420]">공예품 & QR 가격표 관리</h1>
          <p className="text-xs text-[#786B62]">
            학생들의 작품을 등록하고 결제용 QR 가격표를 바로 인쇄할 수 있습니다.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPrintTargets(products.filter((p) => p.isActive))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-white px-3.5 py-2 text-xs font-bold text-[#2C2420] hover:bg-[#FAF7F2]"
          >
            <Printer className="h-4 w-4 text-[#D96B4F]" />
            전체 QR 가격표 인쇄
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setEditing({ ...EMPTY_FORM });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D96B4F] px-4 py-2 text-xs font-bold text-white hover:bg-[#C0563B]"
          >
            <Plus className="h-4 w-4" />
            새 공예품 등록
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <div
            key={product.productId}
            className="flex flex-col overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white shadow-2xs"
          >
            <div className="relative">
              <img
                src={getProductImageSrc(product.productId, product.imageUrl, product.category)}
                alt={product.name}
                className="h-40 w-full object-cover"
              />
              {!product.isActive && (
                <span className="absolute top-3 right-3 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold text-white">
                  판매 숨김
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-[#D96B4F]">{product.category}</span>
                  <h3 className="text-sm font-extrabold text-[#2C2420]">{product.name}</h3>
                  <p className="text-[11px] text-[#786B62]">만든 학생: {product.creatorName || '우리반'}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF6E0] px-2.5 py-1 text-xs font-black text-[#9A6300]">
                  <Coins className="h-3.5 w-3.5 text-[#E8A838]" />
                  {formatCoins(product.priceCoins)}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 flex-1 text-xs text-[#786B62]">
                {product.description}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-[#EDE6DB] pt-3">
                <span className="text-xs font-bold text-[#2F6F5E]">재고 {product.stock}개</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQrPreview(product)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#EDE6DB] px-2.5 py-1.5 text-[11px] font-bold text-[#2C2420] hover:bg-[#FAF7F2]"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#2F6F5E]" />
                    QR
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setEditing({ ...product });
                    }}
                    className="rounded-lg border border-[#EDE6DB] p-1.5 text-[#786B62] hover:bg-[#FAF7F2]"
                    title="수정"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(product.productId, product.name)}
                    className="rounded-lg border border-[#EDE6DB] p-1.5 text-[#A93D23] hover:bg-[#FDECE8]"
                    title="삭제"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 등록/수정 모달 */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#2C2420]">
                {editing.productId ? '공예품 수정' : '새 공예품 등록'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-[#786B62]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold">작품 이름 *</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none focus:border-[#D96B4F]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">만든 학생</label>
                  <input
                    type="text"
                    value={editing.creatorName || ''}
                    onChange={(e) => setEditing({ ...editing, creatorName: e.target.value })}
                    placeholder="예: 하늘반 지우"
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none focus:border-[#D96B4F]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">카테고리</label>
                  <select
                    value={editing.category || '악세서리'}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none focus:border-[#D96B4F]"
                  >
                    <option value="악세서리">악세서리</option>
                    <option value="문구">문구</option>
                    <option value="인테리어">인테리어</option>
                    <option value="생활소품">생활소품</option>
                    <option value="기타">기타</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">가격 (코인)</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.priceCoins ?? 30}
                    onChange={(e) =>
                      setEditing({ ...editing, priceCoins: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none focus:border-[#D96B4F]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">재고 수량</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.stock ?? 1}
                    onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none focus:border-[#D96B4F]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">작품 설명</label>
                <textarea
                  rows={3}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none focus:border-[#D96B4F]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">작품 사진 (자동 압축 저장)</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#2C2420] hover:bg-[#F1EAE0]">
                    <Upload className="h-3.5 w-3.5" />
                    사진 선택
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {editing.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, imageUrl: '' })}
                      className="text-xs font-semibold text-[#A93D23]"
                    >
                      기본 일러스트 사용
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={editing.isActive !== false}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                />
                선생님 공방 목록에 공개하기
              </label>

              {error && (
                <p className="rounded-xl bg-[#FDECE8] px-3 py-2 text-xs text-[#A93D23]">{error}</p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="flex-1 rounded-xl border border-[#EDE6DB] py-2.5 text-xs font-bold text-[#786B62]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-[#D96B4F] py-2.5 text-xs font-bold text-white hover:bg-[#C0563B]"
                >
                  {saving ? '저장 중...' : '저장하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 개별 QR 보기 모달 */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl">
            <h3 className="text-base font-extrabold text-[#2C2420]">{qrPreview.name}</h3>
            <p className="mt-0.5 text-xs font-bold text-[#D96B4F]">
              {formatCoins(qrPreview.priceCoins)}
            </p>
            <div className="my-4 flex justify-center">
              <QrCodeDisplay
                value={encodeProductQr(qrPreview.productId)}
                size={190}
                label={`코드: ${qrPreview.productId}`}
                downloadName={`QR_${qrPreview.name}`}
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const p = qrPreview;
                  setQrPreview(null);
                  setPrintTargets([p]);
                }}
                className="flex-1 rounded-xl border border-[#EDE6DB] py-2.5 text-xs font-bold text-[#2C2420]"
              >
                가격표 인쇄
              </button>
              <button
                type="button"
                onClick={() => setQrPreview(null)}
                className="flex-1 rounded-xl bg-[#2C2420] py-2.5 text-xs font-bold text-white"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductPrintModal products={printTargets} onClose={() => setPrintTargets([])} />
    </div>
  );
}

// 공예품 기본 SVG 썸네일 생성 및 관리자 이미지 업로드 시 320px 이하 JPEG 압축 (GAS 셀 용량 제한 대비)

export function createCraftSvgDataUrl(
  emoji: string,
  bgStart: string,
  bgEnd: string,
  label: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="240" rx="20" fill="url(#g)"/>
    <circle cx="160" cy="105" r="56" fill="rgba(255,255,255,0.65)"/>
    <text x="160" y="123" text-anchor="middle" font-size="56">${emoji}</text>
    <text x="160" y="198" text-anchor="middle" font-size="18" font-weight="700" fill="#2C2420" font-family="sans-serif">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_PRODUCT_IMAGES: Record<string, string> = {
  prd_keyring: createCraftSvgDataUrl('🌼', '#FFE4DA', '#FFD2BE', '비즈 데이지 키링'),
  prd_bookmark: createCraftSvgDataUrl('🍀', '#E3F3EA', '#C7E7D5', '네잎클로버 책갈피'),
  prd_pot: createCraftSvgDataUrl('🪴', '#F7EAD9', '#EED4B8', '미소 도자기 화분'),
  prd_coaster: createCraftSvgDataUrl('🧶', '#EFE8DF', '#E1D3C3', '마크라메 컵받침'),
  prd_soap: createCraftSvgDataUrl('🫧', '#ECE6F8', '#DCD1F3', '라벤더 천연비누'),
  prd_postcard: createCraftSvgDataUrl('💌', '#FFF0D6', '#FBE0B0', '캘리그라피 엽서'),
};

export function getProductImageSrc(productId: string, imageUrl?: string, category?: string): string {
  if (imageUrl && imageUrl.trim()) return imageUrl;
  if (DEFAULT_PRODUCT_IMAGES[productId]) return DEFAULT_PRODUCT_IMAGES[productId];

  const fallbackByCategory: Record<string, [string, string, string]> = {
    악세서리: ['✨', '#FFE8DF', '#FFD4C2'],
    문구: ['🎨', '#FFF1D6', '#FFE1AF'],
    인테리어: ['🌿', '#E2F2E9', '#CBE6D7'],
    생활소품: ['🎁', '#EFE7DF', '#E2D4C6'],
  };
  const [emoji, c1, c2] = fallbackByCategory[category || ''] || ['💝', '#FCE8E2', '#F7D4CA'];
  return createCraftSvgDataUrl(emoji, c1, c2, category || '우리반 공예품');
}

export function resizeImageFileToDataUrl(file: File, maxSide = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했습니다.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('유효한 이미지 형식이 아닙니다.'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('이미지 변환 컨텍스트를 생성하지 못했습니다.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

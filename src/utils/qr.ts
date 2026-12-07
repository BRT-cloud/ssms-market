export const QR_PREFIX_PRODUCT = 'CRAFTPAY:PROD:';
export const QR_PREFIX_PAY = 'CRAFTPAY:PAY:';

export function encodeProductQr(productId: string): string {
  return `${QR_PREFIX_PRODUCT}${productId}`;
}

export function encodePayTokenQr(payToken: string): string {
  return `${QR_PREFIX_PAY}${payToken}`;
}

export type ParsedQrPayload =
  | { type: 'product'; productId: string }
  | { type: 'pay'; payToken: string }
  | { type: 'unknown'; raw: string };

export function parseQrPayload(rawText: string): ParsedQrPayload {
  const trimmed = rawText.trim();
  if (trimmed.startsWith(QR_PREFIX_PRODUCT)) {
    const productId = trimmed.slice(QR_PREFIX_PRODUCT.length).trim();
    if (productId) return { type: 'product', productId };
  }
  if (trimmed.startsWith(QR_PREFIX_PAY)) {
    const payToken = trimmed.slice(QR_PREFIX_PAY.length).trim();
    if (payToken) return { type: 'pay', payToken };
  }
  // 수동 입력 편의: prd_ 또는 PTK_ 로 시작하는 순수 ID도 인식
  if (trimmed.startsWith('prd_')) {
    return { type: 'product', productId: trimmed };
  }
  if (trimmed.startsWith('PTK_')) {
    return { type: 'pay', payToken: trimmed };
  }
  return { type: 'unknown', raw: trimmed };
}

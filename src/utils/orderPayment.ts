import type { PrintOrder } from '../types/printperfect';

export const isOrderReceiptAvailable = (
  order: Pick<PrintOrder, 'paymentMethod' | 'paymentStatus'>
): boolean => order.paymentMethod === 'Pay on Counter' || order.paymentStatus === 'PAID';

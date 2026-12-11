import { describe, expect, it } from 'vitest';
import { isOrderReceiptAvailable } from './orderPayment';

describe('isOrderReceiptAvailable', () => {
  it('does not make an online order receipt available until payment is confirmed', () => {
    expect(isOrderReceiptAvailable({ paymentMethod: 'PayU', paymentStatus: 'PENDING' })).toBe(false);
    expect(isOrderReceiptAvailable({ paymentMethod: 'PayU', paymentStatus: 'PAID' })).toBe(true);
  });

  it('keeps counter orders available for printing before counter payment', () => {
    expect(isOrderReceiptAvailable({ paymentMethod: 'Pay on Counter', paymentStatus: 'PENDING' })).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { orderDocumentCorners } from './autoCropDocument';

describe('orderDocumentCorners', () => {
  it('orders a document quadrilateral clockwise from the top-left', () => {
    const corners = [
      { x: 90, y: 80 },
      { x: 10, y: 20 },
      { x: 100, y: 10 },
      { x: 20, y: 90 }
    ];

    expect(orderDocumentCorners(corners)).toEqual([
      { x: 10, y: 20 },
      { x: 100, y: 10 },
      { x: 90, y: 80 },
      { x: 20, y: 90 }
    ]);
  });

  it('rejects point sets that do not contain four distinct corners', () => {
    const first = { x: 1, y: 1 };
    const second = { x: 2, y: 2 };
    expect(orderDocumentCorners([first, second, first, second])).toBeNull();
    expect(orderDocumentCorners([
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 1, y: 1 },
      { x: 2, y: 2 }
    ])).toBeNull();
    expect(orderDocumentCorners([{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }])).toBeNull();
  });
});

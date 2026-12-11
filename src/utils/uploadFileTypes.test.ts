import { describe, expect, it } from 'vitest';
import { isApmSupportedFileName } from './uploadFileTypes';

describe('isApmSupportedFileName', () => {
  it('accepts PDF and JPG/PNG image extensions case-insensitively', () => {
    expect(isApmSupportedFileName('document.PDF')).toBe(true);
    expect(isApmSupportedFileName('photo.jpg')).toBe(true);
    expect(isApmSupportedFileName('photo.jpeg')).toBe(true);
    expect(isApmSupportedFileName('photo.PNG')).toBe(true);
  });

  it('rejects file types that APM cannot print', () => {
    expect(isApmSupportedFileName('document.docx')).toBe(false);
    expect(isApmSupportedFileName('sheet.xlsx')).toBe(false);
    expect(isApmSupportedFileName('archive')).toBe(false);
  });
});

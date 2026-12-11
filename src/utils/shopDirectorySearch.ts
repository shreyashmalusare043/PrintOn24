import type { PrintEnterprise } from '../types/printperfect';

export const filterOnlineShops = (
  enterprises: PrintEnterprise[],
  query: string,
  isShopOnline: (enterpriseId: string) => boolean
): PrintEnterprise[] => {
  const normalizedQuery = query.trim().toLowerCase();

  return enterprises.filter(enterprise => {
    if (!isShopOnline(enterprise.id)) return false;
    if (!normalizedQuery) return true;

    return [
      enterprise.name,
      enterprise.terminalCode,
      enterprise.shortCode,
      enterprise.address,
      enterprise.city
    ].some(value => value?.toLowerCase().includes(normalizedQuery));
  });
};

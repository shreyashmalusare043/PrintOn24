import { supabase } from '../db/supabase';
import type { PrintEnterprise, PrintOrder, UserProfile } from '../types/printperfect';
import { DEFAULT_GUEST_PROFILE_PHOTO } from '../types/printperfect';

export interface DbPrintOrder {
  id: string;
  orderNumber: string;
  userId: string;
  shopId: string;
  shopName: string;
  serviceMode: 'Self-Service' | 'Counter';
  tokenNumber: string;
  documentName: string;
  fileType: string;
  totalPages: number;
  configCopies: number;
  configPageSize: string;
  configPaperType: string;
  configPrintType: string;
  configSides: string;
  subtotal: number;
  discount: number;
  platformFee: number;
  grandTotal: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  cancelledAt?: string | null;
  refundStatus?: string | null;
  customerEmail?: string | null;
  createdAt: string;
}

export interface CareerItem {
  id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  experience: string;
  description: string;
  requirements: string;
  is_active: boolean;
  created_at?: string;
}

export interface CareerApplicationPayload {
  career_id: string;
  user_id?: string;
  applicant_name: string;
  email: string;
  phone: string;
  portfolio_url?: string;
  resume_filename?: string;
  cover_note?: string;
}

export interface PublicPrintShop {
  id: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  email?: string;
  contactPhone?: string;
  landmark?: string;
  terminalCode: string;
  shopCode: string;
  qrCodeData?: string;
  latitude?: number;
  longitude?: number;
  services: string[];
  operatingHours: Record<string, string>;
  logoUrl?: string;
  bannerUrl?: string;
  isOpen: boolean;
  status: string;
}

export function shopSlug(name: string): string {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function mapPublicPrintShop(row: any): PublicPrintShop {
  return {
    id: String(row.id), name: String(row.name), address: String(row.address || ''), city: String(row.city || 'Pune'),
    phone: String(row.phone || row.contact_phone || ''), email: row.email ? String(row.email) : undefined,
    contactPhone: row.contact_phone ? String(row.contact_phone) : undefined, landmark: row.landmark ? String(row.landmark) : undefined,
    terminalCode: String(row.terminal_code || row.shop_code || row.id), shopCode: String(row.shop_code || row.terminal_code || row.id),
    qrCodeData: row.qr_code_data ? String(row.qr_code_data) : undefined, latitude: row.latitude == null ? undefined : Number(row.latitude), longitude: row.longitude == null ? undefined : Number(row.longitude),
    services: Array.isArray(row.services) ? row.services.filter((item: unknown): item is string => typeof item === 'string') : [],
    operatingHours: row.operating_hours && typeof row.operating_hours === 'object' ? row.operating_hours : {},
    logoUrl: row.logo_url ? String(row.logo_url) : undefined, bannerUrl: row.banner_url ? String(row.banner_url) : undefined,
    isOpen: row.is_open === true, status: String(row.status || 'active')
  };
}

export async function fetchPublicPrintShops(): Promise<PublicPrintShop[]> {
  const { data, error } = await supabase.from('print_shops')
    .select('id,name,address,city,phone,email,contact_phone,landmark,terminal_code,shop_code,qr_code_data,latitude,longitude,services,operating_hours,logo_url,banner_url,is_open,status,is_online')
    .eq('status', 'active').eq('is_online', true).order('name');
  if (error) throw error;
  return (data || []).map(mapPublicPrintShop);
}

export async function fetchPublicPrintShopBySlug(slug: string): Promise<PublicPrintShop | null> {
  const target = shopSlug(decodeURIComponent(slug));
  if (!target) return null;
  const shops = await fetchPublicPrintShops();
  return shops.find(shop => shopSlug(shop.name) === target) || null;
}

export interface ContactMessagePayload {
  user_id?: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
}

export interface AdRequestPayload {
  business_name: string;
  contact_person: string;
  email: string;
  phone: string;
  ad_type: string;
  budget?: string;
  message: string;
}

export interface FeedbackPayload {
  user_id?: string;
  user_name: string;
  shop_id?: string;
  target_type: 'app' | 'shop';
  rating: number;
  category: string;
  feedback_text: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'alert';
  is_read: boolean;
  order_id?: string;
  created_at: string;
}

// -------------------------------------------------------------
// 1. User Profiles
// -------------------------------------------------------------
export async function getOrCreateUserProfile(userId?: string): Promise<UserProfile | null> {
  // Guest users must never fetch or sync from a shared profile record
  if (!userId || userId === 'usr-current-01' || userId.startsWith('guest_')) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching profile:', error);
      return null;
    }

    if (data) {
      return {
        id: data.id,
        name: data.name,
        surname: data.surname,
        email: data.email,
        phone: data.phone,
        address: data.address,
        avatarUrl: data.avatar_url || DEFAULT_GUEST_PROFILE_PHOTO,
        selectedLanguage: 'EN',
        businessOnboarded: true,
        defaultPrintPrefs: {
          pageSize: 'A4',
          paperType: 'Normal',
          printType: 'Colour',
          sides: 'Single-sided',
          layout: 'Portrait'
        },
        notificationPrefs: {
          printComplete: true,
          membershipRenew: true,
          promotions: false
        },
        theme: 'light'
      };
    }

    return null;
  } catch (err) {
    console.error('getOrCreateUserProfile exception:', err);
    return null;
  }
}

export async function updateUserProfile(profile: Partial<UserProfile> & { id: string }): Promise<boolean> {
  try {
    const payload: any = {
      updated_at: new Date().toISOString()
    };
    if (profile.name !== undefined) payload.name = profile.name;
    if (profile.surname !== undefined) payload.surname = profile.surname;
    if (profile.email !== undefined) payload.email = profile.email;
    if (profile.phone !== undefined) {
      const clean = (profile.phone || '').trim();
      if (clean && !/^\d{10}$/.test(clean)) {
        console.error('updateUserProfile error: Contact number must be exactly 10 digits.');
        return false;
      }
      payload.phone = clean;
    }
    if (profile.address !== undefined) payload.address = profile.address;
    if (profile.avatarUrl !== undefined) payload.avatar_url = profile.avatarUrl;

    const { error } = await supabase
      .from('user_profiles')
      .update(payload)
      .eq('id', profile.id);

    return !error;
  } catch (err) {
    console.error('updateUserProfile exception:', err);
    return false;
  }
}

// -------------------------------------------------------------
// 2. Print Shops / Enterprises
// -------------------------------------------------------------
export interface RemoteShopData {
  id: string;
  name: string;
  address: string;
  apmEnabled: boolean;
  softwareServiceEnabled: boolean;
  apmMachineTypes: string[];
  apmPrinterConfigs: Record<string, string>;
  apmPagePrices: Record<string, number>;
  terminalCode: string;
  latitude: number;
  longitude: number;
  rating: number;
  totalReviews: number;
  isOnline: boolean;
  isOpen: boolean;
  phone: string;
  ownerName: string;
  logoUrl?: string;
  membershipEnabled?: boolean;
  membershipPrice?: number;
  pricing?: PrintEnterprise['pricing'];
}

type ShopPricingRow = {
  shop_id: string;
  bw_single?: number | string | null;
  color_single?: number | string | null;
  bw_double?: number | string | null;
  color_double?: number | string | null;
  bond_rate?: number | string | null;
  glossy_rate?: number | string | null;
  dynamic_paper_types?: unknown;
  [column: string]: unknown;
};

type ShopDynamicPaperTypeRow = {
  name: string;
  bw_price: number | string;
  color_price: number | string;
  is_active: boolean;
  eligible_bw_single?: boolean;
  eligible_bw_back_to_back?: boolean;
  eligible_color_single?: boolean;
  eligible_color_back_to_back?: boolean;
};

function mapApmPagePrices(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).flatMap(([machineType, rawPrice]) => {
      if (typeof rawPrice !== 'number' && typeof rawPrice !== 'string') return [];
      if (typeof rawPrice === 'string' && rawPrice.trim() === '') return [];
      const price = Number(rawPrice);
      if (!Number.isFinite(price) || price < 0) return [];
      const normalizedType = machineType.trim().toLowerCase().replace(/[\s-]+/g, '_');
      return normalizedType ? [[normalizedType, price]] : [];
    })
  );
}

function mapApmMachineTypes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap(machineType => {
    if (typeof machineType !== 'string') return [];
    const normalizedType = machineType.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return normalizedType ? [normalizedType] : [];
  });
}

function mapApmPrinterConfigs(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).flatMap(([machineType, printerId]) => {
      if (typeof printerId !== 'string' || !printerId.trim()) return [];
      const normalizedType = machineType.trim().toLowerCase().replace(/[\s-]+/g, '_');
      return normalizedType ? [[normalizedType, printerId]] : [];
    })
  );
}

export async function getShopApmSettings(shopId: string): Promise<{
  apmEnabled: boolean;
  softwareServiceEnabled: boolean;
  apmMachineTypes: string[];
  apmPrinterConfigs: Record<string, string>;
  apmPagePrices: Record<string, number>;
}> {
  const { data, error } = await supabase
    .from('print_shops')
    .select('apm_enabled, software_service_enabled, apm_machine_type, apm_printer_configs, apm_page_prices')
    .eq('id', shopId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error(`APM settings were not found for shop ${shopId}.`);

  return {
    apmEnabled: data.apm_enabled === true,
    softwareServiceEnabled: data.software_service_enabled !== false,
    apmMachineTypes: mapApmMachineTypes(data.apm_machine_type),
    apmPrinterConfigs: mapApmPrinterConfigs(data.apm_printer_configs),
    apmPagePrices: mapApmPagePrices(data.apm_page_prices)
  };
}

async function getShopDynamicPaperTypeRows(shopId: string): Promise<ShopDynamicPaperTypeRow[]> {
  const { data, error } = await supabase
    .from('shop_dynamic_paper_types')
    .select('*')
    .eq('shop_id', shopId)
    .eq('is_active', true)
    .order('name');

  if (error) throw error;
  return (data || []) as ShopDynamicPaperTypeRow[];
}

function mapShopPricingWithDynamicTypes(
  row: ShopPricingRow | null | undefined,
  shopId: string,
  dynamicTypeRows: ShopDynamicPaperTypeRow[]
): PrintEnterprise['pricing'] {
  const legacyTypes = Array.isArray(row?.dynamic_paper_types) ? row.dynamic_paper_types : [];
  const mergedTypes = new Map<string, unknown>();
  [...legacyTypes, ...dynamicTypeRows].forEach(item => {
    if (!item || typeof item !== 'object') return;
    const name = (item as Record<string, unknown>).name;
    if (typeof name === 'string' && name.trim()) {
      mergedTypes.set(name.trim().toLocaleLowerCase(), item);
    }
  });
  return mapShopPricing({
    ...(row || {}),
    shop_id: shopId,
    dynamic_paper_types: Array.from(mergedTypes.values())
  }, shopId);
}

const DEFAULT_SHOP_PRINT_PRICING: PrintEnterprise['pricing'] = {
  blackAndWhite: 0,
  colour: 0,
  blackAndWhiteDouble: undefined,
  colourDouble: undefined,
  isConfigured: false,
  costone: 0,
  bondPaperExtra: 0,
  glossyPaperExtra: 0,
  a3Multiplier: 1,
  a2Multiplier: 1,
  eligibilitySettingsLoaded: false
};

function optionalShopRate(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 0 ? rate : undefined;
}

function mapDynamicPaperTypes(value: unknown): NonNullable<PrintEnterprise['pricing']['dynamicPaperTypes']> {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name || row.is_active === false || row.is_enabled === false) return [];
    return [{
      name,
      bwPrice: optionalShopRate(row.bw_price ?? row.bw_single ?? row.black_and_white_price),
      colorPrice: optionalShopRate(row.color_price ?? row.color_single ?? row.colour_price),
      bwDoublePrice: optionalShopRate(row.bw_double ?? row.bw_double_price),
      colorDoublePrice: optionalShopRate(row.color_double ?? row.color_double_price),
      costonePrice: optionalShopRate(row.costone_price),
      costoneDoublePrice: optionalShopRate(row.costone_double ?? row.costone_double_price),
      eligibility: {
        bwSingle: typeof row.eligible_bw_single === 'boolean' ? row.eligible_bw_single : undefined,
        bwBackToBack: typeof row.eligible_bw_back_to_back === 'boolean' ? row.eligible_bw_back_to_back : undefined,
        colorSingle: typeof row.eligible_color_single === 'boolean' ? row.eligible_color_single : undefined,
        colorBackToBack: typeof row.eligible_color_back_to_back === 'boolean' ? row.eligible_color_back_to_back : undefined
      }
    }];
  });
}

function mapShopPricing(
  row: ShopPricingRow | null | undefined,
  shopId?: string,
  fallback: PrintEnterprise['pricing'] = DEFAULT_SHOP_PRINT_PRICING
): PrintEnterprise['pricing'] {
  if (!row) return { ...fallback, shopId, isConfigured: false, dynamicPaperTypes: [] };

  const paperSizeRates: NonNullable<PrintEnterprise['pricing']['paperSizeRates']> = {
    A4: {
      bwSingle: optionalShopRate(row.bw_single),
      colorSingle: optionalShopRate(row.color_single),
      bwDouble: optionalShopRate(row.bw_double),
      colorDouble: optionalShopRate(row.color_double)
    }
  };

  const a4BwRate = optionalShopRate(row.a4_rate);
  if (a4BwRate !== undefined && a4BwRate > 0) {
    paperSizeRates.A4.bwSingle = a4BwRate;
  }

  const a3BwRate = optionalShopRate(row.a3_rate);
  if (a3BwRate !== undefined && a3BwRate > 0) {
    paperSizeRates.A3 = { bwSingle: a3BwRate };
  }

  const configuredSizeNames = ['A2', 'A3', 'A4', 'A5', 'Letter', 'Legal', 'Executive'];
  configuredSizeNames.forEach(size => {
    const key = size.toLowerCase();
    const sizeRates = paperSizeRates[size] || {};
    const readSizeRate = (mode: 'bw' | 'color', side: 'single' | 'double') => {
      const names = [
        `${key}_${mode}_${side}`,
        `${mode}_${side}_${key}`,
        `${key}_${mode}_${side}_rate`,
        `${mode}_${side}_${key}_rate`,
        `${key}_${mode}_${side}_price`,
        `${mode}_${side}_${key}_price`
      ];
      for (const name of names) {
        const rate = optionalShopRate(row[name]);
        if (rate !== undefined) return rate;
      }
      return undefined;
    };

    const bwSingle = readSizeRate('bw', 'single');
    const colorSingle = readSizeRate('color', 'single');
    const bwDouble = readSizeRate('bw', 'double');
    const colorDouble = readSizeRate('color', 'double');
    const costoneSingle = optionalShopRate(row[`${key}_costone_single`] ?? row[`costone_single_${key}`]);
    const costoneDouble = optionalShopRate(row[`${key}_costone_double`] ?? row[`costone_double_${key}`]);
    if (bwSingle !== undefined || colorSingle !== undefined || bwDouble !== undefined || colorDouble !== undefined || costoneSingle !== undefined || costoneDouble !== undefined) {
      paperSizeRates[size] = {
        ...sizeRates,
        bwSingle: bwSingle ?? sizeRates.bwSingle,
        colorSingle: colorSingle ?? sizeRates.colorSingle,
        bwDouble: bwDouble ?? sizeRates.bwDouble,
        colorDouble: colorDouble ?? sizeRates.colorDouble,
        costoneSingle: costoneSingle ?? sizeRates.costoneSingle,
        costoneDouble: costoneDouble ?? sizeRates.costoneDouble
      };
    }
  });

  const dynamicPaperTypes = mapDynamicPaperTypes(row.dynamic_paper_types);
  const eligibilitySettingsLoaded = [
    row.eligible_bw_single,
    row.eligible_bw_back_to_back,
    row.eligible_color_single,
    row.eligible_color_back_to_back
  ].every(value => typeof value === 'boolean');
  dynamicPaperTypes.forEach(paper => {
    const matchesSize = configuredSizeNames.find(size => size.toLowerCase() === paper.name.toLowerCase());
    if (matchesSize) {
      const existingRates = paperSizeRates[matchesSize] || {};
      const preferConfiguredRate = (configured: number | undefined, dynamic: number | undefined) =>
        configured === undefined || (configured === 0 && dynamic !== undefined && dynamic > 0)
          ? dynamic ?? configured
          : configured;
      paperSizeRates[matchesSize] = {
        bwSingle: preferConfiguredRate(existingRates.bwSingle, paper.bwPrice),
        colorSingle: preferConfiguredRate(existingRates.colorSingle, paper.colorPrice),
        bwDouble: preferConfiguredRate(existingRates.bwDouble, paper.bwDoublePrice),
        colorDouble: preferConfiguredRate(existingRates.colorDouble, paper.colorDoublePrice),
        costoneSingle: preferConfiguredRate(existingRates.costoneSingle, paper.costonePrice),
        costoneDouble: preferConfiguredRate(existingRates.costoneDouble, paper.costoneDoublePrice)
      };
    }
  });

  const hasConfiguredRates = Object.values(paperSizeRates).some(rates =>
    Object.values(rates).some(rate => rate !== undefined)
  ) || dynamicPaperTypes.some(paper =>
    paper.bwPrice !== undefined ||
    paper.colorPrice !== undefined ||
    paper.bwDoublePrice !== undefined ||
    paper.colorDoublePrice !== undefined ||
    paper.costonePrice !== undefined ||
    paper.costoneDoublePrice !== undefined
  ) || optionalShopRate(row.bond_rate) !== undefined || optionalShopRate(row.glossy_rate) !== undefined;

  return {
    blackAndWhite: optionalShopRate(row.bw_single) ?? 0,
    colour: optionalShopRate(row.color_single) ?? 0,
    blackAndWhiteDouble: optionalShopRate(row.bw_double),
    colourDouble: optionalShopRate(row.color_double),
    shopId: row.shop_id || shopId,
    isConfigured: hasConfiguredRates,
    bwPricingMode: row.bw_pricing_mode === 'page' ? 'page' : 'print',
    colorPricingMode: row.color_pricing_mode === 'page' ? 'page' : 'print',
    shortPageLimit: Math.max(0, Number(row.short_page_limit) || 0),
    bwShortPageRate: optionalShopRate(row.bw_short_page_rate) ?? 0,
    colorShortPageRate: optionalShopRate(row.color_short_page_rate) ?? 0,
    eligibilitySettingsLoaded,
    eligibilitySettingsError: !eligibilitySettingsLoaded,
    eligibility: {
      bwSingle: typeof row.eligible_bw_single === 'boolean' ? row.eligible_bw_single : undefined,
      bwBackToBack: typeof row.eligible_bw_back_to_back === 'boolean' ? row.eligible_bw_back_to_back : undefined,
      colorSingle: typeof row.eligible_color_single === 'boolean' ? row.eligible_color_single : undefined,
      colorBackToBack: typeof row.eligible_color_back_to_back === 'boolean' ? row.eligible_color_back_to_back : undefined
    },
    bondPaperRate: optionalShopRate(row.bond_rate),
    glossyPaperRate: optionalShopRate(row.glossy_rate),
    paperSizeRates,
    dynamicPaperTypes,
    costone: optionalShopRate(row.costone_single) ?? 0,
    costoneDouble: optionalShopRate(row.costone_double),
    bondPaperExtra: 0,
    glossyPaperExtra: 0,
    a3Multiplier: 1,
    a2Multiplier: 1
  };
}

export async function getPrintShops(): Promise<RemoteShopData[]> {
  try {
    const { data, error } = await supabase
      .from('print_shops')
      .select('*')
      .order('rating', { ascending: false });

    if (error || !Array.isArray(data) || data.length === 0) {
      return [];
    }

    const shopIds = data.map((shop: any) => shop.id).filter(Boolean);
    const { data: pricingRows, error: pricingError } = await supabase
      .from('shop_pricing')
      .select('*')
      .in('shop_id', shopIds);

    if (pricingError) {
      throw pricingError;
    }

    const { data: dynamicTypeRows, error: dynamicTypeError } = await supabase
      .from('shop_dynamic_paper_types')
      .select('*')
      .in('shop_id', shopIds)
      .eq('is_active', true);
    if (dynamicTypeError) throw dynamicTypeError;

    const pricingByShopId = new Map<string, ShopPricingRow>();
    pricingRows?.forEach((row: any) => pricingByShopId.set(row.shop_id, row as ShopPricingRow));
    const dynamicTypesByShopId = new Map<string, ShopDynamicPaperTypeRow[]>();
    dynamicTypeRows?.forEach((row: any) => {
      const current = dynamicTypesByShopId.get(row.shop_id) || [];
      current.push(row as ShopDynamicPaperTypeRow);
      dynamicTypesByShopId.set(row.shop_id, current);
    });

    return data.map((shop: any) => ({
        id: shop.id,
        name: shop.name,
        address: shop.address,
        apmEnabled: shop.apm_enabled === true,
        softwareServiceEnabled: shop.software_service_enabled !== false,
        apmMachineTypes: mapApmMachineTypes(shop.apm_machine_type),
        apmPrinterConfigs: mapApmPrinterConfigs(shop.apm_printer_configs),
        apmPagePrices: mapApmPagePrices(shop.apm_page_prices),
        terminalCode: shop.terminal_code || shop.shop_code || shop.id,
        latitude: Number(shop.latitude) || 18.5204,
        longitude: Number(shop.longitude) || 73.8567,
        rating: Number(shop.rating) || 4.8,
        totalReviews: shop.total_reviews || 120,
        isOnline: shop.is_online !== false,
        isOpen: shop.is_open ?? true,
        phone: shop.phone || '+91 98230 11223',
        ownerName: shop.owner_name || 'Partner Manager',
        logoUrl: shop.logo_url || '',
        membershipEnabled: shop.membership_enabled ?? false,
        membershipPrice: shop.membership_price ? Number(shop.membership_price) : 99,
        pricing: mapShopPricingWithDynamicTypes(
          pricingByShopId.get(shop.id),
          shop.id,
          dynamicTypesByShopId.get(shop.id) || []
        )
      }));
  } catch (err) {
    console.error('getPrintShops exception:', err);
    return [];
  }
}

export async function findShopByCodeOrId(identifier: string): Promise<RemoteShopData | null> {
  try {
    const cleanId = identifier.trim().replace(/^COPYGO:/i, '').replace(/^SHOP:/i, '');
    const { data, error } = await supabase
      .from('print_shops')
      .select('*')
      .or(`id.ilike.%${cleanId}%,terminal_code.ilike.%${cleanId}%,shop_code.ilike.%${cleanId}%,name.ilike.%${cleanId}%`)
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;

    if (data.is_online === false) {
      return null;
    }

    return {
      id: data.id,
      name: data.name,
      address: data.address,
      apmEnabled: data.apm_enabled === true,
      softwareServiceEnabled: data.software_service_enabled !== false,
      apmMachineTypes: mapApmMachineTypes(data.apm_machine_type),
      apmPrinterConfigs: mapApmPrinterConfigs(data.apm_printer_configs),
      apmPagePrices: mapApmPagePrices(data.apm_page_prices),
      terminalCode: data.terminal_code || data.shop_code || data.id,
      latitude: Number(data.latitude || 18.5204),
      longitude: Number(data.longitude || 73.8567),
      rating: Number(data.rating || 4.8),
      totalReviews: data.total_reviews || 120,
      isOnline: data.is_online !== false,
      isOpen: data.is_open ?? true,
      phone: data.phone || '+91 98230 11223',
      ownerName: data.owner_name || 'Partner Manager',
      logoUrl: data.logo_url || ''
    };
  } catch (err) {
    console.error('findShopByCodeOrId exception:', err);
    return null;
  }
}

export async function fetchShopByTerminalCode(code: string): Promise<PrintEnterprise | null> {
  try {
    const clean = code.trim().replace(/^COPYGO:/i, '').replace(/^SHOP:/i, '');
    if (!clean) return null;

    const { data, error } = await supabase
      .from('print_shops')
      .select('*')
      .or(`terminal_code.ilike.${clean},shop_code.ilike.${clean},id.eq.${clean}`)
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      // Fallback to partial match if exact didn't match
      const { data: fallbackData } = await supabase
        .from('print_shops')
        .select('*')
        .or(`terminal_code.ilike.%${clean}%,shop_code.ilike.%${clean}%,name.ilike.%${clean}%`)
        .limit(1)
        .maybeSingle();

      if (!fallbackData) return null;
      if (fallbackData.is_online === false) {
        return null;
      }
      return mapDbShopToEnterprise(fallbackData, await getShopPricingRecordWithDynamicTypes(fallbackData.id));
    }

    if (data.is_online === false) {
      return null;
    }

    return mapDbShopToEnterprise(data, await getShopPricingRecordWithDynamicTypes(data.id));
  } catch (err) {
    console.error('fetchShopByTerminalCode error:', err);
    return null;
  }
}

async function getShopPricingRecord(shopId: string): Promise<ShopPricingRow | null> {
  const { data, error } = await supabase
    .from('shop_pricing')
    .select('*')
    .eq('shop_id', shopId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  return data as ShopPricingRow | null;
}

async function getShopPricingRecordWithDynamicTypes(shopId: string): Promise<ShopPricingRow> {
  const [pricingRow, dynamicTypeRows] = await Promise.all([
    getShopPricingRecord(shopId),
    getShopDynamicPaperTypeRows(shopId)
  ]);
  return {
    ...(pricingRow || {}),
    shop_id: shopId,
    dynamic_paper_types: [
      ...(Array.isArray(pricingRow?.dynamic_paper_types) ? pricingRow.dynamic_paper_types : []),
      ...dynamicTypeRows
    ]
  };
}

export async function getShopPrintPricing(shopId: string): Promise<PrintEnterprise['pricing']> {
  const [row, dynamicTypeRows] = await Promise.all([
    getShopPricingRecord(shopId),
    getShopDynamicPaperTypeRows(shopId)
  ]);
  return mapShopPricingWithDynamicTypes(row, shopId, dynamicTypeRows);
}

import { getShopInitials } from '../utils/shopInitials';

export function mapDbShopToEnterprise(shop: any, shopPricing?: ShopPricingRow | null): PrintEnterprise {
  const dynamicInitials = getShopInitials(shop.name);
  return {
    id: shop.id,
    name: shop.name || 'Partner Print Shop',
    shortCode: shop.shortCode || shop.shop_code || dynamicInitials,
    badgeColor: '#FF1300',
    badgeTextColor: '#FFFFFF',
    verified: true,
    category: 'Digital Printing & Xerox Center',
    address: shop.address || 'Pune, Maharashtra',
    phone: shop.phone || '+91 98220 11223',
    apmEnabled: shop.apm_enabled === true,
    softwareServiceEnabled: shop.software_service_enabled !== false,
    apmMachineTypes: mapApmMachineTypes(shop.apm_machine_type),
    apmPrinterConfigs: mapApmPrinterConfigs(shop.apm_printer_configs),
    apmPagePrices: mapApmPagePrices(shop.apm_page_prices),
    rating: Number(shop.rating || 4.9),
    totalOrders: shop.totalReviews || shop.total_reviews || 0,
    terminalCode: shop.terminal_code || shop.terminalCode || shop.shop_code || shop.id,
    initials: dynamicInitials,
    logoUrl: shop.logo_url || shop.logoUrl || '',
    paymentMethodConfig: shop.payment_method_config || 'both',
    pricing: mapShopPricing(shopPricing, shop.id)
  };
}

// -------------------------------------------------------------
// 3. Print Orders & History
// -------------------------------------------------------------
export async function getUserOrders(userId?: string): Promise<DbPrintOrder[]> {
  // Session isolation: Guests do not load other users' or shared historical orders
  if (!userId || userId === 'usr-current-01' || userId.startsWith('guest_')) {
    return [];
  }

  try {
    const { data, error } = await supabase
      .from('print_orders')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) return [];

    return data.map((o: any) => ({
      id: o.id,
      orderNumber: o.order_number,
      userId: o.user_id,
      shopId: o.shop_id,
      shopName: o.shop_name,
      serviceMode: o.service_mode === 'Self-Service' ? 'Self-Service' : 'Counter',
      tokenNumber: o.token_number,
      documentName: o.document_name,
      fileType: o.file_type,
      totalPages: o.total_pages,
      configCopies: o.config_copies,
      configPageSize: o.config_page_size,
      configPaperType: o.config_paper_type,
      configPrintType: o.config_print_type,
      configSides: o.config_sides,
      subtotal: Number(o.subtotal),
      discount: Number(o.discount),
      platformFee: Number(o.platform_fee),
      grandTotal: Number(o.grand_total),
      paymentMethod: o.payment_method,
      paymentStatus: o.payment_status,
      orderStatus: o.order_status,
      cancelledAt: o.cancelled_at,
      refundStatus: o.refund_status,
      customerEmail: o.customer_email,
      createdAt: o.created_at
    }));
  } catch (err) {
    console.error('getUserOrders exception:', err);
    return [];
  }
}

export async function requestPrintOrderRefund(orderId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('print_orders')
    .update({ refund_status: 'requested' })
    .eq('id', orderId)
    .eq('user_id', userId)
    .eq('order_status', 'Cancelled')
    .eq('refund_status', 'eligible')
    .select('id')
    .maybeSingle();

  if (error) {
    console.error('requestPrintOrderRefund error:', error);
    throw error;
  }
  return Boolean(data);
}

export async function createDatabaseOrder(order: PrintOrder): Promise<boolean> {
  try {
    const documents = order.documents?.length ? order.documents : [order.document];
    const documentsConfig = documents.map(doc => {
      const cfg = doc.printConfig || order.config;
      const isCustom = cfg.pageRangeType === 'Custom Range';
      let printSegments: Array<{
        segmentNumber: number;
        fromPage: number;
        toPage: number;
        selectedPages?: number[];
        printType: string;
        sides: string;
      }> = [];

      if (isCustom && cfg.customRanges?.length) {
        printSegments = cfg.customRanges.map((range, index) => ({
          segmentNumber: index + 1,
          fromPage: range.fromPage,
          toPage: range.toPage,
          printType: range.printType,
          sides: range.sides
        }));
      } else if (cfg.pageRangeType === 'Selected Pages' || cfg.pageRangeType === 'Selected pages') {
        const selectedPages = cfg.selectedPageRange.split(',').flatMap(part => {
          const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
          if (!match) return [];
          const first = Number(match[1]);
          const last = Number(match[2] || match[1]);
          if (first < 1 || last < first || last > doc.totalPages) return [];
          return Array.from({ length: last - first + 1 }, (_, index) => first + index);
        });
        printSegments = selectedPages.map((page, index) => ({
          segmentNumber: index + 1,
          fromPage: page,
          toPage: page,
          selectedPages: [page],
          printType: cfg.printType,
          sides: cfg.sides
        }));
      } else {
        printSegments = [{
          segmentNumber: 1,
          fromPage: 1,
          toPage: doc.totalPages || 1,
          printType: cfg.printType,
          sides: cfg.sides
        }];
      }

      return {
        id: doc.id,
        fileName: doc.fileName,
        originalFileName: doc.originalFileName || doc.fileName,
        fileType: doc.fileType,
        mimeType: doc.mimeType || 'application/octet-stream',
        fileUrl: doc.storageUrl || '',
        originalFileUrl: doc.storageUrl || '',
        storageUrl: doc.storageUrl || '',
        storageBucket: doc.storageBucket || 'print_documents',
        storagePath: doc.storagePath,
        totalPages: doc.totalPages,
        config: {
          ...(isCustom ? { ...cfg, printType: '', sides: '' } : cfg),
          ...(doc.excelScaling ? { excelScaling: doc.excelScaling } : {}),
          ...(doc.selectedSheet ? { selectedSheet: doc.selectedSheet } : {})
        },
        print_segments: printSegments,
        priceCalc: doc.priceCalc,
        subtotal: doc.priceCalc?.subtotal
      };
    });

    const isOrderCustom = order.config.pageRangeType === 'Custom Range';
    const documentName = documents.length > 1
      ? `${documents.length} Documents (${documents.map(doc => doc.fileName).join(', ')})`
      : order.document.fileName;

    const payload = {
      id: order.id,
      order_number: order.orderNumber,
      user_id: order.userId,
      shop_id: order.enterpriseId,
      shop_name: order.enterpriseName,
      service_mode: order.config.serviceMode || 'Counter',
      token_number: order.tokenNumber,
      document_name: documentName,
      file_type: order.document.fileType,
      total_pages: order.calculatedPages,
      config_copies: order.config.copies,
      config_page_size: order.config.pageSize,
      config_paper_type: order.config.paperType,
      config_layout: order.config.layout || 'Portrait',
      config_print_type: isOrderCustom ? '' : order.config.printType,
      config_sides: isOrderCustom ? '' : order.config.sides,
      subtotal: order.subtotal,
      discount: order.discount,
      platform_fee: 0,
      grand_total: order.grandTotal,
      payment_method: order.paymentMethod,
      payment_status: order.paymentStatus === 'PAID' ? 'paid' : 'pending',
      order_status: order.status,
      documents_config: documentsConfig,
      notes: null,
      customer_name: (order.customerName || '').trim() || null,
      customer_email: order.customerEmail?.trim() || null
    };

    const { error } = await supabase
      .from('print_orders')
      .upsert(payload, { onConflict: 'id' });
    if (error) {
      if (error.code === '23505' || error.message?.includes('duplicate key')) {
        const retryOrderNum = `ORD-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}-${order.enterpriseName?.slice(0, 2).toUpperCase() || 'PO'}`;
        console.warn('Duplicate order_number in createDatabaseOrder, retrying with unique order_number:', retryOrderNum);
        const { error: retryError } = await supabase
          .from('print_orders')
          .upsert({
            ...payload,
            order_number: retryOrderNum
          }, { onConflict: 'id' });
        if (!retryError) return true;
      }
      console.error('createDatabaseOrder error:', error);
      return false;
    }

    // Also persist individual uploaded_documents if they have storage URLs
    for (const doc of documents) {
      const docConfig = doc.printConfig || order.config;
      const isCustom = docConfig.pageRangeType === 'Custom Range';
      const { error: documentError } = await supabase.from('uploaded_documents').upsert(
        {
          id: doc.id,
          user_id: order.userId,
          shop_id: order.enterpriseId,
          order_id: order.id,
          file_name: doc.fileName,
          original_file_name: doc.originalFileName || doc.fileName,
          file_type: doc.fileType,
          mime_type: doc.mimeType || 'application/octet-stream',
          file_size: doc.fileSize,
          file_size_mb: doc.fileSizeMb,
          total_pages: doc.totalPages,
          storage_bucket: doc.storageBucket || 'print_documents',
          storage_path: doc.storagePath,
          upload_status: doc.uploadStatus || 'READY',
          preview_url: doc.previewUrl || doc.storageUrl || null,
          converted_pdf_url: doc.convertedPdfUrl || null,
          original_file_url: doc.storageUrl || doc.previewUrl || null,
          excel_sheets: doc.excelSheets || null,
          excel_scaling: doc.excelScaling || null,
          image_editing: doc.imageEditing || {},
          print_config: isCustom ? { ...docConfig, printType: '', sides: '' } : docConfig,
          expiry_at: doc.expiryAt || new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
          deleted_at: null
        },
        { onConflict: 'id' }
      );
      if (documentError) {
        console.warn('uploaded_documents upsert notice:', documentError);
      }
    }

    // Insert order placement notification
    await supabase.from('notifications').insert({
      id: `notif_${Date.now()}`,
      user_id: order.userId,
      title: 'Order Created',
      message: `Your print order #${order.orderNumber} for ${order.document.fileName} at ${order.enterpriseName} has been recorded. Token: ${order.tokenNumber}`,
      type: 'info',
      order_id: order.id,
      is_read: false
    });

    return true;
  } catch (err) {
    console.error('createDatabaseOrder exception:', err);
    return false;
  }
}

export interface ShopPrinterInfo {
  id: string;
  name: string;
  model: string;
  is_color: boolean;
  is_duplex: boolean;
  paper_sizes: string[];
  status: string;
  is_online?: boolean;
}

export async function getShopPrinters(shopId: string): Promise<ShopPrinterInfo[]> {
  try {
    const { data, error } = await supabase
      .from('shop_printers')
      .select('*')
      .eq('shop_id', shopId);

    if (error || !Array.isArray(data)) return [];

    return data.map(p => ({
      id: p.id,
      name: p.name,
      model: p.model || p.name,
      is_color: Boolean(p.is_color),
      is_duplex: Boolean(p.is_duplex),
      paper_sizes: Array.isArray(p.paper_sizes) ? p.paper_sizes : ['A4'],
      status: p.status || 'online',
      is_online: p.is_online ?? true
    }));
  } catch (err) {
    console.error('getShopPrinters error:', err);
    return [];
  }
}

/**
 * Fetch the selected shop's configured paper sizes and active paper types separately.
 */
export interface ShopPaperPricingInfo {
  sizes: string[];
  paperPrices: Record<string, { bwPrice?: number; colorPrice?: number }>;
}

export async function getShopAvailablePaperSizes(shopId: string): Promise<string[]> {
  try {
    const info = await getShopPaperPricingDetails(shopId);
    return info.sizes;
  } catch (err) {
    console.error('getShopAvailablePaperSizes error:', err);
    return [];
  }
}

export async function getShopPaperPricingDetails(shopId: string): Promise<ShopPaperPricingInfo> {
  const paperPrices: Record<string, { bwPrice?: number; colorPrice?: number }> = {};

  if (!shopId) {
    return { sizes: [], paperPrices: {} };
  }

  try {
    const dynamicTypeRows = await getShopDynamicPaperTypeRows(shopId);
    const typesByName = new Map<string, ShopDynamicPaperTypeRow>();
    dynamicTypeRows.forEach(row => {
      const name = row.name.trim();
      if (name && !typesByName.has(name.toLocaleLowerCase())) {
        typesByName.set(name.toLocaleLowerCase(), { ...row, name });
      }
    });

    const sizes = Array.from(typesByName.values(), paper => {
      paperPrices[paper.name] = {
        bwPrice: optionalShopRate(paper.bw_price),
        colorPrice: optionalShopRate(paper.color_price)
      };
      return paper.name;
    });

    return { sizes, paperPrices };
  } catch (err) {
    console.error('getShopPaperPricingDetails error:', err);
    throw err;
  }
}

// -------------------------------------------------------------
// 4. PayU & Payment Edge Function Integrations
// -------------------------------------------------------------
export interface DocumentConversionResult {
  success: boolean;
  converted?: boolean;
  method?: string;
  docId?: string;
  originalFileName?: string;
  pdfFileName?: string;
  pdfUrl?: string;
  storagePath?: string;
  totalPages?: number;
  pageCountSource?: 'rendered-pdf';
  sheets?: string[];
  selectedSheet?: string;
  scaling?: string;
  inspectOnly?: boolean;
  error?: string;
}

export async function convertDocumentViaBackend(payload: {
  file?: File;
  fileUrl?: string;
  fileName: string;
  fileType: string;
  inspectOnly?: boolean;
  selectedSheet?: string;
  scaling?: string;
  sheets?: string[];
  userId?: string;
  shopId?: string;
  docId?: string;
}): Promise<DocumentConversionResult | null> {
  try {
    let body: FormData | Record<string, unknown>;
    if (payload.file) {
      const formData = new FormData();
      formData.append('file', payload.file, payload.fileName);
      formData.append('fileName', payload.fileName);
      formData.append('fileType', payload.fileType);
      if (payload.fileUrl) formData.append('fileUrl', payload.fileUrl);
      if (payload.selectedSheet) formData.append('selectedSheet', payload.selectedSheet);
      if (payload.scaling) formData.append('scaling', payload.scaling);
      if (payload.inspectOnly) formData.append('inspectOnly', 'true');
      if (payload.sheets) formData.append('sheets', JSON.stringify(payload.sheets));
      if (payload.userId) formData.append('userId', payload.userId);
      if (payload.shopId) formData.append('shopId', payload.shopId);
      if (payload.docId) formData.append('docId', payload.docId);
      body = formData;
    } else {
      body = {
        fileUrl: payload.fileUrl,
        fileName: payload.fileName,
        fileType: payload.fileType,
        selectedSheet: payload.selectedSheet,
        scaling: payload.scaling,
        inspectOnly: payload.inspectOnly,
        sheets: payload.sheets,
        userId: payload.userId,
        shopId: payload.shopId,
        docId: payload.docId
      };
    }

    const { data, error } = await supabase.functions.invoke('convert-document', {
      body
    });

    if (error) {
      let errorMessage = error.message || 'Document conversion failed.';
      const errorContext = 'context' in error ? error.context : undefined;
      if (errorContext instanceof Response) {
        const responseText = await errorContext.clone().text();
        if (responseText.trim()) {
          try {
            const responseBody = JSON.parse(responseText);
            errorMessage = responseBody.error || responseBody.message || errorMessage;
          } catch {
            errorMessage = responseText.trim();
          }
        }
      }
      console.error('convertDocumentViaBackend error:', errorMessage);
      return { success: false, error: errorMessage };
    }

    if (!data) {
      console.error('convertDocumentViaBackend error: conversion function returned no data.');
      return { success: false, error: 'The conversion service returned no response.' };
    }

    return data;
  } catch (err) {
    console.error('convertDocumentViaBackend exception:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'The conversion service could not be reached.'
    };
  }
}

export interface PayUInitiationResult {
  payu_url: string;
  txnid: string;
  key: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  surl: string;
  furl: string;
  hash: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  split_settlement_info?: any;
}

export async function createPayUPaymentViaEdge(payload: {
  amount: number;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  order_id?: string;
  shop_id?: string;
  user_id?: string;
  service_mode?: 'Self-Service' | 'Counter';
  return_url?: string;
}): Promise<PayUInitiationResult> {
  try {
    const { data, error } = await supabase.functions.invoke('payu-checkout', {
      body: {
        action: 'create_payment',
        amount: payload.amount,
        productinfo: payload.productinfo,
        firstname: payload.firstname,
        email: payload.email,
        phone: payload.phone,
        order_id: payload.order_id,
        shop_id: payload.shop_id,
        user_id: payload.user_id,
        service_mode: payload.service_mode,
        return_url: payload.return_url
      }
    });

    if (error || !data?.success) {
      let message = data?.error;
      if (!message && error && 'context' in error && error.context instanceof Response) {
        const errorBody = await error.context.clone().json().catch(() => null);
        if (errorBody && typeof errorBody === 'object' && 'error' in errorBody) {
          message = String(errorBody.error);
        }
      }
      message ||= error instanceof Error ? error.message : 'PayU could not initialize the payment.';
      throw new Error(message);
    }

    return {
      payu_url: data.payu_url,
      txnid: data.txnid,
      key: data.key,
      amount: data.amount,
      productinfo: data.productinfo,
      firstname: data.firstname,
      email: data.email,
      phone: data.phone,
      surl: data.surl,
      furl: data.furl,
      hash: data.hash,
      udf1: data.udf1,
      udf2: data.udf2,
      udf3: data.udf3,
      udf4: data.udf4,
      split_settlement_info: data.split_settlement_info
    };
  } catch (err) {
    console.error('createPayUPaymentViaEdge exception:', err);
    throw err;
  }
}

export async function verifyPayUPaymentViaEdge(payload: {
  txnid: string;
  amount: string | number;
  productinfo: string;
  firstname: string;
  email: string;
  status: string;
  payu_hash?: string;
  payu_payment_id?: string;
  order_id?: string;
  shop_id?: string;
  user_id?: string;
}): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke('payu-checkout', {
      body: {
        action: 'verify_payment',
        ...payload
      }
    });

    if (error || !data?.verified) {
      console.error('verifyPayUPaymentViaEdge failed:', error || data);
      return false;
    }

    return true;
  } catch (err) {
    console.error('verifyPayUPaymentViaEdge exception:', err);
    return false;
  }
}

export async function createRazorpayOrderViaEdge(amount: number, receiptId: string): Promise<{ order_id: string; amount: number; key_id: string } | null> {
  return null; // Migrated to PayU
}

export async function verifyRazorpayPaymentViaEdge(payload: any): Promise<boolean> {
  return true; // Migrated to PayU
}

export async function recordCounterPaymentViaEdge(payload: {
  order_id: string;
  user_id: string;
  shop_id: string;
  amount: number;
}): Promise<boolean> {
  try {
    // Record directly in payments table matching schema: payment_method & payment_status
    const { error } = await supabase.from('payments').insert({
      id: `pay_counter_${Date.now()}`,
      order_id: payload.order_id,
      user_id: payload.user_id,
      shop_id: payload.shop_id,
      amount: payload.amount,
      currency: 'INR',
      payment_status: 'pending',
      payment_method: 'Pay on Counter'
    });
    if (error) {
      console.error('recordCounterPaymentViaEdge error:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('recordCounterPaymentViaEdge exception:', err);
    return false;
  }
}

// -------------------------------------------------------------
// 5. File Upload to Supabase Storage
// -------------------------------------------------------------
export async function uploadDocumentToStorage(file: File, userId = 'usr-current-01'): Promise<string | null> {
  try {
    const toHex = (s: string) =>
      Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, '0')).join('');

    const dot = file.name.lastIndexOf('.');
    const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
    const ext = dot > 0 ? file.name.slice(dot) : '';
    const safeName = `${Date.now()}_${toHex(stem.slice(0, 20))}${ext}`;

    const { data, error } = await supabase.storage
      .from('copygo_files')
      .upload(`${userId}/${safeName}`, file, { contentType: file.type || 'application/octet-stream' });

    if (error) {
      console.error('Storage upload error:', error);
      return null;
    }

    const { data: urlData } = supabase.storage.from('copygo_files').getPublicUrl(data.path);
    return urlData.publicUrl;
  } catch (err) {
    console.error('uploadDocumentToStorage exception:', err);
    return null;
  }
}

// -------------------------------------------------------------
// 6. Careers, Feedback, Ads, Contact, Notifications
// -------------------------------------------------------------
export async function getCareers(): Promise<CareerItem[]> {
  try {
    const { data, error } = await supabase
      .from('careers')
      .select('*')
      .eq('is_active', true)
      .order('id', { ascending: true });

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch (err) {
    console.error('getCareers exception:', err);
    return [];
  }
}

export async function submitCareerApplication(payload: CareerApplicationPayload): Promise<boolean> {
  try {
    const { error } = await supabase.from('career_applications').insert({
      id: `app_${Date.now()}`,
      ...payload
    });
    return !error;
  } catch (err) {
    console.error('submitCareerApplication exception:', err);
    return false;
  }
}

export async function submitContactMessage(payload: ContactMessagePayload): Promise<boolean> {
  try {
    const { error } = await supabase.from('contact_messages').insert({
      id: `msg_${Date.now()}`,
      ...payload
    });
    return !error;
  } catch (err) {
    console.error('submitContactMessage exception:', err);
    return false;
  }
}

export async function submitAdRequest(payload: AdRequestPayload): Promise<boolean> {
  try {
    const { error } = await supabase.from('ad_requests').insert({
      id: `ad_${Date.now()}`,
      status: 'pending',
      ...payload
    });
    return !error;
  } catch (err) {
    console.error('submitAdRequest exception:', err);
    return false;
  }
}

export async function submitFeedback(payload: FeedbackPayload): Promise<boolean> {
  try {
    const { error } = await supabase.from('app_feedback').insert({
      id: `fb_${Date.now()}`,
      user_id: payload.user_id || 'usr-current-01',
      user_name: payload.user_name,
      shop_id: payload.shop_id || null,
      target_type: payload.target_type,
      rating: payload.rating,
      category: payload.category,
      feedback_text: payload.feedback_text,
      moderation_status: 'approved'
    });
    return !error;
  } catch (err) {
    console.error('submitFeedback exception:', err);
    return false;
  }
}

export async function getUserNotifications(userId = 'usr-current-01'): Promise<AppNotification[]> {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch (err) {
    console.error('getUserNotifications exception:', err);
    return [];
  }
}

export async function markNotificationAsRead(notificationId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId);
    return !error;
  } catch (err) {
    console.error('markNotificationAsRead exception:', err);
    return false;
  }
}

// -------------------------------------------------------------
// 7. Dynamic CMS, Policy & Terms Content
// -------------------------------------------------------------
export interface CMSContentItem {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  content: string;
  badge_text?: string;
  display_order?: number;
  metadata?: any;
}

export async function fetchCMSContent(category = 'about_us'): Promise<CMSContentItem[]> {
  try {
    const { data, error } = await supabase
      .from('cms_content')
      .select('*')
      .eq('category', category)
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch (err) {
    console.error('fetchCMSContent exception:', err);
    return [];
  }
}

export async function fetchPlatformPolicies(): Promise<{ title: string; content: string; version: string; published_at: string } | null> {
  try {
    const { data, error } = await supabase
      .from('platform_policies')
      .select('*')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return {
        title: data.title,
        content: data.content,
        version: data.version || 'v2.6',
        published_at: data.published_at || new Date().toISOString()
      };
    }

    // Fallback to cms_content privacy_policy
    const cmsItems = await fetchCMSContent('privacy_policy');
    if (cmsItems && cmsItems.length > 0) {
      const first = cmsItems[0];
      return {
        title: first.title,
        content: first.content,
        version: first.badge_text || 'v2.6',
        published_at: new Date().toISOString()
      };
    }

    return null;
  } catch (err) {
    console.error('fetchPlatformPolicies exception:', err);
    return null;
  }
}

export async function fetchPlatformTerms(): Promise<{ title: string; content: string; version: string; published_at: string } | null> {
  try {
    const { data, error } = await supabase
      .from('platform_terms')
      .select('*')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return {
        title: data.title,
        content: data.content,
        version: data.version || 'v2.6',
        published_at: data.published_at || new Date().toISOString()
      };
    }

    // Fallback to cms_content terms_and_conditions
    const cmsItems = await fetchCMSContent('terms_and_conditions');
    if (cmsItems && cmsItems.length > 0) {
      const first = cmsItems[0];
      return {
        title: first.title,
        content: first.content,
        version: first.badge_text || 'v2.6',
        published_at: new Date().toISOString()
      };
    }

    return null;
  } catch (err) {
    console.error('fetchPlatformTerms exception:', err);
    return null;
  }
}

export interface HomeBannerItem {
  id: string;
  title: string;
  description?: string;
  subtitle?: string;
  image_url: string;
  button_text?: string;
  destination_url?: string;
  display_order: number;
  is_active: boolean;
}

export async function fetchHomeBanners(): Promise<HomeBannerItem[]> {
  try {
    const { data, error } = await supabase
      .from('home_banners')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error || !Array.isArray(data)) {
      return [];
    }
    return data.map(b => ({
      id: b.id,
      title: b.title,
      description: b.description || b.subtitle || '',
      subtitle: b.subtitle || b.description || '',
      image_url: b.image_url,
      button_text: b.button_text || 'View Offers →',
      destination_url: b.destination_url || b.button_link || 'offers',
      display_order: b.display_order || 1,
      is_active: b.is_active ?? true
    }));
  } catch (err) {
    console.error('fetchHomeBanners exception:', err);
    return [];
  }
}

export interface UploadPageAdItem {
  id: string;
  title: string;
  description?: string;
  image_url: string;
  destination_url: string;
  display_order: number;
  is_active: boolean;
}

export async function fetchUploadPageAds(): Promise<UploadPageAdItem[]> {
  try {
    const { data, error } = await supabase
      .from('upload_page_ads')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error || !Array.isArray(data)) {
      return [];
    }
    return data;
  } catch (err) {
    console.error('fetchUploadPageAds exception:', err);
    return [];
  }
}

export async function recordUserConsent(params: {
  userId?: string;
  guestId?: string;
  consentType: 'cookie' | 'terms' | 'privacy';
  status: 'accepted' | 'rejected' | 'custom';
  policyVersion?: string;
  details?: any;
}): Promise<boolean> {
  try {
    const { error } = await supabase.from('user_consents').insert({
      user_id: params.userId || null,
      guest_id: params.guestId || null,
      consent_type: params.consentType,
      status: params.status,
      policy_version: params.policyVersion || '1.0',
      details: params.details || {}
    });
    return !error;
  } catch (err) {
    console.error('recordUserConsent error:', err);
    return false;
  }
}

export async function fetchGuestProfileImage(): Promise<string> {
  // Strictly locked to the reference PNG image per specification
  return DEFAULT_GUEST_PROFILE_PHOTO;
}

export async function submitShopFeedback(params: {
  shopId: string;
  userId?: string;
  userName: string;
  rating: number;
  category?: string;
  feedbackText: string;
}): Promise<{ success: boolean; message: string }> {
  try {
    const { error } = await supabase.from('app_feedback').insert({
      id: `fb-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      shop_id: params.shopId,
      user_id: params.userId || null,
      user_name: params.userName || 'Student User',
      rating: params.rating,
      category: params.category || 'General',
      feedback_text: params.feedbackText,
      moderation_status: 'pending',
      target_type: 'shop'
    });
    if (error) throw error;
    return { success: true, message: 'Your feedback has been submitted for shopkeeper review!' };
  } catch (err: any) {
    console.error('submitShopFeedback error:', err);
    return { success: false, message: err?.message || 'Failed to submit feedback' };
  }
}

export async function fetchApprovedShopFeedbacks(shopId: string): Promise<any[]> {
  try {
    const { data, error } = await supabase
      .from('app_feedback')
      .select('*')
      .eq('shop_id', shopId)
      .eq('moderation_status', 'approved')
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) return [];
    return data;
  } catch (err) {
    console.error('fetchApprovedShopFeedbacks error:', err);
    return [];
  }
}
export async function fetchApprovedAppFeedbacks(): Promise<any[]> {
  try {
    const { data, error } = await supabase
      .from('app_feedback')
      .select('*')
      .eq('moderation_status', 'approved')
      .order('created_at', { ascending: false })
      .limit(10);

    if (error || !Array.isArray(data) || data.length === 0) {
      return [
        {
          id: 'fb-1',
          user_name: 'Aarav Sharma',
          college: 'COEP Pune',
          rating: 5,
          feedback_text: 'Print on 24 has completely eliminated our morning xerox lines before lab submissions. Upload from dorm, collect in 2 minutes!'
        },
        {
          id: 'fb-2',
          user_name: 'Pooja Kulkarni',
          college: 'MIT WPU',
          rating: 5,
          feedback_text: 'The color accuracy and custom page selection saved me ₹300 on my final semester thesis project. Super transparent pricing!'
        },
        {
          id: 'fb-3',
          user_name: 'Rohan Mehta',
          college: 'Symbiosis Pune',
          rating: 5,
          feedback_text: 'Thermal receipts with exact token numbers make pickup instant. Shopkeeper hands over the file right away.'
        },
        {
          id: 'fb-4',
          user_name: 'Sneha Deshmukh',
          college: 'DY Patil University',
          rating: 5,
          feedback_text: 'No pen drives, no risk of PC virus, straight PDF upload from phone. Best student utility on campus!'
        }
      ];
    }
    return data;
  } catch (err) {
    console.error('fetchApprovedAppFeedbacks error:', err);
    return [];
  }
}


export async function updateUserNotificationsPreference(userId: string, enabled: boolean): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('user_preferences')
      .upsert({
        user_id: userId,
        notifications_enabled: enabled,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });
    return !error;
  } catch (err) {
    console.error('updateUserNotificationsPreference error:', err);
    return false;
  }
}

export const updateNotificationPreference = updateUserNotificationsPreference;

export async function saveUserConsent(
  userId: string,
  consentType: string,
  accepted: boolean
): Promise<boolean> {
  return recordUserConsent({
    userId: userId !== 'guest' ? userId : undefined,
    guestId: userId === 'guest' ? `guest-${Date.now()}` : undefined,
    consentType: consentType.includes('cookie') ? 'cookie' : consentType.includes('privacy') ? 'privacy' : 'terms',
    status: accepted ? 'accepted' : 'rejected'
  });
}

export async function submitShopReview(params: {
  shop_id: string;
  user_id?: string;
  user_name: string;
  rating: number;
  comment: string;
  service_used?: string;
}): Promise<{ success: boolean; message: string }> {
  return submitShopFeedback({
    shopId: params.shop_id,
    userId: params.user_id,
    userName: params.user_name,
    rating: params.rating,
    category: params.service_used || 'Print Service',
    feedbackText: params.comment
  });
}

export async function fetchUserNotificationsPreference(userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('notifications_enabled')
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data) return true; // Default ON as requested
    return data.notifications_enabled ?? true;
  } catch {
    return true; // Default ON
  }
}

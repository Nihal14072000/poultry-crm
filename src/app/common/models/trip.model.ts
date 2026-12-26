export const TRIP_WEIGHT_RECONCILIATION_TOLERANCE_KG = 1;

export function isBroilerOrderTypeName(name: unknown): boolean {
  const normalized = String(name ?? '').trim().toLowerCase();
  return normalized.includes('broiler') || normalized.includes('boiler');
}

export interface TripLineInput {
  quantity: number | null;
  weight?: number | null;
  rate: number | null;
}

export interface CreateTripInput {
  tripType?: 'STANDARD' | 'OPEN';
  tripDate: string;
  vehicleId: string;
  driverId: string;
  labourId?: string;
  routeId?: string;
  route: string;
  vendorPickups: VendorPickupInput[];
  supervisorId?: string;
  supervisorEmail?: string;
  vendorDeliveries?: VendorDeliveryInput[];
  payments?: TripPaymentInput[];
  expenses?: TripExpenseInput[];
}

export interface TripPaymentInput {
  paymentType: 'BUYER_RECEIPT' | 'SELLER_PAYOUT';
  partyId: string;
  amount: number | null;
  paymentDate: string;
  paymentMethod: 'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'UPI' | 'CARD' | 'OTHER';
  reference?: string;
  note?: string;
}

export interface TripExpenseInput {
  category: string;
  amount: number | null;
  expenseDate: string;
  note?: string;
}

export interface PickupOrderLineInput {
  orderTypeId: number;
  orderTypeName?: string;
  quantity: number | null;
  weight?: number | null;
  rate: number | null;
}

export interface VendorPickupInput {
  vendorId: string;
  broiler: TripLineInput;
  culls: TripLineInput;
  feed: TripLineInput;
  orderLines?: PickupOrderLineInput[];
}

export interface VendorDeliveryInput {
  vendorDestinationId: string;
  broilerQuantity: number | null;
  broilerWeight?: number | null;
  broilerRate: number | null;
  cullsQuantity: number | null;
  cullsWeight?: number | null;
  cullsRate: number | null;
  feedQuantity?: number | null;
  feedWeight?: number | null;
  feedRate?: number | null;
  orderLines?: PickupOrderLineInput[];
}

export interface TripPickupLine {
  quantity: number;
  weight?: number;
  rate: number;
  total: number;
}

export interface TripVendorPickup {
  vendorId: string;
  vendorName: string;
  broiler: TripPickupLine;
  culls: TripPickupLine;
  feed: TripPickupLine;
  total: number;
  orderLines?: PickupOrderLineInput[];
}

export interface TripSummary {
  vendors: number;
  broiler: number;
  broilerWeight: number;
  culls: number;
  cullsWeight: number;
  feed: number;
  feedWeight: number;
  birds: number;
  totalWeight: number;
  dropBroilerWeight: number;
  dropCullsWeight: number;
  dropFeedWeight: number;
  dropTotalWeight: number;
  grandTotal: number;
}

export type TripRecord = Record<string, string | number>;

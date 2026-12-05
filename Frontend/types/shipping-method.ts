export interface ShippingMethod {
  id: string;
  name: string;
  description: string | null;
  fee: number;
  estimatedDays: number;
  isActive: boolean;
}

export interface ShippingMethodRequest {
  name: string;
  description: string;
  fee: number;
  estimatedDays: number;
  isActive: boolean;
}

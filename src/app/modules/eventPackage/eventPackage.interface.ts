export interface ICreateEventPackage {
  name: string;
  slug?: string;
  subtitle?: string | null;
  description?: string | null;
  coverImage?: string | null;
  badge?: string | null;
  eventTypeId: string;
  basePrice: number;
  pricePerPerson?: number;
  includedGuests?: number;
  minGuests?: number;
  maxGuests?: number | null;
  features?: string[];
  includedServiceIds?: string[];
  includedFoodItemIds?: string[];
  includesAiPhotoShare?: boolean;
  aiStorageLimitMB?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  displayOrder?: number;
}

export interface IUpdateEventPackage extends Partial<ICreateEventPackage> {}

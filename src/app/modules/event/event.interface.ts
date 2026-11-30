import { EventStatus, RepriceMode } from "@prisma/client";

export interface ICreateEventRequest {
  title: string;
  coverImage?: string;
  eventTypeId?: string;
  bookingMode?: "PACKAGE" | "CUSTOM";
  eventPackageId?: string | null;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  guestCount?: number;
  description?: string;
  additionalRequirements?: string;
  customFieldValues?: Record<string, any>;
  services?: {
    serviceId: string;
    packageId?: string;
    vendorId?: string;
    quantity?: number;
    hours?: number;
    days?: number;
    includeAiAddon?: boolean;
    notes?: string;
  }[];
  foods?: {
    foodItemId?: string;
    foodPackageId?: string;
    quantity?: number;
  }[];
  autoConfirm?: boolean;
}

export interface IUpdateEventDetailsRequest {
  title?: string;
  coverImage?: string;
  eventTypeId?: string;
  bookingMode?: "PACKAGE" | "CUSTOM";
  eventPackageId?: string | null;
  eventDate?: string;
  eventTime?: string;
  venue?: string;
  guestCount?: number;
  description?: string;
  additionalRequirements?: string;
  customFieldValues?: Record<string, any>;
  repriceOnGuestChange?: RepriceMode;
  status?: EventStatus;
  services?: {
    serviceId: string;
    packageId?: string;
    vendorId?: string;
    quantity?: number;
    hours?: number;
    days?: number;
    includeAiAddon?: boolean;
    notes?: string;
  }[];
  foods?: {
    foodItemId?: string;
    foodPackageId?: string;
    quantity?: number;
  }[];
}

export interface ISelectServicesRequest {
  services: {
    serviceId: string;
    packageId?: string;
    vendorId?: string;
    quantity?: number;
    hours?: number;
    days?: number;
    includeAiAddon?: boolean;
    notes?: string;
  }[];
}

export interface ISelectFoodRequest {
  foods: {
    foodItemId?: string;
    foodPackageId?: string;
    quantity?: number;
  }[];
}

export interface IConfirmEventRequest {
  expectedGrandTotal?: number | string;
}

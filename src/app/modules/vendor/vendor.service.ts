import { ServiceStockService } from "../serviceCatalog/serviceStock.service";

const checkAvailability = async (
  dateStr: string,
  serviceIds?: string[],
  excludeEventId?: string
) => {
  return ServiceStockService.getDateStockAvailability(dateStr, serviceIds, excludeEventId);
};

export const VendorService = {
  checkAvailability,
};

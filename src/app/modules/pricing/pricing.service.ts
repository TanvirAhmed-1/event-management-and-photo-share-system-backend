import prisma from "../../utils/prisma";
import AppError from "../../errors/AppError";
import httpStatus from "http-status";
import { Prisma } from "@prisma/client";
import { toDecimal, roundMoney } from "../../utils/money";
import {
  IPricingCalculationInput,
  IPriceBreakdown,
  IComputedServiceLine,
  IComputedFoodLine,
  IComputedEventPackageLine,
} from "./pricing.interface";

const calculatePrice = async (input: IPricingCalculationInput): Promise<IPriceBreakdown> => {
  const { eventTypeId, eventPackageId, guestCount, services = [], foods = [] } = input;

  if (guestCount < 1) {
    throw new AppError(httpStatus.BAD_REQUEST, "Guest count must be at least 1");
  }

  // 1. Fetch EventType
  const eventType = await prisma.eventType.findUnique({
    where: { id: eventTypeId },
  });

  if (!eventType || eventType.deletedAt || !eventType.isActive) {
    throw new AppError(httpStatus.NOT_FOUND, "Event type not found or inactive!");
  }

  // 2. If eventPackageId is provided, calculate package base & extra guest cost
  let computedEventPackage: IComputedEventPackageLine | null = null;
  let packageSubtotal = new Prisma.Decimal(0);
  const packageIncludedServiceSet = new Set<string>();
  const packageIncludedFoodSet = new Set<string>();

  if (eventPackageId) {
    const pkg = await prisma.eventPackage.findUnique({
      where: { id: eventPackageId },
    });

    if (!pkg || !pkg.isActive) {
      throw new AppError(httpStatus.NOT_FOUND, "Selected event package not found or inactive!");
    }

    (pkg.includedServiceIds || []).forEach((id) => packageIncludedServiceSet.add(id));
    (pkg.includedFoodItemIds || []).forEach((id) => packageIncludedFoodSet.add(id));

    const basePriceDec = toDecimal(pkg.basePrice);
    const perPersonDec = toDecimal(pkg.pricePerPerson || 0);
    const includedGuests = pkg.includedGuests ?? 0;
    const extraGuests = Math.max(0, guestCount - includedGuests);
    const extraGuestsTotal = roundMoney(perPersonDec.mul(extraGuests));
    packageSubtotal = roundMoney(basePriceDec.add(extraGuestsTotal));

    computedEventPackage = {
      id: pkg.id,
      name: pkg.name,
      basePrice: basePriceDec.toFixed(2),
      pricePerPerson: perPersonDec.toFixed(2),
      includedGuests,
      extraGuests,
      extraGuestsTotal: extraGuestsTotal.toFixed(2),
      packageTotal: packageSubtotal.toFixed(2),
    };
  }

  // 3. Fetch any optional service overrides for this event type + all active services requested
  const requestedServiceIds = Array.from(
    new Set([...services.map((s) => s.serviceId), ...Array.from(packageIncludedServiceSet)])
  );

  const [eventTypeServices, catalogServices] = await Promise.all([
    prisma.eventTypeService.findMany({
      where: {
        eventTypeId,
        isActive: true,
        serviceId: requestedServiceIds.length > 0 ? { in: requestedServiceIds } : undefined,
      },
    }),
    requestedServiceIds.length > 0
      ? prisma.service.findMany({
          where: {
            id: { in: requestedServiceIds },
            isActive: true,
            deletedAt: null,
          },
          include: {
            packages: { where: { isActive: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const serviceAssignmentMap = new Map(eventTypeServices.map((ets) => [ets.serviceId, ets]));
  const serviceMap = new Map(catalogServices.map((srv) => [srv.id, srv]));

  // 4. Fetch any optional food overrides for this event type + all active food items/packages requested
  const requestedFoodItemIds = Array.from(
    new Set([
      ...foods.map((f) => f.foodItemId).filter(Boolean) as string[],
      ...Array.from(packageIncludedFoodSet),
    ])
  );
  const requestedFoodPkgIds = foods
    .map((f) => f.foodPackageId)
    .filter(Boolean) as string[];

  const [eventTypeFoods, catalogFoodItems, catalogFoodPackages] = await Promise.all([
    prisma.eventTypeFood.findMany({
      where: { eventTypeId, isActive: true },
    }),
    requestedFoodItemIds.length > 0
      ? prisma.foodItem.findMany({
          where: {
            id: { in: requestedFoodItemIds },
            isActive: true,
            deletedAt: null,
          },
          include: { category: true },
        })
      : Promise.resolve([]),
    requestedFoodPkgIds.length > 0
      ? prisma.foodPackage.findMany({
          where: {
            id: { in: requestedFoodPkgIds },
            isActive: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const foodItemOverrideMap = new Map(
    eventTypeFoods.filter((e) => e.foodItemId).map((e) => [e.foodItemId!, e])
  );
  const foodPkgOverrideMap = new Map(
    eventTypeFoods.filter((e) => e.foodPackageId).map((e) => [e.foodPackageId!, e])
  );
  const foodItemMap = new Map(catalogFoodItems.map((fi) => [fi.id, fi]));
  const foodPkgMap = new Map(catalogFoodPackages.map((fp) => [fp.id, fp]));

  // ==========================================
  // 5. Calculate Services
  // ==========================================
  const computedServices: IComputedServiceLine[] = [];
  let servicesSubtotal = new Prisma.Decimal(0);
  let pendingQuotationsCount = 0;

  for (const s of services) {
    const service = serviceMap.get(s.serviceId);
    if (!service) {
      throw new AppError(
        httpStatus.UNPROCESSABLE_ENTITY,
        `Service with ID '${s.serviceId}' was not found or is inactive!`
      );
    }

    const assignment = serviceAssignmentMap.get(s.serviceId);
    const isIncludedInPackage = packageIncludedServiceSet.has(s.serviceId) && !s.packageId;

    let selectedPackage = null;
    if (s.packageId) {
      selectedPackage = service.packages.find((p) => p.id === s.packageId);
      if (!selectedPackage) {
        throw new AppError(
          httpStatus.UNPROCESSABLE_ENTITY,
          `Package '${s.packageId}' not found or inactive for service '${service.name}'!`
        );
      }
    }

    const effectivePricingModel = selectedPackage ? selectedPackage.pricingModel : service.pricingModel;
    const effectiveBasePrice = selectedPackage
      ? selectedPackage.price
        ? toDecimal(selectedPackage.price)
        : new Prisma.Decimal(0)
      : assignment?.priceOverride
      ? toDecimal(assignment.priceOverride)
      : service.basePrice
      ? toDecimal(service.basePrice)
      : new Prisma.Decimal(0);

    let lineTotal = new Prisma.Decimal(0);
    const qty = s.quantity ?? assignment?.defaultQuantity ?? 1;
    const hours = s.hours ?? service.minHours ?? 1;
    const days = s.days ?? service.minDays ?? 1;
    let isQuotationRequired = false;

    if (!isIncludedInPackage) {
      switch (effectivePricingModel) {
        case "FIXED":
        case "PER_UNIT":
          lineTotal = effectiveBasePrice.mul(qty);
          break;
        case "PER_PERSON":
          lineTotal = effectiveBasePrice.mul(guestCount);
          break;
        case "PER_HOUR":
          lineTotal = effectiveBasePrice.mul(hours);
          break;
        case "PER_DAY":
          lineTotal = effectiveBasePrice.mul(days);
          break;
        case "CUSTOM_QUOTATION":
          isQuotationRequired = true;
          lineTotal = new Prisma.Decimal(0);
          pendingQuotationsCount++;
          break;
      }
    }

    // AI Photo Share add-on
    let hasAiAddon = false;
    let addonPriceDecimal = new Prisma.Decimal(0);

    if (service.aiPhotoShareMode === "ADDON" && s.includeAiAddon && service.aiAddonPrice) {
      hasAiAddon = true;
      addonPriceDecimal = toDecimal(service.aiAddonPrice);
      lineTotal = lineTotal.add(addonPriceDecimal);
    } else if (service.aiPhotoShareMode === "INCLUDED") {
      hasAiAddon = true;
    }

    lineTotal = roundMoney(lineTotal);
    servicesSubtotal = servicesSubtotal.add(lineTotal);

    computedServices.push({
      serviceId: service.id,
      serviceName: service.name,
      packageId: selectedPackage?.id,
      packageName: selectedPackage?.name,
      pricingModel: effectivePricingModel,
      unitPrice: isIncludedInPackage ? "0.00" : effectiveBasePrice.toFixed(2),
      quantity: qty,
      hours: effectivePricingModel === "PER_HOUR" ? hours : undefined,
      days: effectivePricingModel === "PER_DAY" ? days : undefined,
      hasAiAddon,
      aiAddonPrice: hasAiAddon && addonPriceDecimal.gt(0) ? addonPriceDecimal.toFixed(2) : undefined,
      lineTotal: lineTotal.toFixed(2),
      isQuotationRequired,
      isIncludedInPackage,
    });
  }

  // ==========================================
  // 6. Calculate Food
  // ==========================================
  const computedFoods: IComputedFoodLine[] = [];
  let foodsSubtotal = new Prisma.Decimal(0);

  for (const f of foods) {
    if (f.foodItemId) {
      const item = foodItemMap.get(f.foodItemId);
      if (!item) {
        throw new AppError(
          httpStatus.UNPROCESSABLE_ENTITY,
          `Food item '${f.foodItemId}' was not found or is inactive!`
        );
      }

      const override = foodItemOverrideMap.get(f.foodItemId);
      const isIncludedInPackage = packageIncludedFoodSet.has(f.foodItemId);
      const effectivePricePerPerson = override?.priceOverride ?? item.pricePerPerson;
      const effectiveQty = f.quantity && f.quantity > 0 ? f.quantity : guestCount;
      const isQuantityOverridden = Boolean(f.quantity && f.quantity !== guestCount);

      const lineTotal = isIncludedInPackage
        ? new Prisma.Decimal(0)
        : roundMoney(toDecimal(effectivePricePerPerson).mul(effectiveQty));

      foodsSubtotal = foodsSubtotal.add(lineTotal);

      computedFoods.push({
        foodItemId: f.foodItemId,
        name: item.name,
        category: item.category?.name,
        pricePerPerson: isIncludedInPackage ? "0.00" : toDecimal(effectivePricePerPerson).toFixed(2),
        quantity: effectiveQty,
        isQuantityOverridden,
        lineTotal: lineTotal.toFixed(2),
        isIncludedInPackage,
      });
    } else if (f.foodPackageId) {
      const combo = foodPkgMap.get(f.foodPackageId);
      if (!combo) {
        throw new AppError(
          httpStatus.UNPROCESSABLE_ENTITY,
          `Food combo '${f.foodPackageId}' was not found or is inactive!`
        );
      }

      const override = foodPkgOverrideMap.get(f.foodPackageId);
      const effectivePricePerPerson = override?.priceOverride ?? combo.pricePerPerson;
      const effectiveQty = f.quantity ?? guestCount;

      const lineTotal = roundMoney(toDecimal(effectivePricePerPerson).mul(effectiveQty));
      foodsSubtotal = foodsSubtotal.add(lineTotal);

      computedFoods.push({
        foodPackageId: f.foodPackageId,
        name: combo.name,
        pricePerPerson: toDecimal(effectivePricePerPerson).toFixed(2),
        quantity: effectiveQty,
        isQuantityOverridden: Boolean(f.quantity && f.quantity !== guestCount),
        lineTotal: lineTotal.toFixed(2),
      });
    }
  }

  // ==========================================
  // 7. Charges & Taxes
  // ==========================================
  const subtotalBeforeCharges = packageSubtotal.add(servicesSubtotal).add(foodsSubtotal);

  const chargeRules = await prisma.chargeRule.findMany({
    where: {
      isActive: true,
      OR: [{ eventTypeId }, { eventTypeId: null }],
    },
  });

  let totalCharges = new Prisma.Decimal(0);
  const computedCharges = chargeRules.map((rule) => {
    let chargeAmount = new Prisma.Decimal(0);
    if (rule.valueType === "PERCENT") {
      chargeAmount = roundMoney(subtotalBeforeCharges.mul(rule.value).div(100));
    } else {
      chargeAmount = roundMoney(toDecimal(rule.value));
    }
    totalCharges = totalCharges.add(chargeAmount);
    return {
      name: rule.name,
      valueType: rule.valueType,
      amount: chargeAmount.toFixed(2),
    };
  });

  const subtotalWithCharges = subtotalBeforeCharges.add(totalCharges);

  const taxRules = await prisma.taxRule.findMany({
    where: {
      isActive: true,
      OR: [{ eventTypeId }, { eventTypeId: null }],
    },
  });

  let totalTax = new Prisma.Decimal(0);
  const computedTaxes = taxRules.map((tax) => {
    const taxAmount = roundMoney(subtotalWithCharges.mul(tax.ratePercent).div(100));
    totalTax = totalTax.add(taxAmount);
    return {
      name: tax.name,
      ratePercent: `${tax.ratePercent}%`,
      amount: taxAmount.toFixed(2),
    };
  });

  const discountDecimal = new Prisma.Decimal(0);
  const grandTotal = roundMoney(subtotalWithCharges.add(totalTax).sub(discountDecimal));

  return {
    currency: "BDT",
    guestCount,
    eventPackage: computedEventPackage,
    services: {
      items: computedServices,
      subtotal: servicesSubtotal.toFixed(2),
      pendingQuotationsCount,
    },
    foods: {
      items: computedFoods,
      subtotal: foodsSubtotal.toFixed(2),
    },
    subtotal: subtotalBeforeCharges.toFixed(2),
    charges: computedCharges,
    totalCharges: totalCharges.toFixed(2),
    discount: discountDecimal.toFixed(2),
    taxes: computedTaxes,
    totalTax: totalTax.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  };
};

export const PricingService = {
  calculatePrice,
};

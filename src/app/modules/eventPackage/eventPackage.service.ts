import prisma from "../../utils/prisma";
import AppError from "../../errors/AppError";
import httpStatus from "http-status";
import { slugify } from "../../utils/slug";
import { toDecimal } from "../../utils/money";
import { ICreateEventPackage, IUpdateEventPackage } from "./eventPackage.interface";

let seededCheckDone = false;

const ensureDefaultEventPackages = async () => {
  if (seededCheckDone) return;
  const existingCount = await prisma.eventPackage.count();
  if (existingCount > 0) {
    seededCheckDone = true;
    return;
  }

  const [eventTypes, services, foodItems] = await Promise.all([
    prisma.eventType.findMany({ where: { deletedAt: null } }),
    prisma.service.findMany({ where: { isActive: true, deletedAt: null } }),
    prisma.foodItem.findMany({ where: { isActive: true, deletedAt: null } }),
  ]);

  if (eventTypes.length === 0) {
    seededCheckDone = true;
    return;
  }

  const pickServiceIds = (keywords: string[], fallbackCount = 3): string[] => {
    const matched = services
      .filter((s) =>
        keywords.some(
          (k) =>
            s.name.toLowerCase().includes(k) ||
            s.slug.toLowerCase().includes(k)
        )
      )
      .map((s) => s.id);
    if (matched.length > 0) return matched.slice(0, 4);
    return services.slice(0, fallbackCount).map((s) => s.id);
  };

  const pickFoodIds = (keywords: string[], fallbackCount = 3): string[] => {
    const matched = foodItems
      .filter((f) =>
        keywords.some(
          (k) =>
            f.name.toLowerCase().includes(k) ||
            f.slug.toLowerCase().includes(k)
        )
      )
      .map((f) => f.id);
    if (matched.length > 0) return matched.slice(0, 4);
    return foodItems.slice(0, fallbackCount).map((f) => f.id);
  };

  const templatesBySlug: Record<
    string,
    {
      name: string;
      subtitle: string;
      description: string;
      badge: string;
      basePrice: number;
      pricePerPerson: number;
      includedGuests: number;
      minGuests: number;
      maxGuests: number;
      isFeatured: boolean;
      features: string[];
      serviceKeywords: string[];
      foodKeywords: string[];
    }[]
  > = {
    wedding: [
      {
        name: "Royal Grand Wedding Gala",
        subtitle: "Complete luxury stage, cinematic team & Shahi feast",
        description:
          "Our flagship all-inclusive wedding celebration package with grand floral stage decor, 4K drone cinematography, bridal makeover, and royal Kacchi feast.",
        badge: "Most Popular",
        basePrice: 145000,
        pricePerPerson: 650,
        includedGuests: 150,
        minGuests: 50,
        maxGuests: 1200,
        isFeatured: true,
        features: [
          "Royal Floral Stage & Hall Decoration",
          "Senior Wedding Photography + 4K Drone Cinematography",
          "Bridal Glam Makeover & DJ Sound Rig",
          "Shahi Mutton Kacchi, Roast & Borhani Feast (150 Guests Included)",
          "Instant AI Face-Match Photo Finder Portal (10 GB Cloud)",
        ],
        serviceKeywords: ["wedding", "stage", "photo", "cine", "makeup", "dj"],
        foodKeywords: ["kacchi", "polao", "roast", "borhani", "firni", "rezala"],
      },
      {
        name: "Classic Nikah & Reception",
        subtitle: "Elegant intimate setup with photography & catering",
        description:
          "Perfectly curated for intimate Nikah ceremonies and boutique receptions with aesthetic stage setup, photography, and traditional dining.",
        badge: "Best Value",
        basePrice: 75000,
        pricePerPerson: 480,
        includedGuests: 100,
        minGuests: 30,
        maxGuests: 500,
        isFeatured: false,
        features: [
          "Aesthetic Floral Backdrop & Entrance Gate",
          "Full-Day Event Photography Coverage",
          "Acoustic Sound & Ambient Warm Lighting",
          "Chinigura Polao, Chicken Roast & Dessert Platter (100 Guests Included)",
          "AI Guest Photo Delivery Portal (5 GB Cloud)",
        ],
        serviceKeywords: ["stage", "photo", "light", "sound"],
        foodKeywords: ["polao", "roast", "zarda", "borhani"],
      },
    ],
    birthday: [
      {
        name: "Wonderland Birthday Bash",
        subtitle: "3D theme balloon arch, designer cake & party feast",
        description:
          "Turn any birthday into an unforgettable celebration with custom theme decoration, designer multi-tier cake, live music, and party catering.",
        badge: "Top Pick",
        basePrice: 38000,
        pricePerPerson: 380,
        includedGuests: 60,
        minGuests: 20,
        maxGuests: 300,
        isFeatured: true,
        features: [
          "Custom 3D Theme Stage & Balloon Arch Decor",
          "Designer Multi-Tier Celebration Cake",
          " Candid Birthday Photography & Highlight Reel",
          "Appetizer Platter, Polao & Dessert Buffet (60 Guests Included)",
          "Instant AI Photo Finder for Party Guests",
        ],
        serviceKeywords: ["birthday", "cake", "photo", "dj"],
        foodKeywords: ["polao", "roast", "kabab", "dessert"],
      },
    ],
    "get-together": [
      {
        name: "Warm Reunion & Family Feast",
        subtitle: "Cozy lounge setup, live music & buffet dinner",
        description:
          "Designed for family reunions, alumni meetups, and friend get-togethers with warm ambient decor, acoustic music, and hearty dining.",
        badge: "Reunion Special",
        basePrice: 42000,
        pricePerPerson: 420,
        includedGuests: 80,
        minGuests: 20,
        maxGuests: 400,
        isFeatured: false,
        features: [
          "Warm Lounge Seating & Fairy Light Ambience",
          "Live Acoustic Sound & Musical Setup",
          "Group & Candid Event Photography",
          "Full Buffet Dinner & Welcome Drinks (80 Guests Included)",
          "AI Photo Gallery for Instant Group Sharing",
        ],
        serviceKeywords: ["sound", "light", "photo", "stage"],
        foodKeywords: ["polao", "roast", "beef", "borhani"],
      },
    ],
    "corporate-event": [
      {
        name: "Executive Summit & Gala Package",
        subtitle: "LED stage, pro AV rig, media coverage & executive dining",
        description:
          "End-to-end corporate convention, product launch, or annual gala dinner package with professional sound, lighting, branding stage, and hospitality.",
        badge: "Enterprise",
        basePrice: 110000,
        pricePerPerson: 580,
        includedGuests: 120,
        minGuests: 30,
        maxGuests: 1000,
        isFeatured: true,
        features: [
          "Corporate Branded Stage, Podium & Dynamic Lighting",
          "Professional Line-Array Sound & Wireless Mic Rig",
          "Corporate Event Photography & Recap Video",
          "Executive Buffet Lunch/Dinner & Refreshments (120 Guests Included)",
          "Branded AI Photo Portal for Attendees",
        ],
        serviceKeywords: ["venue", "sound", "light", "photo", "stage"],
        foodKeywords: ["polao", "roast", "mutton", "kabab"],
      },
    ],
    engagement: [
      {
        name: "Royal Ring Exchange Package",
        subtitle: "Romantic floral stage, couple shoot & dinner",
        description:
          "Celebrate your engagement with a dreamy floral ring-exchange stage, glam makeup, couple portraiture, and fine dining.",
        badge: "Romantic Tier",
        basePrice: 58000,
        pricePerPerson: 460,
        includedGuests: 80,
        minGuests: 25,
        maxGuests: 400,
        isFeatured: true,
        features: [
          "Romantic Floral Ring-Exchange Stage & Walkway",
          "Engagement Makeup & Couple Portrait Session",
          "Ambient Lighting & Soft Musical Backdrop",
          "Signature Dinner Menu for 80 Guests Included",
          "AI Photo Sharing Link for Family & Guests",
        ],
        serviceKeywords: ["stage", "makeup", "photo", "light"],
        foodKeywords: ["polao", "roast", "kacchi", "borhani"],
      },
    ],
    anniversary: [
      {
        name: "Milestone Anniversary Celebration",
        subtitle: "Vintage floral decor, cake, live music & gala dinner",
        description:
          "Honor your cherished milestone anniversary with an intimate floral stage, custom celebration cake, memory slideshow, and curated feast.",
        badge: "Milestone",
        basePrice: 48000,
        pricePerPerson: 450,
        includedGuests: 70,
        minGuests: 20,
        maxGuests: 350,
        isFeatured: false,
        features: [
          "Elegant Anniversary Stage & Memory Frame Setup",
          "Designer Anniversary Cake & Floral Bouquet",
          "Event Photography & Family Portrait Coverage",
          "Curated Dinner Buffet (70 Guests Included)",
          "Instant AI Guest Photo Album",
        ],
        serviceKeywords: ["cake", "stage", "photo", "sound"],
        foodKeywords: ["polao", "roast", "firni", "borhani"],
      },
    ],
  };

  let orderCounter = 1;
  for (const et of eventTypes) {
    const list = templatesBySlug[et.slug] || [
      {
        name: `${et.name} Signature Package`,
        subtitle: `All-inclusive ${et.name.toLowerCase()} celebration package`,
        description:
          et.description ||
          `Curated ${et.name.toLowerCase()} package with stage decor, photography, catering, and AI photo sharing.`,
        badge: "Curated",
        basePrice: 55000,
        pricePerPerson: 450,
        includedGuests: 80,
        minGuests: et.minGuests || 20,
        maxGuests: et.maxGuests || 400,
        isFeatured: orderCounter <= 4,
        features: [
          `Complete ${et.name} Stage & Venue Styling`,
          "Professional Event Photography & Highlights",
          "Sound System & Ambient Lighting",
          "Signature Catering Menu (80 Guests Included)",
          "Instant AI Face-Match Guest Photo Portal",
        ],
        serviceKeywords: ["stage", "photo", "sound"],
        foodKeywords: ["polao", "roast", "borhani"],
      },
    ];

    for (const tpl of list) {
      const slug = slugify(`${et.slug}-${tpl.name}`);
      await prisma.eventPackage.upsert({
        where: { slug },
        update: {},
        create: {
          name: tpl.name,
          slug,
          subtitle: tpl.subtitle,
          description: tpl.description,
          coverImage: et.imageUrl || "/images/categories/wedding.jpg",
          badge: tpl.badge,
          eventTypeId: et.id,
          basePrice: toDecimal(tpl.basePrice),
          pricePerPerson: toDecimal(tpl.pricePerPerson),
          includedGuests: tpl.includedGuests,
          minGuests: tpl.minGuests,
          maxGuests: tpl.maxGuests,
          features: tpl.features,
          includedServiceIds: pickServiceIds(tpl.serviceKeywords),
          includedFoodItemIds: pickFoodIds(tpl.foodKeywords),
          includesAiPhotoShare: true,
          aiStorageLimitMB: 5000,
          isFeatured: tpl.isFeatured,
          isActive: true,
          displayOrder: orderCounter++,
        },
      });
    }
  }

  seededCheckDone = true;
};

const hydratePackages = async (packages: any[]) => {
  if (packages.length === 0) return [];

  const allServiceIds = Array.from(
    new Set(packages.flatMap((p) => p.includedServiceIds || []))
  );
  const allFoodIds = Array.from(
    new Set(packages.flatMap((p) => p.includedFoodItemIds || []))
  );

  const [services, foodItems] = await Promise.all([
    allServiceIds.length > 0
      ? prisma.service.findMany({
          where: { id: { in: allServiceIds }, deletedAt: null },
          include: { category: true },
        })
      : Promise.resolve([]),
    allFoodIds.length > 0
      ? prisma.foodItem.findMany({
          where: { id: { in: allFoodIds }, deletedAt: null },
          include: { category: true },
        })
      : Promise.resolve([]),
  ]);

  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const foodMap = new Map(foodItems.map((f) => [f.id, f]));

  return packages.map((pkg) => ({
    ...pkg,
    basePrice: Number(pkg.basePrice || 0),
    pricePerPerson: Number(pkg.pricePerPerson || 0),
    includedServices: (pkg.includedServiceIds || [])
      .map((id: string) => serviceMap.get(id))
      .filter(Boolean),
    includedFoodItems: (pkg.includedFoodItemIds || [])
      .map((id: string) => foodMap.get(id))
      .filter(Boolean),
  }));
};

const getAllEventPackages = async (query: {
  eventTypeId?: string;
  eventTypeSlug?: string;
  includeInactive?: boolean;
  isFeatured?: boolean;
}) => {
  await ensureDefaultEventPackages();

  const where: any = {};
  if (!query.includeInactive) {
    where.isActive = true;
  }
  if (query.eventTypeId) {
    where.eventTypeId = query.eventTypeId;
  }
  if (query.eventTypeSlug && query.eventTypeSlug !== "all") {
    where.eventType = { slug: query.eventTypeSlug };
  }
  if (query.isFeatured !== undefined) {
    where.isFeatured = query.isFeatured;
  }

  const packages = await prisma.eventPackage.findMany({
    where,
    include: {
      eventType: true,
      _count: { select: { events: true } },
    },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
  });

  return hydratePackages(packages);
};

const getEventPackageById = async (id: string) => {
  await ensureDefaultEventPackages();

  const pkg = await prisma.eventPackage.findFirst({
    where: {
      OR: [{ id }, { slug: id }],
    },
    include: {
      eventType: true,
      _count: { select: { events: true } },
    },
  });

  if (!pkg) {
    throw new AppError(httpStatus.NOT_FOUND, "Event package not found!");
  }

  const [hydrated] = await hydratePackages([pkg]);
  return hydrated;
};

const createEventPackage = async (payload: ICreateEventPackage) => {
  const eventType = await prisma.eventType.findUnique({
    where: { id: payload.eventTypeId },
  });
  if (!eventType || eventType.deletedAt) {
    throw new AppError(httpStatus.NOT_FOUND, "Selected event type does not exist!");
  }

  const baseSlug = payload.slug ? slugify(payload.slug) : slugify(payload.name);
  const existing = await prisma.eventPackage.findUnique({ where: { slug: baseSlug } });
  const finalSlug = existing ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const created = await prisma.eventPackage.create({
    data: {
      name: payload.name,
      slug: finalSlug,
      subtitle: payload.subtitle || null,
      description: payload.description || null,
      coverImage: payload.coverImage || eventType.imageUrl || null,
      badge: payload.badge || null,
      eventTypeId: payload.eventTypeId,
      basePrice: toDecimal(payload.basePrice),
      pricePerPerson: toDecimal(payload.pricePerPerson ?? 0),
      includedGuests: payload.includedGuests ?? 100,
      minGuests: payload.minGuests ?? 20,
      maxGuests: payload.maxGuests ?? null,
      features: payload.features || [],
      includedServiceIds: payload.includedServiceIds || [],
      includedFoodItemIds: payload.includedFoodItemIds || [],
      includesAiPhotoShare: payload.includesAiPhotoShare ?? true,
      aiStorageLimitMB: payload.aiStorageLimitMB ?? 5000,
      isFeatured: payload.isFeatured ?? false,
      isActive: payload.isActive ?? true,
      displayOrder: payload.displayOrder ?? 0,
    },
    include: { eventType: true },
  });

  const [hydrated] = await hydratePackages([created]);
  return hydrated;
};

const updateEventPackage = async (id: string, payload: IUpdateEventPackage) => {
  const existing = await prisma.eventPackage.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Event package not found!");
  }

  let slugToUse = existing.slug;
  if (payload.slug && slugify(payload.slug) !== existing.slug) {
    const candidate = slugify(payload.slug);
    const conflict = await prisma.eventPackage.findFirst({
      where: { slug: candidate, id: { not: id } },
    });
    if (conflict) {
      throw new AppError(httpStatus.CONFLICT, `Slug '${candidate}' is already in use.`);
    }
    slugToUse = candidate;
  }

  const updated = await prisma.eventPackage.update({
    where: { id },
    data: {
      name: payload.name ?? existing.name,
      slug: slugToUse,
      subtitle: payload.subtitle !== undefined ? payload.subtitle : existing.subtitle,
      description: payload.description !== undefined ? payload.description : existing.description,
      coverImage: payload.coverImage !== undefined ? payload.coverImage : existing.coverImage,
      badge: payload.badge !== undefined ? payload.badge : existing.badge,
      eventTypeId: payload.eventTypeId ?? existing.eventTypeId,
      basePrice:
        payload.basePrice !== undefined ? toDecimal(payload.basePrice) : existing.basePrice,
      pricePerPerson:
        payload.pricePerPerson !== undefined
          ? toDecimal(payload.pricePerPerson)
          : existing.pricePerPerson,
      includedGuests: payload.includedGuests ?? existing.includedGuests,
      minGuests: payload.minGuests ?? existing.minGuests,
      maxGuests: payload.maxGuests !== undefined ? payload.maxGuests : existing.maxGuests,
      features: payload.features !== undefined ? payload.features : existing.features,
      includedServiceIds:
        payload.includedServiceIds !== undefined
          ? payload.includedServiceIds
          : existing.includedServiceIds,
      includedFoodItemIds:
        payload.includedFoodItemIds !== undefined
          ? payload.includedFoodItemIds
          : existing.includedFoodItemIds,
      includesAiPhotoShare:
        payload.includesAiPhotoShare ?? existing.includesAiPhotoShare,
      aiStorageLimitMB: payload.aiStorageLimitMB ?? existing.aiStorageLimitMB,
      isFeatured: payload.isFeatured ?? existing.isFeatured,
      isActive: payload.isActive ?? existing.isActive,
      displayOrder: payload.displayOrder ?? existing.displayOrder,
    },
    include: { eventType: true },
  });

  const [hydrated] = await hydratePackages([updated]);
  return hydrated;
};

const toggleActiveEventPackage = async (id: string) => {
  const existing = await prisma.eventPackage.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Event package not found!");
  }

  const updated = await prisma.eventPackage.update({
    where: { id },
    data: { isActive: !existing.isActive },
    include: { eventType: true },
  });

  const [hydrated] = await hydratePackages([updated]);
  return hydrated;
};

const deleteEventPackage = async (id: string) => {
  const existing = await prisma.eventPackage.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Event package not found!");
  }

  await prisma.eventPackage.delete({ where: { id } });
  return { message: "Event package deleted successfully!" };
};

export const EventPackageService = {
  getAllEventPackages,
  getEventPackageById,
  createEventPackage,
  updateEventPackage,
  toggleActiveEventPackage,
  deleteEventPackage,
};

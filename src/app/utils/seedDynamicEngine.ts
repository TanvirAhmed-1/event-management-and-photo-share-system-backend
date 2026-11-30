import prisma from "./prisma";
import { toDecimal } from "./money";
import { slugify } from "./slug";

export const seedDynamicEngine = async () => {
  console.log("🌱 [Seed] Checking and seeding full demo data (Event Types, Services, Service Packages, Food, Event Packages)...");

  // =========================================================================
  // 1. Seed & Update Event Types (6 Categories)
  // =========================================================================
  const eventTypesData = [
    {
      name: "Wedding",
      slug: "wedding",
      description: "Royal stages, bridal photography, and bespoke grand wedding celebrations.",
      imageUrl: "/images/categories/wedding.jpg",
      minGuests: 50,
      maxGuests: 2000,
      defaultGuests: 200,
      displayOrder: 1,
    },
    {
      name: "Birthday",
      slug: "birthday",
      description: "Fun balloon decors, designer cakes, and vibrant birthday celebration parties.",
      imageUrl: "/images/categories/birthday.jpg",
      minGuests: 20,
      maxGuests: 400,
      defaultGuests: 60,
      displayOrder: 2,
    },
    {
      name: "Get Together",
      slug: "get-together",
      description: "Heartwarming family reunions, alumni meetups, and live musical feasts.",
      imageUrl: "/images/categories/get-together.jpg",
      minGuests: 15,
      maxGuests: 350,
      defaultGuests: 80,
      displayOrder: 3,
    },
    {
      name: "Corporate Event",
      slug: "corporate-event",
      description: "Executive townhalls, product launches, conventions, and annual gala dinners.",
      imageUrl: "/images/categories/corporate.jpg",
      minGuests: 30,
      maxGuests: 1200,
      defaultGuests: 150,
      displayOrder: 4,
    },
    {
      name: "Engagement",
      slug: "engagement",
      description: "Floral ring exchange stages, candlelight ambiences, and couple photo sessions.",
      imageUrl: "/images/categories/engagement.jpg",
      minGuests: 25,
      maxGuests: 500,
      defaultGuests: 100,
      displayOrder: 5,
    },
    {
      name: "Anniversary",
      slug: "anniversary",
      description: "Cherished milestone celebrations, vintage themes, and memory albums.",
      imageUrl: "/images/categories/anniversary.jpg",
      minGuests: 20,
      maxGuests: 400,
      defaultGuests: 80,
      displayOrder: 6,
    },
  ];

  const eventTypeMap = new Map<string, string>();

  for (const et of eventTypesData) {
    const upserted = await prisma.eventType.upsert({
      where: { slug: et.slug },
      update: {
        imageUrl: et.imageUrl,
        description: et.description,
        minGuests: et.minGuests,
        maxGuests: et.maxGuests,
        defaultGuests: et.defaultGuests,
        isActive: true,
      },
      create: et,
    });
    eventTypeMap.set(et.slug, upserted.id);

    const fieldsCount = await prisma.eventTypeField.count({
      where: { eventTypeId: upserted.id },
    });
    if (fieldsCount === 0) {
      await prisma.eventTypeField.createMany({
        data: [
          { eventTypeId: upserted.id, key: "eventName", label: "Event Name", fieldType: "TEXT", isRequired: true, isEnabled: true, displayOrder: 1 },
          { eventTypeId: upserted.id, key: "eventDate", label: "Event Date", fieldType: "DATE", isRequired: true, isEnabled: true, displayOrder: 2 },
          { eventTypeId: upserted.id, key: "eventTime", label: "Event Time", fieldType: "TEXT", isRequired: false, isEnabled: true, displayOrder: 3 },
          { eventTypeId: upserted.id, key: "venue", label: "Venue / Location", fieldType: "TEXT", isRequired: true, isEnabled: true, displayOrder: 4 },
          { eventTypeId: upserted.id, key: "guestCount", label: "Expected Guest Count", fieldType: "NUMBER", isRequired: true, isEnabled: true, displayOrder: 5 },
          { eventTypeId: upserted.id, key: "description", label: "Special Requirements", fieldType: "TEXT", isRequired: false, isEnabled: true, displayOrder: 6 },
        ],
      });
    }
  }

  // =========================================================================
  // 2. Seed Service Categories (8 Full Categories)
  // =========================================================================
  const serviceCategories = [
    { name: "Photography & Video", slug: "photography-video", displayOrder: 1 },
    { name: "Food & Catering", slug: "food-catering", displayOrder: 2 },
    { name: "Lighting & Sound", slug: "sound-lighting", displayOrder: 3 },
    { name: "AI Photo Storage & Cloud", slug: "photo-storage", displayOrder: 4 },
    { name: "Decoration & Stage", slug: "decoration-stage", displayOrder: 5 },
    { name: "Venues & Hospitality", slug: "venue-booking", displayOrder: 6 },
    { name: "Beauty, Mehendi & Makeover", slug: "beauty-makeup", displayOrder: 7 },
    { name: "Entertainment & Cakes", slug: "entertainment", displayOrder: 8 },
  ];

  const serviceCategoryMap = new Map<string, string>();
  for (const sc of serviceCategories) {
    const upserted = await prisma.serviceCategory.upsert({
      where: { slug: sc.slug },
      update: { name: sc.name, displayOrder: sc.displayOrder, isActive: true },
      create: sc,
    });
    serviceCategoryMap.set(sc.slug, upserted.id);
  }

  // =========================================================================
  // 3. Seed Services + Tiered ServicePackages (3 packages per service!)
  // =========================================================================
  const servicesData = [
    {
      name: "Event & Bridal Photography",
      slug: "photography",
      categorySlug: "photography-video",
      pricingModel: "FIXED" as const,
      basePrice: 12000,
      unitLabel: "per team",
      images: [
        "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Full-frame mirrorless event photography with color-graded high-res portraits and AI facial delivery.",
      aiPhotoShareMode: "INCLUDED" as const,
      aiAddonPrice: 0,
      isVendorBased: true,
      packages: [
        {
          name: "Essential Portrait Tier",
          pricingModel: "FIXED" as const,
          price: 12000,
          description: "1 Senior Photographer + 1 Assistant for 5 hours coverage.",
          features: ["1 Senior Photographer", "250+ Color-Graded Photos", "Instant AI Face-Match Gallery"],
        },
        {
          name: "Royal Dual-Shooter Tier",
          pricingModel: "FIXED" as const,
          price: 22000,
          description: "2 Senior Photographers covering stage, couple session & candid moments.",
          features: ["2 Senior Photographers", "500+ Edited High-Res Photos", "Printed Photo Story Album", "AI Guest Photo Portal"],
        },
        {
          name: "Grand Signature Media Team",
          pricingModel: "FIXED" as const,
          price: 35000,
          description: "3 Photographers + Studio Lighting Rig for grand weddings & galas.",
          features: ["3 Master Photographers", "Unlimited Raw + 800 Edited Shots", "2 Luxury Velvet Photo Books", "VIP Same-Day AI Gallery"],
        },
      ],
    },
    {
      name: "4K Cinematic Videography & Drone",
      slug: "videography",
      categorySlug: "photography-video",
      pricingModel: "PER_DAY" as const,
      basePrice: 20000,
      unitLabel: "per day",
      images: [
        "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?q=80&w=800&auto=format&fit=crop",
      ],
      description: "4K gimbal cinematography, aerial drone coverage, and emotional wedding/event trailers.",
      aiPhotoShareMode: "NONE" as const,
      isVendorBased: true,
      packages: [
        {
          name: "Standard HD Event Film",
          pricingModel: "PER_DAY" as const,
          price: 18000,
          description: "1 Cinematographer with gimbal stabilizer and highlight edit.",
          features: ["1 Cinematographer", "3-Min Cinematic Teaser", "30-Min Full Documentary Edit"],
        },
        {
          name: "4K Cinema + Aerial Drone Tier",
          pricingModel: "PER_DAY" as const,
          price: 28000,
          description: "2 Cinematographers + 4K Aerial Drone pilot for outdoor & hall shots.",
          features: ["2 4K Cinema Cameras", "4K Drone Aerial Shots", "5-Min Story Trailer + 45-Min Feature Film"],
        },
        {
          name: "Red/FX Cinema Production Tier",
          pricingModel: "PER_DAY" as const,
          price: 45000,
          description: "Multi-cam cinema production crew with crane/jib and same-day edit.",
          features: ["3 Cinema Cameras + Drone", "Same-Day Big Screen Teaser", "Multi-Angle Full Event Master"],
        },
      ],
    },
    {
      name: "Royal Stage & Hall Decoration",
      slug: "wedding-decoration",
      categorySlug: "decoration-stage",
      pricingModel: "FIXED" as const,
      basePrice: 25000,
      unitLabel: "per venue",
      images: [
        "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Complete floral chandelier, entrance gate, walkway, and royal wedding hall transformation.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Classic Fresh Floral Setup",
          pricingModel: "FIXED" as const,
          price: 25000,
          description: "Fresh rose & orchid stage backdrop with entrance arch and red carpet.",
          features: ["20ft Floral Stage Backdrop", "Floral Entrance Gate", "VIP Couple Sofa & Carpet"],
        },
        {
          name: "Royal Crystal & Chandelier Decor",
          pricingModel: "FIXED" as const,
          price: 48000,
          description: "Grand crystal chandeliers, hanging floral ceiling, and photo booth corner.",
          features: ["32ft 3D Royal Stage", "Crystal Chandeliers & Walkway", "Dedicated Selfie & Photo Booth", "Head Table Floral Styling"],
        },
        {
          name: "Mughal Palace Grand Hall Theme",
          pricingModel: "FIXED" as const,
          price: 85000,
          description: "Bespoke architectural arches, imported Dutch blooms, and full hall drapery.",
          features: ["Full Hall Ceiling Canopy", "Imported Orchids & Hydrangeas", "2 Photo Booths + Lounge Zone", "Custom Neon Monogram"],
        },
      ],
    },
    {
      name: "3D Theme Birthday Decoration",
      slug: "birthday-decoration",
      categorySlug: "decoration-stage",
      pricingModel: "FIXED" as const,
      basePrice: 10000,
      unitLabel: "per setup",
      images: [
        "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Pastel & chrome balloon garlands, 3D theme cutouts, neon signage, and cake pedestals.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Pastel Balloon Arch & Backdrop",
          pricingModel: "FIXED" as const,
          price: 10000,
          description: "Organic balloon arch, happy birthday neon sign, and cake cylinder stand.",
          features: ["12ft Balloon Garland Backdrop", "LED Neon Sign", "Cake Pedestal & Table Skirt"],
        },
        {
          name: "3D Character Wonderland Theme",
          pricingModel: "FIXED" as const,
          price: 18500,
          description: "Custom 3D cartoon/theme cutouts, entrance arch, and kids table styling.",
          features: ["18ft 3D Thematic Stage", "Custom Name Cutout & Props", "Balloon Entrance Tunnel", "Candy Cart Display"],
        },
        {
          name: "Luxury Metallic & Floral Bash",
          pricingModel: "FIXED" as const,
          price: 30000,
          description: " shimmer sequin wall, fresh flower accents, and interactive photo zone.",
          features: ["24ft Shimmer Sequin Wall", "Chrome Balloons + Fresh Florals", "360 Photo Platform Area"],
        },
      ],
    },
    {
      name: "Signature Stage Decoration",
      slug: "stage-decoration",
      categorySlug: "decoration-stage",
      pricingModel: "FIXED" as const,
      basePrice: 15000,
      unitLabel: "per stage",
      images: [
        "https://images.unsplash.com/photo-1478146896981-b80fe463b330?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Bespoke stage design with floral frames, warm spots, and luxury seating for receptions & corporate stages.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Minimalist Floral Frame Stage",
          pricingModel: "FIXED" as const,
          price: 15000,
          description: "Clean modern geometric floral arches with warm spotlighting.",
          features: ["16ft Stage Design", "Designer Sofa / Podium", "Warm Par-Can Stage Lights"],
        },
        {
          name: "Velvet & Gold Royal Stage",
          pricingModel: "FIXED" as const,
          price: 28000,
          description: "Rich velvet drapery, gold Roman pillars, and lush floral arrangements.",
          features: ["24ft Royal Stage", "Gold Pillars & Chandeliers", "Floral Staircase Accents"],
        },
        {
          name: "LED Screen & Concert Stage",
          pricingModel: "FIXED" as const,
          price: 50000,
          description: "P3 high-res LED video wall stage for corporate galas and musical nights.",
          features: ["16x10ft P3 LED Video Wall", "Truss Framing & Moving Heads", "Branded Stage Wings"],
        },
      ],
    },
    {
      name: "Premium Convention Venues",
      slug: "venue",
      categorySlug: "venue-booking",
      pricingModel: "FIXED" as const,
      basePrice: 45000,
      unitLabel: "per shift",
      images: [
        "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Air-conditioned luxury banquet halls and convention centers with VIP bridal suites and valet parking.",
      aiPhotoShareMode: "NONE" as const,
      isVendorBased: true,
      packages: [
        {
          name: "Boutique Banquet Hall (Up to 150 Guests)",
          pricingModel: "FIXED" as const,
          price: 45000,
          description: "Intimate AC banquet hall ideal for birthdays, engagements & reunions.",
          features: ["150 Guest Capacity", "Full AC + Generator Backup", "Bridal/Green Room Included"],
        },
        {
          name: "Grand Ballroom (Up to 450 Guests)",
          pricingModel: "FIXED" as const,
          price: 95000,
          description: "Pillarless luxury ballroom with chandelier ceiling and 100+ car parking.",
          features: ["450 Guest Capacity", "Pillarless High-Ceiling Hall", "Valet Parking & Security", "2 VIP Suites"],
        },
        {
          name: "Royal Convention Hall (Up to 1000 Guests)",
          pricingModel: "FIXED" as const,
          price: 175000,
          description: "Full convention floor with separate dining hall and main ceremony arena.",
          features: ["1000+ Guest Capacity", "Separate Main & Dining Halls", "Dedicated Event Concierge"],
        },
      ],
    },
    {
      name: "Acoustic Rig & Dynamic Lighting",
      slug: "sound-system-lighting",
      categorySlug: "sound-lighting",
      pricingModel: "PER_DAY" as const,
      basePrice: 12000,
      unitLabel: "per day",
      images: [
        "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=800&auto=format&fit=crop",
      ],
      description: "JBL line-array sound system, wireless digital microphones, and DMX intelligent beam lighting.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Ambient Hall Lighting & PA Sound",
          pricingModel: "PER_DAY" as const,
          price: 12000,
          description: "2 JBL active speakers, 2 wireless mics, and 16 warm LED par lights.",
          features: ["JBL Dual PA System", "2 Shure Wireless Mics", "16 Warm Ambient Wash Lights"],
        },
        {
          name: "Pro Concert Sound & DMX Beam Rig",
          pricingModel: "PER_DAY" as const,
          price: 24000,
          description: "4 Top + 2 Sub JBL rig with 8 sharpy moving-head beams and smoke machine.",
          features: ["JBL Sub + Line Array Rig", "8 DMX Moving Head Beams", "Dedicated Sound & Light Engineer"],
        },
        {
          name: "Arena Gala & Architectural Uplighting",
          pricingModel: "PER_DAY" as const,
          price: 40000,
          description: "Full venue architectural wash, truss rigging, and concert-grade audio.",
          features: ["Full Venue DMX Uplighting", "8-Speaker Surround Array", "Cold Sparkular & Low Fog Machine"],
        },
      ],
    },
    {
      name: "Bridal & Glam Makeover",
      slug: "makeup-artist",
      categorySlug: "beauty-makeup",
      pricingModel: "FIXED" as const,
      basePrice: 15000,
      unitLabel: "per session",
      images: [
        "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Certified celebrity makeup artists offering HD and Airbrush bridal & party makeovers.",
      aiPhotoShareMode: "NONE" as const,
      isVendorBased: true,
      packages: [
        {
          name: "Party & Engagement HD Glam",
          pricingModel: "FIXED" as const,
          price: 12000,
          description: "HD glow makeup, hairstyling, and saree/lehenga draping.",
          features: ["HD Long-Wear Makeup", "Custom Hairstyling & Florals", "Jewellery & Outfit Draping"],
        },
        {
          name: "Royal Airbrush Bridal Makeover",
          pricingModel: "FIXED" as const,
          price: 22000,
          description: "Waterproof silicone airbrush bridal look with premium lashes & extensions.",
          features: [" Temptu Airbrush Bridal Makeup", "Human Hair Extensions & Crown", "On-Venue Touchup Kit"],
        },
        {
          name: "Signature Bride + 3 Family Glam Pack",
          pricingModel: "FIXED" as const,
          price: 34000,
          description: "Complete royal bridal makeover plus 3 bridesmaids/family party makeovers.",
          features: ["1 Royal Airbrush Bridal Look", "3 Party HD Makeovers Included", "Senior Artist On-Site Service"],
        },
      ],
    },
    {
      name: "Designer Celebration Cakes",
      slug: "cake",
      categorySlug: "entertainment",
      pricingModel: "FIXED" as const,
      basePrice: 4500,
      unitLabel: "per cake",
      images: [
        "https://images.unsplash.com/photo-1535254973040-607b474cb50d?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Handcrafted multi-tiered fondant and Belgian chocolate celebration cakes tailored to your event theme.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "2-Tier Designer Theme Cake (4 lbs)",
          pricingModel: "FIXED" as const,
          price: 4500,
          description: "Custom 2-tier fondant or buttercream cake in Belgian chocolate or vanilla berry.",
          features: ["4 Pounds (2 Tiers)", "Custom Theme Toppers", "Belgian Chocolate / Red Velvet"],
        },
        {
          name: "3-Tier Royal Floral Cake (8 lbs)",
          pricingModel: "FIXED" as const,
          price: 9500,
          description: "3-tier wedding or milestone cake adorned with sugar flowers and gold leaf.",
          features: ["8 Pounds (3 Tiers)", "Edible Gold Leaf & Sugar Florals", "Cake Table Knife & Server Set"],
        },
        {
          name: "5-Tier Grand Chandelier Cake (15 lbs)",
          pricingModel: "FIXED" as const,
          price: 18500,
          description: "Showstopping 5-tier suspended chandelier cake for royal receptions.",
          features: ["15 Pounds (5 Tiers)", "Illuminated Chandelier Stand", "24 Cupcakes Tower Included"],
        },
      ],
    },
    {
      name: "Club DJ & Live Musical Band",
      slug: "dj-live-music",
      categorySlug: "entertainment",
      pricingModel: "PER_HOUR" as const,
      basePrice: 6000,
      unitLabel: "per hour",
      images: [
        "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=800&auto=format&fit=crop",
      ],
      description: "High-energy DJ turntables, Qawwali/Sufi nights, and live acoustic bands for weddings and galas.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Pro Event DJ & LED Booth",
          pricingModel: "FIXED" as const,
          price: 15000,
          description: "4-hour non-stop DJ performance with Pioneer controller and LED DJ console.",
          features: ["4 Hours Live DJ Mixing", "LED Front DJ Console", "Custom Playlist Curation"],
        },
        {
          name: "Live Acoustic & Folk Band",
          pricingModel: "FIXED" as const,
          price: 28000,
          description: "4-piece live acoustic band performing Bangla, Hindi & English classics.",
          features: ["4-Piece Live Band + Vocalist", "3 Hours Live Performance", "Stage Monitors & Mixer Included"],
        },
        {
          name: "Grand Qawwali / Concert Night + DJ",
          pricingModel: "FIXED" as const,
          price: 45000,
          description: "Full evening entertainment with live Qawwali/Band troupe followed by DJ afterparty.",
          features: ["6-Piece Live Troupe / Band", "2-Hour DJ Afterparty Set", " Cold Pyro Entry Effects"],
        },
      ],
    },
    // ==========================================
    // NEW CATEGORY: Food & Catering Services (PER_PERSON price base)
    // ==========================================
    {
      name: "Royal Mughal Kacchi & Polao Buffet",
      slug: "royal-kacchi-buffet",
      categorySlug: "food-catering",
      pricingModel: "PER_PERSON" as const,
      basePrice: 450,
      unitLabel: "per guest",
      images: [
        "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Full wedding & gala catering buffet featuring Old Dhaka basmati mutton kacchi, chicken roast, beef rezala, borhani, and shahi firni with Uniformed Waitstaff.",
      aiPhotoShareMode: "NONE" as const,
      isVendorBased: true,
      packages: [
        {
          name: "Classic Biye Bari Feast (6 Items)",
          pricingModel: "PER_PERSON" as const,
          price: 450,
          description: "Chinigura Polao / Kacchi, Chicken Roast, Jali Kabab, Salad, Borhani & Firni.",
          features: ["6-Course Traditional Menu", "Bone China Crockery & Cutlery", "Uniformed Catering Waitstaff"],
        },
        {
          name: "Shahi Mutton Kacchi & Rezala Platter (9 Items)",
          pricingModel: "PER_PERSON" as const,
          price: 650,
          description: "Basmati Mutton Kacchi, Ghee Polao, Chicken Roast, Beef Rezala, Tikka Kabab, Borhani, Jorda & Firni.",
          features: ["9-Course Royal Menu", "Chafing Dish Live Warmers", "VIP Head Table Silver Service", "Mineral Water & Soft Drinks"],
        },
        {
          name: "Grand Nawabi 14-Course Banquet",
          pricingModel: "PER_PERSON" as const,
          price: 950,
          description: "Complete luxury wedding banquet with Whole Mutton Leg Roast, King Prawn Malai, Kacchi, and Dessert Bar.",
          features: ["14-Course Nawabi Feast", "Whole Roasted Mutton Leg on Table", "Dedicated Waiter Per 12 Guests", "Live Paan & Shahi Kahwa Counter"],
        },
      ],
    },
    {
      name: "Live BBQ, Kabab & Shawarma Station",
      slug: "live-bbq-kabab-station",
      categorySlug: "food-catering",
      pricingModel: "PER_PERSON" as const,
      basePrice: 220,
      unitLabel: "per guest",
      images: [
        "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Interactive charcoal-grilled live kabab, butter naan, Turkish shawarma, and seafood BBQ counters for winter weddings and corporate nights.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Charcoal Chicken Tikka & Naan Counter",
          pricingModel: "PER_PERSON" as const,
          price: 220,
          description: "Live tandoor naan with Chicken Reshmi Kabab, Hariyali Tikka & Mint Chutney.",
          features: ["2 Live Tandoor & Grill Chefs", "Hot Butter & Garlic Naan", "3 Signature Dipping Sauces"],
        },
        {
          name: "Turkish Doner, Beef Sheek & Prawn Grill",
          pricingModel: "PER_PERSON" as const,
          price: 350,
          description: "Spinning Turkish Shawarma, Beef Boti Kabab, Tandoori Prawn & Rumali Roti.",
          features: ["Live Shawarma Spit & Charcoal Grill", "Jumbo Tandoori Prawns", "Unlimited Rumali Roti & Parathas"],
        },
        {
          name: "Royal Lamb Chops, Steak & Seafood BBQ",
          pricingModel: "PER_PERSON" as const,
          price: 520,
          description: "Premium smokehouse grill featuring lamb chops, pomfret fish BBQ, and ribeye skewers.",
          features: ["Imported Lamb Chops & Pomfret", "Live Wood-Fired Smoker", "Grilled Pineapple & Cheese Platter"],
        },
      ],
    },
    {
      name: "Artisanal Dessert, Mithai & Mocktail Bar",
      slug: "dessert-mocktail-bar",
      categorySlug: "food-catering",
      pricingModel: "PER_PERSON" as const,
      basePrice: 140,
      unitLabel: "per guest",
      images: [
        "https://images.unsplash.com/photo-1551024709-8f23befc6f87?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Curated sweet lounge with earthen-pot Zafrani Firni, hot Gulab Jamun, Turkish Kunafa, and fresh fruit mocktail bartenders.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Classic Shahi Mithai & Borhani Bar",
          pricingModel: "PER_PERSON" as const,
          price: 140,
          description: "Zafrani Firni, Hot Roshogolla/Gulab Jamun, Shahi Jorda & Spiced Borhani.",
          features: ["4 Traditional Sweets & Drinks", "Clay Matka Presentation", "Dedicated Server Counter"],
        },
        {
          name: "Live Turkish Kunafa & Mocktail Lounge",
          pricingModel: "PER_PERSON" as const,
          price: 230,
          description: "Hot cheese Kunafa station alongside Blue Lagoon, Virgin Mojito & Mint Lemonade bar.",
          features: ["Live Hot Kunafa & Rabri", "3 Signature Fresh Mocktails", "Flair Bartender & Glassware"],
        },
        {
          name: "Belgian Chocolate Fountain & Gelato Cart",
          pricingModel: "PER_PERSON" as const,
          price: 340,
          description: "5-tier Belgian chocolate fountain with strawberries, waffles, macarons & 6 Italian gelatos.",
          features: ["5-Tier Belgian Chocolate Waterfall", "6 Flavors Artisanal Gelato", "Waffles, Strawberries & Macarons"],
        },
      ],
    },
    // ==========================================
    // NEW LIGHTING SERVICES (FIXED & PER_DAY price bases)
    // ==========================================
    {
      name: "Fairy Light Canopy & Architectural Illumination",
      slug: "fairy-architectural-lighting",
      categorySlug: "sound-lighting",
      pricingModel: "FIXED" as const,
      basePrice: 8500,
      unitLabel: "per venue",
      images: [
        "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Warm golden fairy light ceilings, Edison bulb tunnels, tree wrapping, and building facade pixel illumination for home & venue roofs.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Home / Rooftop Fairy Light Canopy",
          pricingModel: "FIXED" as const,
          price: 8500,
          description: "Dense warm-white fairy light canopy + entrance gate waterfall lights.",
          features: ["1,500 Sq.Ft Fairy Light Ceiling", "Entrance Waterfall Curtain", "Backup Power Cabling"],
        },
        {
          name: "Full Building Pixel & Lawn Wash Illumination",
          pricingModel: "FIXED" as const,
          price: 18000,
          description: "5-story building RGB pixel strips, garden tree wraps, and pathway bollards.",
          features: ["Full Building Facade Illumination", "20+ Garden Tree Light Wraps", "Warm LED Par Architectural Wash"],
        },
        {
          name: "Palace Chandelier & Edison Tunnel Grand Setup",
          pricingModel: "FIXED" as const,
          price: 32000,
          description: "40ft glowing Edison bulb entrance tunnel, suspended crystal chandeliers, and starlight canopy.",
          features: ["40ft arched Edison Light Tunnel", "6 Hanging Crystal Chandeliers", "3,500 Sq.Ft Starlight Sky Canopy"],
        },
      ],
    },
    {
      name: "DMX Intelligent Beam & Laser Light Show",
      slug: "dmx-beam-laser-lighting",
      categorySlug: "sound-lighting",
      pricingModel: "PER_DAY" as const,
      basePrice: 14000,
      unitLabel: "per day",
      images: [
        "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Computer-programmed DMX Sharpy moving heads, RGB laser projections, aluminum goal-post trusses, and atmospheric haze for concerts & receptions.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "6-Beam Stage Moving Head Rig",
          pricingModel: "PER_DAY" as const,
          price: 14000,
          description: "6 Sharpy moving-head beams on totem stands with DMX console operator.",
          features: ["6 Sharpy 7R Moving Heads", "12 LED RGBW Par Cans", "Live DMX Lighting Operator"],
        },
        {
          name: "Concert 12-Beam Truss + Haze & Strobe",
          pricingModel: "PER_DAY" as const,
          price: 26000,
          description: "24ft aluminum box truss with 12 beam/spot heads, blinders, and pro hazer.",
          features: ["24ft Aluminum Goal-Post Truss", "12 Beam & Gobo Spot Heads", "Arena Blinders & Haze Machine"],
        },
        {
          name: "Arena 3D Laser Show & Synced Matrix Rig",
          pricingModel: "PER_DAY" as const,
          price: 44000,
          description: "Timecoded 10W RGB laser show, 20 moving heads, and LED matrix stage bars.",
          features: ["Dual 10W Full-Color Lasers", "20 Moving Heads + Matrix Bars", "Timecoded Music-Sync Light Show"],
        },
      ],
    },
    // ==========================================
    // NEW CATEGORY: AI Photo Storage & Cloud (FIXED & PER_HOUR price bases)
    // ==========================================
    {
      name: "AI Face-Match Cloud Photo Storage",
      slug: "ai-photo-cloud-storage",
      categorySlug: "photo-storage",
      pricingModel: "FIXED" as const,
      basePrice: 1500,
      unitLabel: "per event vault",
      images: [
        "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=800&auto=format&fit=crop",
      ],
      description: "High-speed encrypted cloud photo vault powered by Eventora AI Face Recognition. Guests scan a selfie via QR code and download their photos in 2 seconds.",
      aiPhotoShareMode: "INCLUDED" as const,
      aiAddonPrice: 0,
      packages: [
        {
          name: "Starter 10 GB AI Photo Cloud (30 Days)",
          pricingModel: "FIXED" as const,
          price: 1500,
          description: "Up to 2,500 high-res photos with instant AI face matching and QR guest portal.",
          features: ["10 GB High-Speed Cloud Vault", "Up to 2,500 Event Photos", "Instant Selfie Face Search", "30-Day Active Guest Link"],
        },
        {
          name: "Wedding Pro 50 GB AI Face Vault (1 Year)",
          pricingModel: "FIXED" as const,
          price: 3500,
          description: "Up to 12,000 high-res photos across Holud, Wedding & Reception with custom PIN privacy.",
          features: ["50 GB Encrypted Cloud Storage", "Up to 12,000 High-Res Photos", "1-Click Guest ZIP Downloads", "1-Year Full Album Hosting"],
        },
        {
          name: "Unlimited 4K Raw & AI Photo Vault (3 Years)",
          pricingModel: "FIXED" as const,
          price: 7500,
          description: "250 GB multi-event master vault for raw uncompressed photos and 4K wedding films.",
          features: ["250 GB Raw + 4K Video Storage", "Priority GPU Face Indexing", "WhatsApp & Email Auto-Delivery", "3-Year Archival Guarantee"],
        },
      ],
    },
    {
      name: "Instant QR Selfie Kiosk & Live Photo Wall",
      slug: "qr-selfie-photo-kiosk",
      categorySlug: "photo-storage",
      pricingModel: "PER_HOUR" as const,
      basePrice: 2500,
      unitLabel: "per hour",
      images: [
        "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?q=80&w=800&auto=format&fit=crop",
      ],
      description: "On-venue touch kiosks, custom acrylic table QR cards, and real-time Wi-Fi camera tethering so guests get stage photos on their phones before leaving the hall.",
      aiPhotoShareMode: "INCLUDED" as const,
      aiAddonPrice: 0,
      packages: [
        {
          name: "30 Acrylic Table QR Standees + Cloud Portal",
          pricingModel: "PER_HOUR" as const,
          price: 2500,
          description: "Branded table QR cards and entrance banner linked to live AI photo finder.",
          features: ["30 Gold Acrylic Table QR Stands", "Entrance Welcome QR Easel", "Live Cloud Upload Assistant"],
        },
        {
          name: "Touchscreen AI Selfie Kiosk + Wi-Fi Tether",
          pricingModel: "PER_HOUR" as const,
          price: 4500,
          description: "43-inch vertical touch kiosk at venue entrance where guests scan faces & AirDrop/QR download.",
          features: ["43\" 4K Interactive Touch Kiosk", "Live Camera-to-Cloud Wi-Fi Sync", "Dedicated On-Site Tech Concierge"],
        },
        {
          name: "Dual Kiosk + Live LED Slideshow + Instant Prints",
          pricingModel: "PER_HOUR" as const,
          price: 7500,
          description: "2 AI kiosks, real-time big-screen photo mosaic wall, and unlimited thermal photo prints.",
          features: ["2 Interactive AI Photo Kiosks", "Live Big-Screen Photo Mosaic", "Unlimited 4x6 Souvenir Prints"],
        },
      ],
    },
    {
      name: "Long-Term 4K Raw & Cinema Family Archive",
      slug: "long-term-cinema-archive",
      categorySlug: "photo-storage",
      pricingModel: "FIXED" as const,
      basePrice: 4000,
      unitLabel: "per archive plan",
      images: [
        "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Multi-region cloud backup + engraved wooden USB 3.2 crystal box so your wedding raw files and 4K cinema films are never lost.",
      aiPhotoShareMode: "INCLUDED" as const,
      aiAddonPrice: 0,
      packages: [
        {
          name: "100 GB Cloud Vault + 64 GB Crystal USB Box",
          pricingModel: "FIXED" as const,
          price: 4000,
          description: "2-year cloud backup plus laser-engraved walnut & crystal USB keepsake.",
          features: ["100 GB Cloud Archive (2 Years)", "Engraved 64 GB USB 3.2 Keepsake", "Password-Protected Family Folders"],
        },
        {
          name: "500 GB Studio Raw Vault + 256 GB SSD Box",
          pricingModel: "FIXED" as const,
          price: 8500,
          description: "5-year dual-cloud backup for all raw CR3/ARW files, 4K drone footage & master edits.",
          features: ["500 GB Dual-Region Cloud (5 Years)", "256 GB Portable Mini SSD Included", "4K Online Streaming Theatre"],
        },
        {
          name: "2 TB Lifetime Family Legacy Vault",
          pricingModel: "FIXED" as const,
          price: 16000,
          description: "10-year 2 TB cloud storage with custom couple domain (e.g. rahim-ania.eventora.live).",
          features: ["2 TB Master Cloud Vault (10 Years)", "Custom Couple Web Domain", "1 TB Rugged SSD + Velvet Box"],
        },
      ],
    },
    // ==========================================
    // ADDITIONAL SPECIALTY SERVICES ACROSS CATEGORIES
    // ==========================================
    {
      name: "Instant Polaroid & 360 Spin Photo Booth",
      slug: "polaroid-360-photobooth",
      categorySlug: "photography-video",
      pricingModel: "PER_HOUR" as const,
      basePrice: 3500,
      unitLabel: "per hour",
      images: [
        "https://images.unsplash.com/photo-1527529482837-4698179dc6ce?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Interactive 360 slow-mo video spinner, Vogue magazine cover booth, and instant retro Polaroid print station with fun props.",
      aiPhotoShareMode: "INCLUDED" as const,
      aiAddonPrice: 0,
      packages: [
        {
          name: "Retro Polaroid & Props Print Booth",
          pricingModel: "PER_HOUR" as const,
          price: 3500,
          description: "DSLR mirror booth with custom photo frame template and instant dye-sub prints.",
          features: ["Unlimited Instant Photo Strips", "50+ Fun Quirky Props", "AI QR Digital Copy Included"],
        },
        {
          name: "360 Slow-Mo Video Spinner Platform",
          pricingModel: "PER_HOUR" as const,
          price: 6000,
          description: "Motorized 360 glass platform with RGB ring lights, money gun & instant reel sharing.",
          features: ["4-Person 360 Glass Spinner", "Instant Branded Reels Overlay", "LED Stanchions & Red Carpet"],
        },
        {
          name: "Vogue Magazine Glass Box + 360 Combo",
          pricingModel: "PER_HOUR" as const,
          price: 9500,
          description: "Illuminated life-size Vogue cover booth plus 360 video spinner and instant prints.",
          features: ["8ft Illuminated Vogue Cover Box", "360 Video Booth Included", "2 Booth Attendants & Unlimited Prints"],
        },
      ],
    },
    {
      name: "Luxury Bridal Car & VIP Guest Transport",
      slug: "luxury-bridal-car",
      categorySlug: "venue-booking",
      pricingModel: "PER_DAY" as const,
      basePrice: 8500,
      unitLabel: "per day",
      images: [
        "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Chauffeur-driven floral decorated Mercedes, BMW, Audi, Land Cruiser Prado, and AC tourist coasters for bridal entry and barat transport.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "Floral Decorated Premium Sedan (Premio/Axio)",
          pricingModel: "PER_DAY" as const,
          price: 8500,
          description: "10-hour chauffeur service with fresh rose hood bouquet and ribbon styling.",
          features: ["Fresh Rose Car Decoration", "Uniformed Chauffeur + Fuel", "10 Hours City Coverage"],
        },
        {
          name: "Luxury SUV / Mercedes-Benz Bridal Entry",
          pricingModel: "PER_DAY" as const,
          price: 18500,
          description: "Black or Pearl White Land Cruiser Prado / Mercedes C-Class with imported orchid decor.",
          features: ["Mercedes-Benz / Toyota Prado", "Imported Orchid & Ribbon Styling", "VIP Protocol Chauffeur"],
        },
        {
          name: "Royal Vintage / BMW Convertible + 2 Guest Coasters",
          pricingModel: "PER_DAY" as const,
          price: 36000,
          description: "Showstopping bridal car plus two 29-seater AC coasters for groom's barat convoy.",
          features: ["1 Flagship Luxury Bridal Car", "2 AC 29-Seater Guest Coasters", "Full Convoy Coordination"],
        },
      ],
    },
    {
      name: "VIP Protocol, Valet Parking & Welcome Hosts",
      slug: "vip-protocol-valet",
      categorySlug: "venue-booking",
      pricingModel: "PER_HOUR" as const,
      basePrice: 1800,
      unitLabel: "per hour",
      images: [
        "https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Professional guest ushers in traditional sherwani/saree, rose-petal welcome squad, valet car parking drivers, and bouncer security.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "4 Traditional Welcome Hosts & Ushers",
          pricingModel: "PER_HOUR" as const,
          price: 1800,
          description: "4 trained hospitality hosts for floral greeting, seating guidance & gift desk.",
          features: ["4 Uniformed Welcome Hosts", "Rose Water & Petal Greeting", "VIP Table Escort Service"],
        },
        {
          name: "6 Hosts + 6 Valet Parking Drivers Squad",
          pricingModel: "PER_HOUR" as const,
          price: 3500,
          description: "Complete entrance management with token valet parking and guest check-in.",
          features: ["6 Hospitality Ushers", "6 Licensed Valet Drivers + Tokens", "Umbrella Escort for VIP Cars"],
        },
        {
          name: "Full VIP Security Bouncers, Valet & Concierge",
          pricingModel: "PER_HOUR" as const,
          price: 6000,
          description: "6 black-suit security bouncers with walkie-talkies, 8 hosts, and 8 valet drivers.",
          features: ["6 VIP Security Bouncers", "8 Welcome Hosts + 8 Valets", "Metal Detector & Crowd Control"],
        },
      ],
    },
    {
      name: "Organic Bridal Mehendi & Live Henna Stall",
      slug: "bridal-mehendi-artist",
      categorySlug: "beauty-makeup",
      pricingModel: "FIXED" as const,
      basePrice: 4500,
      unitLabel: "per booking",
      images: [
        "https://images.unsplash.com/photo-1595981267035-7b04ca84a82d?q=80&w=800&auto=format&fit=crop",
      ],
      description: "100% organic Rajasthani & Kaveri dark-stain henna artists for intricate bridal portrait mehendi and live guest mehendi stalls.",
      aiPhotoShareMode: "NONE" as const,
      isVendorBased: true,
      packages: [
        {
          name: "Royal Bridal Hands & Feet Mehendi",
          pricingModel: "FIXED" as const,
          price: 4500,
          description: "Elbow-length intricate bridal mehendi on both hands and ankle-length feet design.",
          features: ["1 Senior Bridal Mehendi Artist", "100% Organic Essential-Oil Cones", "Custom Couple Figure / Monogram"],
        },
        {
          name: "Bridal Mehendi + 15 Family Guests Pack",
          pricingModel: "FIXED" as const,
          price: 9500,
          description: "1 Senior Bridal Artist + 2 Associate Artists for family & bridesmaids.",
          features: ["Full Bridal Hands & Feet", "15 Family Guest Mehendi Sides", "3 Artists On-Site Service"],
        },
        {
          name: "Holud Night Live Mehendi Stall (Unlimited Guests)",
          pricingModel: "FIXED" as const,
          price: 16500,
          description: "4-artist live henna corner for 5 hours at Holud/Mehendi night plus full bridal design.",
          features: ["4 Expert Henna Artists (5 Hours)", "Take-Home Organic Cones for Guests", "Full Royal Bridal Mehendi Included"],
        },
      ],
    },
    {
      name: "Cold Pyro, Fireworks & Royal Palki Entry",
      slug: "pyro-fireworks-entry",
      categorySlug: "entertainment",
      pricingModel: "FIXED" as const,
      basePrice: 9500,
      unitLabel: "per grand entry",
      images: [
        "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Dramatic bride & groom grand entry with indoor safe cold sparkulars, dry-ice cloud walk, floral Palki/Doli bearers, and Punjabi dhol.",
      aiPhotoShareMode: "NONE" as const,
      packages: [
        {
          name: "8-Jet Cold Pyro Walkway & Low Cloud Fog",
          pricingModel: "FIXED" as const,
          price: 9500,
          description: "8 wireless indoor-safe cold spark fountains + dry-ice cloud floor for couple entry & first dance.",
          features: ["8 Wireless Cold Sparkular Jets", "Heavy Dry-Ice Cloud Floor", "Remote Trigger Operator"],
        },
        {
          name: "Royal Floral Palki / Doli + Punjabi Dhol + Pyro",
          pricingModel: "FIXED" as const,
          price: 18500,
          description: "4-bearer royal bridal Palki/Chadar, 2 live dhol players, and 10 cold pyro jets.",
          features: ["Decorated Bridal Palki + 4 Bearers", "2 Live Punjabi Dhol Players", "10 Cold Pyro Jets + Rose Confetti"],
        },
        {
          name: "Grand Sky Fireworks, CO2 Cannons & Pyro Show",
          pricingModel: "FIXED" as const,
          price: 32000,
          description: "16 indoor cold pyros, dual CO2 cryo blasters, confetti cannons, and 200-shot sky fireworks.",
          features: ["16 Cold Pyro Jets + Cloud Machine", "200-Shot Outdoor Sky Fireworks", "Dual CO2 Cryo & Gold Confetti"],
        },
      ],
    },
  ];

  const serviceMap = new Map<string, string>();
  for (const s of servicesData) {
    const upserted = await prisma.service.upsert({
      where: { slug: s.slug },
      update: {
        name: s.name,
        categoryId: serviceCategoryMap.get(s.categorySlug) || null,
        description: s.description,
        images: s.images,
        pricingModel: s.pricingModel,
        basePrice: toDecimal(s.basePrice),
        unitLabel: s.unitLabel,
        aiPhotoShareMode: s.aiPhotoShareMode,
        aiAddonPrice: s.aiAddonPrice ? toDecimal(s.aiAddonPrice) : null,
        isVendorBased: s.isVendorBased || false,
        isActive: true,
      },
      create: {
        name: s.name,
        slug: s.slug,
        categoryId: serviceCategoryMap.get(s.categorySlug) || null,
        description: s.description,
        images: s.images,
        pricingModel: s.pricingModel,
        basePrice: toDecimal(s.basePrice),
        unitLabel: s.unitLabel,
        aiPhotoShareMode: s.aiPhotoShareMode,
        aiAddonPrice: s.aiAddonPrice ? toDecimal(s.aiAddonPrice) : null,
        isVendorBased: s.isVendorBased || false,
        isActive: true,
      },
    });
    serviceMap.set(s.slug, upserted.id);

    // Seed ServicePackages for this service if none exist yet
    const existingPkgCount = await prisma.servicePackage.count({
      where: { serviceId: upserted.id },
    });
    if (existingPkgCount === 0 && s.packages.length > 0) {
      await prisma.servicePackage.createMany({
        data: s.packages.map((pkg) => ({
          serviceId: upserted.id,
          name: pkg.name,
          description: pkg.description,
          pricingModel: pkg.pricingModel,
          price: toDecimal(pkg.price),
          features: pkg.features,
          isActive: true,
        })),
      });
    }
  }

  // =========================================================================
  // 4. Assign Services to ALL 6 Event Types
  // =========================================================================
  const serviceAssignmentsByEventSlug: Record<string, string[]> = {
    wedding: [
      "photography",
      "videography",
      "polaroid-360-photobooth",
      "royal-kacchi-buffet",
      "live-bbq-kabab-station",
      "dessert-mocktail-bar",
      "wedding-decoration",
      "stage-decoration",
      "fairy-architectural-lighting",
      "dmx-beam-laser-lighting",
      "sound-system-lighting",
      "ai-photo-cloud-storage",
      "qr-selfie-photo-kiosk",
      "long-term-cinema-archive",
      "venue",
      "luxury-bridal-car",
      "vip-protocol-valet",
      "makeup-artist",
      "bridal-mehendi-artist",
      "dj-live-music",
      "pyro-fireworks-entry",
    ],
    birthday: [
      "birthday-decoration",
      "cake",
      "royal-kacchi-buffet",
      "live-bbq-kabab-station",
      "dessert-mocktail-bar",
      "photography",
      "videography",
      "polaroid-360-photobooth",
      "fairy-architectural-lighting",
      "sound-system-lighting",
      "ai-photo-cloud-storage",
      "qr-selfie-photo-kiosk",
      "dj-live-music",
      "pyro-fireworks-entry",
      "venue",
    ],
    "get-together": [
      "royal-kacchi-buffet",
      "live-bbq-kabab-station",
      "dessert-mocktail-bar",
      "photography",
      "polaroid-360-photobooth",
      "stage-decoration",
      "fairy-architectural-lighting",
      "dmx-beam-laser-lighting",
      "sound-system-lighting",
      "ai-photo-cloud-storage",
      "qr-selfie-photo-kiosk",
      "venue",
      "dj-live-music",
    ],
    "corporate-event": [
      "stage-decoration",
      "venue",
      "vip-protocol-valet",
      "royal-kacchi-buffet",
      "live-bbq-kabab-station",
      "dessert-mocktail-bar",
      "sound-system-lighting",
      "dmx-beam-laser-lighting",
      "fairy-architectural-lighting",
      "photography",
      "videography",
      "polaroid-360-photobooth",
      "ai-photo-cloud-storage",
      "qr-selfie-photo-kiosk",
    ],
    engagement: [
      "stage-decoration",
      "wedding-decoration",
      "royal-kacchi-buffet",
      "dessert-mocktail-bar",
      "photography",
      "videography",
      "polaroid-360-photobooth",
      "fairy-architectural-lighting",
      "sound-system-lighting",
      "ai-photo-cloud-storage",
      "qr-selfie-photo-kiosk",
      "makeup-artist",
      "bridal-mehendi-artist",
      "cake",
      "pyro-fireworks-entry",
      "luxury-bridal-car",
    ],
    anniversary: [
      "stage-decoration",
      "cake",
      "royal-kacchi-buffet",
      "live-bbq-kabab-station",
      "dessert-mocktail-bar",
      "photography",
      "videography",
      "polaroid-360-photobooth",
      "fairy-architectural-lighting",
      "sound-system-lighting",
      "ai-photo-cloud-storage",
      "long-term-cinema-archive",
      "dj-live-music",
      "pyro-fireworks-entry",
    ],
  };

  for (const [etSlug, srvSlugs] of Object.entries(serviceAssignmentsByEventSlug)) {
    const etId = eventTypeMap.get(etSlug);
    if (!etId) continue;
    for (let idx = 0; idx < srvSlugs.length; idx++) {
      const sId = serviceMap.get(srvSlugs[idx]);
      if (!sId) continue;
      await prisma.eventTypeService.upsert({
        where: { eventTypeId_serviceId: { eventTypeId: etId, serviceId: sId } },
        create: { eventTypeId: etId, serviceId: sId, isActive: true, displayOrder: idx + 1 },
        update: { isActive: true, displayOrder: idx + 1 },
      });
    }
  }

  // =========================================================================
  // 5. Seed Food Categories & Rich Authentic Food Items
  // =========================================================================
  const foodCategories = [
    { name: "Rice & Biryani", slug: "rice-biryani", displayOrder: 1 },
    { name: "Meat & Poultry", slug: "meat-poultry", displayOrder: 2 },
    { name: "Appetizers & Kababs", slug: "appetizers-kababs", displayOrder: 3 },
    { name: "Beverages & Drinks", slug: "beverages-drinks", displayOrder: 4 },
    { name: "Desserts & Sweets", slug: "desserts-sweets", displayOrder: 5 },
  ];

  const foodCategoryMap = new Map<string, string>();
  for (const fc of foodCategories) {
    const upserted = await prisma.foodCategory.upsert({
      where: { slug: fc.slug },
      update: { name: fc.name, displayOrder: fc.displayOrder, isActive: true },
      create: fc,
    });
    foodCategoryMap.set(fc.slug, upserted.id);
  }

  const foodItemsData = [
    {
      name: "Shahi Mutton Kacchi Biryani",
      slug: "shahi-mutton-kacchi",
      categorySlug: "rice-biryani",
      pricePerPerson: 260,
      dietaryLabels: ["HALAL", "NON_VEG", "CHEF_SPECIAL"],
      images: [
        "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Old Dhaka style basmati mutton kacchi slow-cooked on dum with saffron, आलू & prunes.",
    },
    {
      name: "Chinigura Ghee Polao",
      slug: "polao",
      categorySlug: "rice-biryani",
      pricePerPerson: 80,
      dietaryLabels: ["HALAL", "VEG"],
      images: [
        "https://images.unsplash.com/photo-1596797038530-2c107229654b?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Fragrant Kalijira/Chinigura aromatic rice cooked in pure desi ghee with raisins & cashews.",
    },
    {
      name: "Biye Barir Chicken Roast",
      slug: "chicken-roast",
      categorySlug: "meat-poultry",
      pricePerPerson: 110,
      dietaryLabels: ["HALAL", "NON_VEG", "CHEF_SPECIAL"],
      images: [
        "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Classic Bangladeshi wedding-style tender chicken roast in rich almond & poppy-seed gravy.",
    },
    {
      name: "Royal Beef Rezala",
      slug: "beef-rezala",
      categorySlug: "meat-poultry",
      pricePerPerson: 160,
      dietaryLabels: ["HALAL", "NON_VEG", "SPICY"],
      images: [
        "https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Slow-braised beef chunks in aromatic yogurt, cardamom, and saffron white-gold gravy.",
    },
    {
      name: "Mutton Rogan Josh",
      slug: "mutton-rogan-josh",
      categorySlug: "meat-poultry",
      pricePerPerson: 210,
      dietaryLabels: ["HALAL", "NON_VEG", "SPICY"],
      images: [
        "https://images.unsplash.com/photo-1585937421612-70a008356fbe?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Tender goat meat simmered with Kashmiri chilies and royal warm spices.",
    },
    {
      name: "Chicken Reshmi & Tikka Kabab Platter",
      slug: "chicken-reshmi-kabab",
      categorySlug: "appetizers-kababs",
      pricePerPerson: 120,
      dietaryLabels: ["HALAL", "NON_VEG"],
      images: [
        "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Charcoal-grilled creamy chicken reshmi kabab and smoky tandoori tikka skewers.",
    },
    {
      name: "Crispy Jali Kabab & Shami Kabab",
      slug: "jali-kabab",
      categorySlug: "appetizers-kababs",
      pricePerPerson: 75,
      dietaryLabels: ["HALAL", "NON_VEG"],
      images: [
        "https://images.unsplash.com/photo-1529042410759-befb1204b468?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Traditional spiced minced beef jali kabab served alongside kacchi & polao.",
    },
    {
      name: "Traditional Spicy Borhani",
      slug: "borhani",
      categorySlug: "beverages-drinks",
      pricePerPerson: 45,
      dietaryLabels: ["HALAL", "VEG"],
      images: [
        "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Authentic Dhaka wedding spiced yogurt drink with mint, green chili, and black salt.",
    },
    {
      name: "Shahi Zafrani Firni",
      slug: "dessert-firni",
      categorySlug: "desserts-sweets",
      pricePerPerson: 65,
      dietaryLabels: ["HALAL", "VEG", "CHEF_SPECIAL"],
      images: [
        "https://images.unsplash.com/photo-1551024709-8f23befc6f87?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Creamy saffron-infused ground rice pudding topped with pistachios in earthen pots.",
    },
    {
      name: "Shahi Jorda & Baby Sweet",
      slug: "shahi-jorda",
      categorySlug: "desserts-sweets",
      pricePerPerson: 70,
      dietaryLabels: ["HALAL", "VEG"],
      images: [
        "https://images.unsplash.com/photo-1563805042-7684c019e1cb?q=80&w=800&auto=format&fit=crop",
      ],
      description: "Orange-scented sweet saffron rice garnished with mini gulab jamun, morobba & mawa.",
    },
  ];

  const foodItemMap = new Map<string, string>();
  for (const fi of foodItemsData) {
    const upserted = await prisma.foodItem.upsert({
      where: { slug: fi.slug },
      update: {
        name: fi.name,
        categoryId: foodCategoryMap.get(fi.categorySlug)!,
        pricePerPerson: toDecimal(fi.pricePerPerson),
        dietaryLabels: fi.dietaryLabels,
        images: fi.images,
        description: fi.description,
        isActive: true,
      },
      create: {
        name: fi.name,
        slug: fi.slug,
        categoryId: foodCategoryMap.get(fi.categorySlug)!,
        pricePerPerson: toDecimal(fi.pricePerPerson),
        dietaryLabels: fi.dietaryLabels,
        images: fi.images,
        description: fi.description,
        minOrderQuantity: 10,
        allowQuantityOverride: true,
        isActive: true,
      },
    });
    foodItemMap.set(fi.slug, upserted.id);
  }

  // Assign all food items across all 6 Event Types
  for (const [, etId] of eventTypeMap.entries()) {
    for (const [, fId] of foodItemMap.entries()) {
      await prisma.eventTypeFood.upsert({
        where: { eventTypeId_foodItemId: { eventTypeId: etId, foodItemId: fId } },
        create: { eventTypeId: etId, foodItemId: fId, isActive: true },
        update: { isActive: true },
      });
    }
  }

  // =========================================================================
  // 6. Seed 16 Curated EventPackages (6 Complete Wedding Packages + 10 Others!)
  // =========================================================================
  const sId = (slug: string) => serviceMap.get(slug)!;
  const fId = (slug: string) => foodItemMap.get(slug)!;

  const eventPackagesSeed = [
    // =====================================================================
    // WEDDING PACKAGES (6 Complete Packages covering Nikah, Holud, Biye, Walima, Palace & 3-Day Combo)
    // =====================================================================
    {
      eventTypeSlug: "wedding",
      name: "Classic Nikah & Boutique Reception",
      subtitle: "Elegant floral backdrop, photography, sound & traditional Polao feast",
      description:
        "Thoughtfully curated for Nikah ceremonies, Akdh, and intimate receptions with fresh floral stage styling, full-day photography, ambient lighting, and traditional Polao & Roast feast.",
      badge: "Best Value",
      coverImage: "/images/categories/wedding.jpg",
      basePrice: 78000,
      pricePerPerson: 480,
      includedGuests: 100,
      minGuests: 30,
      maxGuests: 600,
      isFeatured: true,
      displayOrder: 1,
      features: [
        "Aesthetic Fresh Floral Nikah Stage & Entrance Arch",
        "Full-Day Event & Couple Photography Coverage",
        "Ambient Hall Lighting, Fairy Canopy & JBL PA Sound System",
        "Chinigura Ghee Polao, Chicken Roast, Beef Rezala & Borhani (100 Guests)",
        "Instant AI Face-Match Guest Photo Portal (10 GB Cloud)",
      ],
      includedServiceIds: [
        sId("photography"),
        sId("stage-decoration"),
        sId("fairy-architectural-lighting"),
        sId("sound-system-lighting"),
        sId("ai-photo-cloud-storage"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("borhani"),
        fId("shahi-jorda"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "wedding",
      name: "Vibrant Gaye Holud & Mehendi Cultural Night",
      subtitle: "Marigold 3D Holud stage, live henna stall, Palki & Dhol entry, DJ & BBQ feast",
      description:
        "Bring Bangladeshi Gaye Holud & Mehendi traditions to life with marigold & floral structures, live organic henna stall, royal Palki + Punjabi dhol entry, DMX dance-floor lighting, DJ, and live BBQ + Kacchi dinner.",
      badge: "Holud Special",
      coverImage: "https://images.unsplash.com/photo-1583939003579-730e3918a45a?q=80&w=1000&auto=format&fit=crop",
      basePrice: 118000,
      pricePerPerson: 520,
      includedGuests: 150,
      minGuests: 50,
      maxGuests: 1000,
      isFeatured: true,
      displayOrder: 2,
      features: [
        "24ft Marigold & Floral 3D Gaye Holud Stage + Dala/Kula Styling",
        "Live Organic Mehendi Stall (3 Artists) + Holud Bridal Makeover",
        "Royal Floral Palki/Doli + Live Punjabi Dhol + Cold Pyro Entry",
        "Pro Event DJ, Dance Floor DMX Moving-Head Lights & 4K Cinema",
        "Live Charcoal BBQ Kabab Counter + Polao, Roast & Firni (150 Guests)",
        "Instant AI Face-Match Holud Photo Gallery",
      ],
      includedServiceIds: [
        sId("wedding-decoration"),
        sId("bridal-mehendi-artist"),
        sId("makeup-artist"),
        sId("pyro-fireworks-entry"),
        sId("dj-live-music"),
        sId("dmx-beam-laser-lighting"),
        sId("photography"),
        sId("videography"),
        sId("live-bbq-kabab-station"),
        sId("ai-photo-cloud-storage"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("chicken-reshmi-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
        fId("shahi-jorda"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "wedding",
      name: "Royal Grand Wedding Gala (Biye Bari Flagship)",
      subtitle: "Complete luxury crystal stage, 4K drone cinema, bridal glam & Shahi Kacchi feast",
      description:
        "Our flagship all-inclusive wedding celebration package with grand crystal & floral stage decor, 4K drone cinematography, airbrush bridal makeover, cold pyro entry, and Old Dhaka Shahi Mutton Kacchi feast.",
      badge: "Most Popular",
      coverImage: "/images/categories/wedding.jpg",
      basePrice: 165000,
      pricePerPerson: 650,
      includedGuests: 200,
      minGuests: 50,
      maxGuests: 1500,
      isFeatured: true,
      displayOrder: 3,
      features: [
        "32ft Royal Floral & Crystal Chandelier Stage + Walkway",
        "2 Senior Wedding Photographers + 4K Aerial Drone Cinematography",
        "Royal Airbrush Bridal Makeover + 8-Jet Cold Pyro Couple Entry",
        "Shahi Mutton Kacchi, Chicken Roast, Beef Rezala, Jali Kabab, Borhani & Firni (200 Guests)",
        "Floral Decorated Bridal Car + 50 GB AI Face-Match Guest Photo Vault",
      ],
      includedServiceIds: [
        sId("photography"),
        sId("videography"),
        sId("wedding-decoration"),
        sId("makeup-artist"),
        sId("pyro-fireworks-entry"),
        sId("luxury-bridal-car"),
        sId("sound-system-lighting"),
        sId("royal-kacchi-buffet"),
        sId("ai-photo-cloud-storage"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("shahi-mutton-kacchi"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("jali-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "wedding",
      name: "Grand Walima & Reception Banquet",
      subtitle: "Velvet & gold stage, 360 photo booth, live Sufi/acoustic band & 9-course banquet",
      description:
        "Designed for elegant evening Walima and Wedding Receptions featuring gold & velvet stage architecture, full venue fairy illumination, live acoustic/Sufi band, 360 spin photo booth, and 9-course royal dining.",
      badge: "Reception Signature",
      coverImage: "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=1000&auto=format&fit=crop",
      basePrice: 215000,
      pricePerPerson: 680,
      includedGuests: 300,
      minGuests: 100,
      maxGuests: 1500,
      isFeatured: true,
      displayOrder: 4,
      features: [
        "Velvet & Gold Royal Reception Stage + Edison Bulb Entrance Tunnel",
        "Live Acoustic & Sufi Musical Band + JBL Line-Array Sound",
        "360 Slow-Mo Video Photo Booth + Dual Photography & 4K Film Crew",
        "9-Course Shahi Mutton Kacchi, Polao, Roast, Rezala & Mithai Bar (300 Guests)",
        "30 Gold Acrylic Table QR Standees + 50 GB AI Photo Cloud",
      ],
      includedServiceIds: [
        sId("wedding-decoration"),
        sId("fairy-architectural-lighting"),
        sId("dj-live-music"),
        sId("sound-system-lighting"),
        sId("polaroid-360-photobooth"),
        sId("photography"),
        sId("videography"),
        sId("royal-kacchi-buffet"),
        sId("dessert-mocktail-bar"),
        sId("qr-selfie-photo-kiosk"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("shahi-mutton-kacchi"),
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("chicken-reshmi-kabab"),
        fId("jali-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
        fId("shahi-jorda"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "wedding",
      name: "Mughal Palace Luxury Convention Wedding",
      subtitle: "Ballroom venue included, imported orchids, Mercedes entry, VIP protocol & 14-course feast",
      description:
        "Ultra-luxury VIP wedding experience including pillarless Grand Ballroom venue booking, Mughal architectural floral canopy, Mercedes-Benz bridal entry, valet & protocol ushers, 3-cam Red/FX cinema, and 14-course Nawabi feast.",
      badge: "VIP Royal Tier",
      coverImage: "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1000&auto=format&fit=crop",
      basePrice: 340000,
      pricePerPerson: 850,
      includedGuests: 450,
      minGuests: 150,
      maxGuests: 2000,
      isFeatured: true,
      displayOrder: 5,
      features: [
        "Grand Pillarless Ballroom Venue + Mughal Palace Imported Floral Canopy",
        "3 Master Photographers + 3-Cam 4K Cinema + Same-Day Screen Teaser",
        "Mercedes-Benz / Prado Bridal Car + 12 VIP Hosts, Valet & Bouncers",
        "16-Jet Cold Pyro, Dry-Ice Cloud & Outdoor Sky Fireworks Show",
        "14-Course Grand Nawabi Kacchi Feast + Live BBQ & Belgian Chocolate Fountain (450 Guests)",
        "43\" Touchscreen AI Selfie Kiosk + 250 GB 4K Raw & AI Photo Vault",
      ],
      includedServiceIds: [
        sId("venue"),
        sId("wedding-decoration"),
        sId("fairy-architectural-lighting"),
        sId("dmx-beam-laser-lighting"),
        sId("photography"),
        sId("videography"),
        sId("polaroid-360-photobooth"),
        sId("makeup-artist"),
        sId("luxury-bridal-car"),
        sId("vip-protocol-valet"),
        sId("pyro-fireworks-entry"),
        sId("royal-kacchi-buffet"),
        sId("live-bbq-kabab-station"),
        sId("dessert-mocktail-bar"),
        sId("qr-selfie-photo-kiosk"),
        sId("ai-photo-cloud-storage"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("shahi-mutton-kacchi"),
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("mutton-rogan-josh"),
        fId("chicken-reshmi-kabab"),
        fId("jali-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
        fId("shahi-jorda"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "wedding",
      name: "3-Day Complete Wedding Combo (Holud + Biye + Walima)",
      subtitle: "All-in-one 3-day production: 3 custom stages, 3-day media crew, glam, cars & full catering",
      description:
        "Book your entire 3-day Bangladeshi wedding celebration in one seamless package! Covers Gaye Holud Night, Main Wedding Day, and Grand Walima Reception with dedicated themes, 3-day photography & 4K drone team, bridal makeovers, entertainment, and full royal catering.",
      badge: "3-Day Master Combo",
      coverImage: "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?q=80&w=1000&auto=format&fit=crop",
      basePrice: 460000,
      pricePerPerson: 750,
      includedGuests: 250,
      minGuests: 100,
      maxGuests: 2000,
      isFeatured: true,
      displayOrder: 6,
      features: [
        "3 Distinct Stage Productions: Holud Marigold Stage + Royal Biye Mandap + Velvet Walima Stage",
        "3-Day Senior Photography, 4K Drone Cinematography & 360 Photo Booth",
        "Full Bridal Mehendi + 3-Day Airbrush Bridal & Family Glam Makeovers",
        "Holud DJ & Dhol Night + Wedding Cold Pyro Entry + Walima Live Sufi/Acoustic Band",
        "3-Day Full Catering: Live BBQ on Holud, Shahi Mutton Kacchi on Wedding & Nawabi Banquet on Walima",
        "2 TB Lifetime Family Legacy Cloud Archive + Custom Couple Domain & SSD Box",
      ],
      includedServiceIds: [
        sId("wedding-decoration"),
        sId("stage-decoration"),
        sId("fairy-architectural-lighting"),
        sId("dmx-beam-laser-lighting"),
        sId("sound-system-lighting"),
        sId("photography"),
        sId("videography"),
        sId("polaroid-360-photobooth"),
        sId("makeup-artist"),
        sId("bridal-mehendi-artist"),
        sId("dj-live-music"),
        sId("pyro-fireworks-entry"),
        sId("luxury-bridal-car"),
        sId("vip-protocol-valet"),
        sId("royal-kacchi-buffet"),
        sId("live-bbq-kabab-station"),
        sId("dessert-mocktail-bar"),
        sId("qr-selfie-photo-kiosk"),
        sId("long-term-cinema-archive"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("shahi-mutton-kacchi"),
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("mutton-rogan-josh"),
        fId("chicken-reshmi-kabab"),
        fId("jali-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
        fId("shahi-jorda"),
      ].filter(Boolean),
    },
    // Birthday (2 packages)
    {
      eventTypeSlug: "birthday",
      name: "Wonderland 3D Birthday Bash",
      subtitle: "3D cartoon/theme stage, designer multi-tier cake, DJ & party feast",
      description:
        "Make any birthday unforgettable with custom 3D thematic balloon arch decor, designer fondant cake, candid photography, DJ music, and full party catering.",
      badge: "Top Pick",
      coverImage: "/images/categories/birthday.jpg",
      basePrice: 42000,
      pricePerPerson: 390,
      includedGuests: 60,
      minGuests: 20,
      maxGuests: 350,
      isFeatured: true,
      displayOrder: 3,
      features: [
        "18ft 3D Theme Stage & Organic Balloon Garland",
        "Designer Multi-Tier Celebration Cake (4 lbs)",
        "Candid Birthday Photography & Highlight Video",
        "Polao, Chicken Roast, Reshmi Kabab & Firni Buffet (60 Guests)",
        "Instant AI Face-Match Photo Sharing for Party Guests",
      ],
      includedServiceIds: [
        sId("birthday-decoration"),
        sId("cake"),
        sId("photography"),
        sId("dj-live-music"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("chicken-reshmi-kabab"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "birthday",
      name: "Pocket-Friendly Birthday Celebration",
      subtitle: "Pastel balloon backdrop, custom cake, photography & dinner",
      description:
        "Ideal for home, rooftop, or boutique restaurant birthday parties with pastel balloon styling, designer cake, and delicious meal.",
      badge: "Starter Pack",
      coverImage: "/images/categories/birthday.jpg",
      basePrice: 24000,
      pricePerPerson: 320,
      includedGuests: 40,
      minGuests: 15,
      maxGuests: 150,
      isFeatured: false,
      displayOrder: 4,
      features: [
        "Pastel Balloon Garland & Neon Happy Birthday Backdrop",
        "Custom Theme Celebration Cake",
        "Event Portrait & Candid Photography",
        "Chinigura Polao, Chicken Roast & Borhani (40 Guests)",
      ],
      includedServiceIds: [
        sId("birthday-decoration"),
        sId("cake"),
        sId("photography"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("borhani"),
      ].filter(Boolean),
    },
    // Get Together (2 packages)
    {
      eventTypeSlug: "get-together",
      name: "Warm Reunion & Acoustic Feast",
      subtitle: "Lounge decor, live musical band, photography & grand buffet",
      description:
        "Tailored for family reunions, alumni meetups, and batch get-togethers with warm fairy-light lounge decor, live acoustic band, and hearty feast.",
      badge: "Reunion Special",
      coverImage: "/images/categories/get-together.jpg",
      basePrice: 48000,
      pricePerPerson: 440,
      includedGuests: 80,
      minGuests: 20,
      maxGuests: 400,
      isFeatured: true,
      displayOrder: 5,
      features: [
        "Warm Lounge Stage & Fairy-Light Ambience",
        "Live Acoustic Band / DJ Musical Evening",
        "Group & Candid Reunion Photography",
        "Mutton Kacchi / Polao, Beef Rezala, Kabab & Borhani (80 Guests)",
        "AI Face-Match Gallery for Instant Group Photo Downloads",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("photography"),
        sId("sound-system-lighting"),
        sId("dj-live-music"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("beef-rezala"),
        fId("chicken-reshmi-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "get-together",
      name: "Rooftop Friends & Family Hangout",
      subtitle: "Cozy sound setup, photography & BBQ kabab dinner",
      description:
        "Casual yet memorable evening setup for friends and family gatherings with music, photography, and live kabab platter.",
      badge: "Popular",
      coverImage: "/images/categories/get-together.jpg",
      basePrice: 28000,
      pricePerPerson: 360,
      includedGuests: 50,
      minGuests: 15,
      maxGuests: 200,
      isFeatured: false,
      displayOrder: 6,
      features: [
        "JBL Sound System & Ambient String Lighting",
        "Candid Event Photography",
        "Ghee Polao, Chicken Reshmi Kabab, Roast & Borhani (50 Guests)",
      ],
      includedServiceIds: [
        sId("photography"),
        sId("sound-system-lighting"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-reshmi-kabab"),
        fId("chicken-roast"),
        fId("borhani"),
      ].filter(Boolean),
    },
    // Corporate Event (2 packages)
    {
      eventTypeSlug: "corporate-event",
      name: "Executive Summit & Annual Gala",
      subtitle: "LED video wall stage, pro line-array AV, media crew & gala buffet",
      description:
        "Turnkey corporate convention, product launch, or annual award night package with branded stage, concert-grade audio/lighting, and executive dining.",
      badge: "Enterprise",
      coverImage: "/images/categories/corporate.jpg",
      basePrice: 120000,
      pricePerPerson: 580,
      includedGuests: 150,
      minGuests: 40,
      maxGuests: 1200,
      isFeatured: true,
      displayOrder: 7,
      features: [
        "Branded Corporate Stage, Podium & DMX Beam Lighting",
        "JBL Line-Array Sound System & Wireless Podium Mics",
        "Corporate Photography + 4K Recap Videography",
        "Executive Buffet: Mutton Kacchi, Roast, Kabab & Desserts (150 Attendees)",
        "Branded AI Photo Portal for Conference Attendees",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("sound-system-lighting"),
        sId("photography"),
        sId("videography"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("shahi-mutton-kacchi"),
        fId("chicken-roast"),
        fId("chicken-reshmi-kabab"),
        fId("borhani"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "corporate-event",
      name: "Corporate Townhall & Networking Dinner",
      subtitle: "Clean podium stage, PA sound, photography & buffet dinner",
      description:
        "Streamlined corporate seminar, AGM, or workshop package with clean AV presentation setup and networking buffet.",
      badge: "Business",
      coverImage: "/images/categories/corporate.jpg",
      basePrice: 65000,
      pricePerPerson: 460,
      includedGuests: 100,
      minGuests: 25,
      maxGuests: 500,
      isFeatured: false,
      displayOrder: 8,
      features: [
        "Corporate Stage Backdrop & Podium Setup",
        "Dual PA Sound System & Wireless Microphones",
        "Event Photography Coverage",
        "Polao, Chicken Roast, Beef Rezala & Firni Buffet (100 Attendees)",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("sound-system-lighting"),
        sId("photography"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    // Engagement (2 packages)
    {
      eventTypeSlug: "engagement",
      name: "Royal Ring Exchange & Dinner Gala",
      subtitle: "Romantic floral stage, HD makeover, couple shoot, cake & feast",
      description:
        "Celebrate your ring ceremony in royal style with a pastel floral stage, professional makeover, 2-tier designer cake, and signature dinner.",
      badge: "Romantic Tier",
      coverImage: "/images/categories/engagement.jpg",
      basePrice: 64000,
      pricePerPerson: 520,
      includedGuests: 80,
      minGuests: 25,
      maxGuests: 450,
      isFeatured: true,
      displayOrder: 9,
      features: [
        "Romantic Floral Ring-Exchange Stage & Walkway",
        "Engagement HD Glam Makeover & Couple Portrait Shoot",
        "2-Tier Designer Engagement Cake",
        "Shahi Mutton Kacchi, Chicken Roast, Borhani & Firni (80 Guests)",
        "Instant AI Photo Portal for Family & Guests",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("photography"),
        sId("makeup-artist"),
        sId("cake"),
        sId("sound-system-lighting"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("shahi-mutton-kacchi"),
        fId("chicken-roast"),
        fId("borhani"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "engagement",
      name: "Intimate Ring Ceremony Package",
      subtitle: "Aesthetic floral frame, photography & family dinner",
      description:
        "Designed for close family ring exchange ceremonies with elegant floral arch, couple photography, and traditional dinner.",
      badge: "Intimate",
      coverImage: "/images/categories/engagement.jpg",
      basePrice: 36000,
      pricePerPerson: 420,
      includedGuests: 50,
      minGuests: 20,
      maxGuests: 200,
      isFeatured: false,
      displayOrder: 10,
      features: [
        "Minimalist Floral Ring-Exchange Stage",
        "Senior Portrait & Event Photographer",
        "Ghee Polao, Chicken Roast, Beef Rezala & Jorda (50 Guests)",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("photography"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("shahi-jorda"),
      ].filter(Boolean),
    },
    // Anniversary (2 packages)
    {
      eventTypeSlug: "anniversary",
      name: "Golden Milestone Anniversary Gala",
      subtitle: "Vintage floral stage, 3-tier cake, live music, film & royal feast",
      description:
        "Honor 1st, 10th, 25th, or 50th wedding anniversaries with a nostalgic photo-memory walkway, designer cake, live acoustic music, and grand dinner.",
      badge: "Milestone",
      coverImage: "/images/categories/anniversary.jpg",
      basePrice: 54000,
      pricePerPerson: 480,
      includedGuests: 80,
      minGuests: 20,
      maxGuests: 400,
      isFeatured: true,
      displayOrder: 11,
      features: [
        "Elegant Floral Stage & Memory Timeline Photo Corner",
        "Designer Anniversary Tiered Cake",
        "Event Photography + Live Acoustic Music / DJ",
        "Polao, Mutton Rogan Josh, Chicken Roast, Borhani & Firni (80 Guests)",
        "AI Guest Photo Album for Family Memories",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("cake"),
        sId("photography"),
        sId("dj-live-music"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("mutton-rogan-josh"),
        fId("chicken-roast"),
        fId("borhani"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
    {
      eventTypeSlug: "anniversary",
      name: "Classic Family Anniversary Dinner",
      subtitle: "Warm stage backdrop, celebration cake, photography & dinner",
      description:
        "A warm family celebration package with stage styling, custom cake, portrait photography, and traditional dinner.",
      badge: "Family Pack",
      coverImage: "/images/categories/anniversary.jpg",
      basePrice: 32000,
      pricePerPerson: 390,
      includedGuests: 50,
      minGuests: 15,
      maxGuests: 200,
      isFeatured: false,
      displayOrder: 12,
      features: [
        "Floral Backdrop & Warm Ambient Lighting",
        "Custom Anniversary Cake",
        "Family Portrait & Candid Photography",
        "Polao, Chicken Roast, Beef Rezala & Firni (50 Guests)",
      ],
      includedServiceIds: [
        sId("stage-decoration"),
        sId("cake"),
        sId("photography"),
      ].filter(Boolean),
      includedFoodItemIds: [
        fId("polao"),
        fId("chicken-roast"),
        fId("beef-rezala"),
        fId("dessert-firni"),
      ].filter(Boolean),
    },
  ];

  const eventPackageMap = new Map<string, string>();
  for (const pkg of eventPackagesSeed) {
    const etId = eventTypeMap.get(pkg.eventTypeSlug);
    if (!etId) continue;
    const slug = slugify(`${pkg.eventTypeSlug}-${pkg.name}`);
    const upsertedPkg = await prisma.eventPackage.upsert({
      where: { slug },
      update: {
        name: pkg.name,
        subtitle: pkg.subtitle,
        description: pkg.description,
        badge: pkg.badge,
        coverImage: pkg.coverImage,
        basePrice: toDecimal(pkg.basePrice),
        pricePerPerson: toDecimal(pkg.pricePerPerson),
        includedGuests: pkg.includedGuests,
        minGuests: pkg.minGuests,
        maxGuests: pkg.maxGuests,
        features: pkg.features,
        includedServiceIds: pkg.includedServiceIds,
        includedFoodItemIds: pkg.includedFoodItemIds,
        isFeatured: pkg.isFeatured,
        displayOrder: pkg.displayOrder,
        isActive: true,
      },
      create: {
        name: pkg.name,
        slug,
        subtitle: pkg.subtitle,
        description: pkg.description,
        badge: pkg.badge,
        coverImage: pkg.coverImage,
        eventTypeId: etId,
        basePrice: toDecimal(pkg.basePrice),
        pricePerPerson: toDecimal(pkg.pricePerPerson),
        includedGuests: pkg.includedGuests,
        minGuests: pkg.minGuests,
        maxGuests: pkg.maxGuests,
        features: pkg.features,
        includedServiceIds: pkg.includedServiceIds,
        includedFoodItemIds: pkg.includedFoodItemIds,
        includesAiPhotoShare: true,
        aiStorageLimitMB: 5000,
        isFeatured: pkg.isFeatured,
        displayOrder: pkg.displayOrder,
        isActive: true,
      },
    });
    eventPackageMap.set(slug, upsertedPkg.id);
  }

  // =========================================================================
  // 7. Seed Realistic Showcase Events across ALL 6 Event Types (Especially Wedding!)
  // =========================================================================
  const hostUser = await prisma.user.findFirst({
    orderBy: { createdAt: "asc" },
  });

  if (hostUser) {
    const showcaseEvents = [
      {
        eventNo: "EVT-SHOWCASE-WED-01",
        eventTypeSlug: "wedding",
        packageSlug: slugify("wedding-Royal Grand Wedding Gala (Biye Bari Flagship)"),
        title: "Tahmid & Lamia's Royal Grand Wedding Gala",
        venue: "Radisson Blu Water Garden Grand Ballroom, Dhaka",
        guestCount: 450,
        eventDate: new Date("2026-12-18"),
        eventTime: "07:30 PM",
        coverImage: "/images/categories/wedding.jpg",
        description:
          "32ft crystal chandelier floral stage, 4K drone cinematography, airbrush bridal glam, Old Dhaka Shahi Mutton Kacchi feast for 450 guests, and live AI selfie photo portal.",
      },
      {
        eventNo: "EVT-SHOWCASE-WED-02",
        eventTypeSlug: "wedding",
        packageSlug: slugify("wedding-Vibrant Gaye Holud & Mehendi Cultural Night"),
        title: "Arafat & Nabila's Vibrant Gaye Holud & Mehendi Night",
        venue: "ICCB Hall-2 Pushpoguscho, Bashundhara, Dhaka",
        guestCount: 320,
        eventDate: new Date("2026-12-22"),
        eventTime: "06:30 PM",
        coverImage: "https://images.unsplash.com/photo-1583939003579-730e3918a45a?q=80&w=1000&auto=format&fit=crop",
        description:
          "Marigold & floral 3D Holud stage, live organic henna stall, royal Palki & Punjabi dhol entry, DMX concert lighting, DJ dance floor, and live charcoal BBQ + Kacchi dinner.",
      },
      {
        eventNo: "EVT-SHOWCASE-WED-03",
        eventTypeSlug: "wedding",
        packageSlug: slugify("wedding-Grand Walima & Reception Banquet"),
        title: "Zayan & Fariha's Grand Walima & Sufi Reception",
        venue: "Sena Malancha Convention Hall, Dhaka Cantonment",
        guestCount: 600,
        eventDate: new Date("2027-01-05"),
        eventTime: "08:00 PM",
        coverImage: "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=1000&auto=format&fit=crop",
        description:
          "Velvet & gold reception stage, 40ft Edison bulb tunnel, 360 slow-mo photo booth, live Sufi & acoustic musical night, 9-course Nawabi banquet, and table QR AI photo standees.",
      },
      {
        eventNo: "EVT-SHOWCASE-WED-04",
        eventTypeSlug: "wedding",
        packageSlug: slugify("wedding-Mughal Palace Luxury Convention Wedding"),
        title: "Imran & Sadia's Mughal Palace Destination Wedding",
        venue: "Pan Pacific Sonargaon Grand Ballroom, Dhaka",
        guestCount: 800,
        eventDate: new Date("2027-01-14"),
        eventTime: "07:00 PM",
        coverImage: "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1000&auto=format&fit=crop",
        description:
          "Imported Dutch orchid canopy, Mercedes-Benz bridal entry, 16-jet cold pyro & low fog walk, 14-course Nawabi feast, and 43-inch touchscreen AI photo kiosk.",
      },
      {
        eventNo: "EVT-SHOWCASE-BDAY-01",
        eventTypeSlug: "birthday",
        packageSlug: slugify("birthday-Wonderland 3D Birthday Bash"),
        title: "Aariz's 1st Wonderland 3D Birthday Gala",
        venue: "The Westin Dhaka Grand Ballroom, Gulshan-2",
        guestCount: 140,
        eventDate: new Date("2026-12-12"),
        eventTime: "05:30 PM",
        coverImage: "/images/categories/birthday.jpg",
        description:
          "18ft 3D pastel balloon wonderland stage, 3-tier Belgian chocolate fondant cake, magic show, candid photography, and instant AI guest photo sharing.",
      },
      {
        eventNo: "EVT-SHOWCASE-GET-01",
        eventTypeSlug: "get-together",
        packageSlug: slugify("get-together-Warm Reunion & Acoustic Feast"),
        title: "BUET Alumni Batch Grand Winter Reunion & BBQ Night",
        venue: "Kurmitola Golf Club Lawn, Dhaka",
        guestCount: 220,
        eventDate: new Date("2026-12-26"),
        eventTime: "06:00 PM",
        coverImage: "/images/categories/get-together.jpg",
        description:
          "Outdoor fairy-light canopy, live acoustic folk band, charcoal BBQ kabab & Kacchi buffet, and AI face-match group photo gallery.",
      },
      {
        eventNo: "EVT-SHOWCASE-CORP-01",
        eventTypeSlug: "corporate-event",
        packageSlug: slugify("corporate-event-Executive Summit & Annual Gala"),
        title: "Bangladesh FinTech Innovation Summit & Gala Dinner",
        venue: "Bangabandhu International Conference Center (BICC), Dhaka",
        guestCount: 500,
        eventDate: new Date("2027-01-20"),
        eventTime: "10:00 AM",
        coverImage: "/images/categories/corporate.jpg",
        description:
          "P3 LED video wall stage, JBL line-array concert audio, DMX beam lighting, multi-cam 4K broadcast coverage, executive buffet, and AI delegate photo portal.",
      },
      {
        eventNo: "EVT-SHOWCASE-ENG-01",
        eventTypeSlug: "engagement",
        packageSlug: slugify("engagement-Royal Ring Exchange & Dinner Gala"),
        title: "Farhan & Mehnaz's Romantic Ring Exchange Gala",
        venue: "Amari Dhaka Eden Grand Ballroom, Gulshan",
        guestCount: 160,
        eventDate: new Date("2026-12-19"),
        eventTime: "07:30 PM",
        coverImage: "/images/categories/engagement.jpg",
        description:
          "Pastel rose & crystal ring-exchange stage, HD engagement makeover, 3-tier floral cake, cold sparkular ring moment, and Shahi Kacchi dinner.",
      },
      {
        eventNo: "EVT-SHOWCASE-ANNIV-01",
        eventTypeSlug: "anniversary",
        packageSlug: slugify("anniversary-Golden Milestone Anniversary Gala"),
        title: "25th Silver Jubilee Wedding Anniversary Celebration",
        venue: "Le Méridien Dhaka Sky Ballroom",
        guestCount: 150,
        eventDate: new Date("2026-12-28"),
        eventTime: "07:30 PM",
        coverImage: "/images/categories/anniversary.jpg",
        description:
          "Vintage memory-lane photo gallery, chandelier floral stage, 3-tier golden anniversary cake, live ghazal & acoustic night, and royal family feast.",
      },
    ];

    for (const ev of showcaseEvents) {
      const etId = eventTypeMap.get(ev.eventTypeSlug);
      if (!etId) continue;
      const pkgId = eventPackageMap.get(ev.packageSlug) || null;

      await prisma.event.upsert({
        where: { eventNo: ev.eventNo },
        update: {
          title: ev.title,
          eventTypeId: etId,
          bookingMode: "PACKAGE",
          eventPackageId: pkgId,
          venue: ev.venue,
          guestCount: ev.guestCount,
          eventDate: ev.eventDate,
          eventTime: ev.eventTime,
          coverImage: ev.coverImage,
          description: ev.description,
          status: "CONFIRMED",
          isActive: true,
        },
        create: {
          eventNo: ev.eventNo,
          userId: hostUser.id,
          title: ev.title,
          eventTypeId: etId,
          bookingMode: "PACKAGE",
          eventPackageId: pkgId,
          venue: ev.venue,
          guestCount: ev.guestCount,
          eventDate: ev.eventDate,
          eventTime: ev.eventTime,
          coverImage: ev.coverImage,
          description: ev.description,
          status: "CONFIRMED",
          wizardStep: 3,
          confirmedAt: new Date(),
          isActive: true,
        },
      });
    }
  }

  console.log("✅ [Seed] Full demo data (Event Types, 23 Services, 69 Service Packages, 10 Food Items, 16 Event Packages, 9 Showcase Events) seeded!");
};

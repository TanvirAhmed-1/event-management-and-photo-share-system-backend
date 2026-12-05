import prisma from "./prisma";

export async function seedPackages() {
  try {
    // 1. Remove any legacy "Free" (0 BDT) storage packages and detach from users
    const freePackages = await prisma.package.findMany({
      where: {
        OR: [
          { price: { lte: 0 } },
          { name: { equals: "Free", mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (freePackages.length > 0) {
      const freeIds = freePackages.map((p) => p.id);
      await prisma.user.updateMany({
        where: { packageId: { in: freeIds } },
        data: {
          packageId: null,
          packageActivatedAt: null,
          packageExpiredAt: null,
        },
      });
      await prisma.package.deleteMany({
        where: { id: { in: freeIds } },
      });
      console.log(`Removed ${freeIds.length} Free storage package(s) from database.`);
    }

    // 2. Seed paid storage plans only if none exist
    const paidCount = await prisma.package.count({
      where: { price: { gt: 0 } },
    });
    if (paidCount === 0) {
      await prisma.package.createMany({
        data: [
          {
            name: "Basic",
            storageLimitMB: 5120, // 5 GB
            price: 1900,
            durationDays: 30,
            description: ["5 GB Storage", "Fast AI Matching", "ZIP Downloads", "Email Support", "30 Days Validity"],
          },
          {
            name: "Premium",
            storageLimitMB: 20480, // 20 GB
            price: 4900,
            durationDays: 30,
            description: ["20 GB Storage", "Priority AI Matching", "ZIP Downloads", "24/7 Priority Support", "30 Days Validity"],
          },
        ],
      });
      console.log("Paid storage packages seeded successfully!");
    } else {
      console.log("Paid storage packages already exist, skipping seed.");
    }
  } catch (error) {
    console.error("Error seeding packages:", error);
  }
}

export async function seedReviews() {
  try {
    const count = await prisma.review.count();
    if (count === 0) {
      await prisma.review.createMany({
        data: [
          {
            name: "Sarah & Michael",
            rating: 5,
            comment: "Absolutely incredible! Our guests were blown away by how fast the AI found their photos. With over 2,000 photos uploaded, guests found their matches within seconds just by uploading a selfie!",
            imageUrl: "https://images.unsplash.com/photo-1519741497674-611481863552?w=150",
          },
          {
            name: "David K.",
            rating: 5,
            comment: "As a guest, I usually have to wait weeks to get photos from the couple. With this app, I just scanned my selfie and instantly downloaded all 15 high-res photos I was in. Best wedding tech ever!",
            imageUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
          },
          {
            name: "Emily R.",
            rating: 5,
            comment: "I recommend this platform to all my wedding clients now. The ZIP download stream is super-fast, storage capacity is huge, and the setup takes less than 2 minutes. Outstanding service!",
            imageUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
          },
        ],
      });
      console.log("Reviews seeded successfully!");
    } else {
      console.log("Reviews already exist, skipping seed.");
    }
  } catch (error) {
    console.error("Error seeding reviews:", error);
  }
}


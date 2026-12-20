import crypto from "crypto";
import httpStatus from "http-status";
import { GuestGroup, GuestRsvpStatus } from "@prisma/client";
import prisma from "../../utils/prisma";
import AppError from "../../errors/AppError";
import { logAudit } from "../../utils/audit";
import { EventService } from "../event/event.service";

const PASS_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateInviteToken(): string {
  return crypto.randomBytes(16).toString("base64url");
}

export function generatePassCode(): string {
  const bytes = crypto.randomBytes(6);
  let code = "EV-";
  for (let i = 0; i < 6; i++) {
    code += PASS_CODE_ALPHABET[bytes[i] % PASS_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizePhone(phone?: string | null): string {
  return (phone || "").replace(/[^\d+]/g, "").trim();
}

export function parsePassCodeInput(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  // Accept QR payload format: EVENTORA-PASS:<eventId>:<passCode>
  if (trimmed.startsWith("EVENTORA-PASS:")) {
    const parts = trimmed.split(":");
    return parts[parts.length - 1]?.trim() || trimmed;
  }
  return trimmed;
}

export interface GuestSummaryInput {
  group: string;
  isVip: boolean;
  partySize: number;
  rsvpStatus: string;
  mealPreference?: string | null;
  checkedInAt?: Date | string | null;
  checkedInCount?: number;
}

export function computeGuestSummary(
  guests: GuestSummaryInput[],
  bookedGuestCount = 0
) {
  let totalInvitedHeadcount = 0;
  let confirmedRecords = 0;
  let confirmedHeadcount = 0;
  let maybeRecords = 0;
  let maybeHeadcount = 0;
  let pendingRecords = 0;
  let pendingHeadcount = 0;
  let declinedRecords = 0;
  let declinedHeadcount = 0;
  let vipRecords = 0;
  let vipHeadcount = 0;
  let checkedInRecords = 0;
  let checkedInHeadcount = 0;

  const mealBreakdown: Record<string, number> = {};
  const groupBreakdown: Record<
    string,
    { records: number; headcount: number; confirmedHeadcount: number }
  > = {};

  for (const g of guests) {
    const party = Math.max(1, Number(g.partySize || 1));
    totalInvitedHeadcount += party;

    if (!groupBreakdown[g.group]) {
      groupBreakdown[g.group] = { records: 0, headcount: 0, confirmedHeadcount: 0 };
    }
    groupBreakdown[g.group].records += 1;
    groupBreakdown[g.group].headcount += party;

    if (g.isVip || g.group === "VIP") {
      vipRecords += 1;
      vipHeadcount += party;
    }

    if (g.rsvpStatus === "CONFIRMED") {
      confirmedRecords += 1;
      confirmedHeadcount += party;
      groupBreakdown[g.group].confirmedHeadcount += party;
    } else if (g.rsvpStatus === "MAYBE") {
      maybeRecords += 1;
      maybeHeadcount += party;
    } else if (g.rsvpStatus === "DECLINED") {
      declinedRecords += 1;
      declinedHeadcount += party;
    } else {
      pendingRecords += 1;
      pendingHeadcount += party;
    }

    if (g.rsvpStatus === "CONFIRMED" || g.rsvpStatus === "MAYBE") {
      const meal = (g.mealPreference || "Standard").trim() || "Standard";
      mealBreakdown[meal] = (mealBreakdown[meal] || 0) + party;
    }

    if (g.checkedInAt) {
      checkedInRecords += 1;
      checkedInHeadcount += Math.max(1, Number(g.checkedInCount || party));
    }
  }

  return {
    totalRecords: guests.length,
    totalInvitedHeadcount,
    confirmedRecords,
    confirmedHeadcount,
    maybeRecords,
    maybeHeadcount,
    pendingRecords,
    pendingHeadcount,
    declinedRecords,
    declinedHeadcount,
    vipRecords,
    vipHeadcount,
    checkedInRecords,
    checkedInHeadcount,
    bookedGuestCount,
    headcountDelta: confirmedHeadcount - bookedGuestCount,
    mealBreakdown,
    groupBreakdown,
  };
}

async function assertEventOwnership(
  eventId: string,
  userId: string,
  isAdmin = false
) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      eventNo: true,
      title: true,
      userId: true,
      eventDate: true,
      eventTime: true,
      venue: true,
      guestCount: true,
      status: true,
      isActive: true,
      galleryPin: true,
      rsvpEnabled: true,
      isGalleryPublic: true,
      coverImage: true,
      eventType: { select: { name: true, slug: true } },
    },
  });

  if (!event) {
    throw new AppError(httpStatus.NOT_FOUND, "Event not found!");
  }

  if (!isAdmin && event.userId !== userId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Unauthorized access! You can only manage guests for your own event."
    );
  }

  return event;
}

async function resolvePublicEvent(eventIdOrCode: string) {
  const clean = eventIdOrCode.trim();
  const event = await prisma.event.findFirst({
    where: {
      OR: [{ id: clean }, { eventNo: clean }],
    },
    select: {
      id: true,
      eventNo: true,
      title: true,
      eventDate: true,
      eventTime: true,
      venue: true,
      coverImage: true,
      status: true,
      isActive: true,
      galleryPin: true,
      rsvpEnabled: true,
      isGalleryPublic: true,
      eventType: { select: { name: true } },
      user: { select: { name: true } },
      _count: { select: { photos: true } },
    },
  });

  if (!event || !event.isActive || event.status === "CANCELLED") {
    throw new AppError(
      httpStatus.NOT_FOUND,
      "Event not found or no longer accepting guest access."
    );
  }

  return event;
}

async function allocateUniqueCredentialsTx() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const inviteToken = generateInviteToken();
    const passCode = generatePassCode();
    const exists = await prisma.eventGuest.findFirst({
      where: {
        OR: [{ inviteToken }, { passCode }],
      },
      select: { id: true },
    });
    if (!exists) {
      return { inviteToken, passCode };
    }
  }
  return {
    inviteToken: generateInviteToken() + crypto.randomBytes(4).toString("hex"),
    passCode: `${generatePassCode()}${Math.floor(Math.random() * 90 + 10)}`,
  };
}

const getEventGuests = async (
  userId: string,
  eventId: string,
  filters: {
    search?: string;
    rsvpStatus?: string;
    group?: string;
    checkedIn?: string;
  } = {},
  isAdmin = false
) => {
  const event = await assertEventOwnership(eventId, userId, isAdmin);

  const allGuests = await prisma.eventGuest.findMany({
    where: { eventId: event.id },
    orderBy: [{ isVip: "desc" }, { createdAt: "desc" }],
  });

  const summary = computeGuestSummary(allGuests, Number(event.guestCount || 0));

  const searchLower = (filters.search || "").trim().toLowerCase();
  const filteredGuests = allGuests.filter((g) => {
    if (
      filters.rsvpStatus &&
      filters.rsvpStatus !== "ALL" &&
      g.rsvpStatus !== filters.rsvpStatus
    ) {
      return false;
    }
    if (filters.group && filters.group !== "ALL" && g.group !== filters.group) {
      return false;
    }
    if (filters.checkedIn === "true" && !g.checkedInAt) return false;
    if (filters.checkedIn === "false" && g.checkedInAt) return false;
    if (searchLower) {
      const hay = `${g.name} ${g.phone || ""} ${g.email || ""} ${g.passCode} ${
        g.tableNumber || ""
      } ${g.mealPreference || ""}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });

  return {
    event: {
      id: event.id,
      eventNo: event.eventNo,
      title: event.title,
      eventDate: event.eventDate,
      eventTime: event.eventTime,
      venue: event.venue,
      guestCount: event.guestCount || 0,
      status: event.status,
      rsvpEnabled: event.rsvpEnabled,
      isGalleryPublic: event.isGalleryPublic,
      requiresPin: Boolean(event.galleryPin && event.galleryPin.trim().length > 0),
      eventTypeName: event.eventType?.name || null,
    },
    summary,
    guests: filteredGuests,
  };
};

interface CreateGuestInput {
  name: string;
  phone?: string | null;
  email?: string | null;
  group?: GuestGroup;
  isVip?: boolean;
  partySize?: number;
  rsvpStatus?: GuestRsvpStatus;
  mealPreference?: string | null;
  tableNumber?: string | null;
  notes?: string | null;
}

const createGuest = async (
  userId: string,
  eventId: string,
  payload: CreateGuestInput,
  isAdmin = false
) => {
  await assertEventOwnership(eventId, userId, isAdmin);
  const { inviteToken, passCode } = await allocateUniqueCredentialsTx();
  const rsvpStatus = payload.rsvpStatus || "INVITED";

  const created = await prisma.eventGuest.create({
    data: {
      eventId,
      name: payload.name,
      phone: payload.phone || null,
      email: payload.email || null,
      group: payload.group || "FRIENDS",
      isVip: Boolean(payload.isVip || payload.group === "VIP"),
      partySize: Math.max(1, Number(payload.partySize || 1)),
      rsvpStatus,
      mealPreference: payload.mealPreference || null,
      tableNumber: payload.tableNumber || null,
      notes: payload.notes || null,
      inviteToken,
      passCode,
      respondedAt: rsvpStatus !== "INVITED" ? new Date() : null,
    },
  });

  await logAudit({
    actorId: userId,
    action: "GUEST_ADDED",
    entity: "EventGuest",
    entityId: created.id,
    after: { eventId, name: created.name, partySize: created.partySize },
  });

  return created;
};

const bulkImportGuests = async (
  userId: string,
  eventId: string,
  items: CreateGuestInput[],
  isAdmin = false
) => {
  await assertEventOwnership(eventId, userId, isAdmin);

  const existing = await prisma.eventGuest.findMany({
    where: { eventId },
    select: { phone: true, email: true },
  });

  const existingPhones = new Set(
    existing.map((e) => normalizePhone(e.phone)).filter(Boolean)
  );
  const existingEmails = new Set(
    existing.map((e) => (e.email || "").trim().toLowerCase()).filter(Boolean)
  );

  const seenPhones = new Set<string>();
  const seenEmails = new Set<string>();
  const toCreate: CreateGuestInput[] = [];
  let skippedCount = 0;

  for (const item of items) {
    const phoneKey = normalizePhone(item.phone);
    const emailKey = (item.email || "").trim().toLowerCase();

    if (
      (phoneKey && (existingPhones.has(phoneKey) || seenPhones.has(phoneKey))) ||
      (emailKey && (existingEmails.has(emailKey) || seenEmails.has(emailKey)))
    ) {
      skippedCount += 1;
      continue;
    }

    if (phoneKey) seenPhones.add(phoneKey);
    if (emailKey) seenEmails.add(emailKey);
    toCreate.push(item);
  }

  const createdGuests = [];
  for (const item of toCreate) {
    const { inviteToken, passCode } = await allocateUniqueCredentialsTx();
    const rsvpStatus = item.rsvpStatus || "INVITED";
    const guest = await prisma.eventGuest.create({
      data: {
        eventId,
        name: item.name,
        phone: item.phone || null,
        email: item.email || null,
        group: item.group || "FRIENDS",
        isVip: Boolean(item.isVip || item.group === "VIP"),
        partySize: Math.max(1, Number(item.partySize || 1)),
        rsvpStatus,
        mealPreference: item.mealPreference || null,
        tableNumber: item.tableNumber || null,
        notes: item.notes || null,
        inviteToken,
        passCode,
        respondedAt: rsvpStatus !== "INVITED" ? new Date() : null,
      },
    });
    createdGuests.push(guest);
  }

  await logAudit({
    actorId: userId,
    action: "GUESTS_BULK_IMPORTED",
    entity: "Event",
    entityId: eventId,
    after: { createdCount: createdGuests.length, skippedCount },
  });

  return {
    createdCount: createdGuests.length,
    skippedCount,
    guests: createdGuests,
  };
};

const updateGuest = async (
  userId: string,
  guestId: string,
  payload: Partial<CreateGuestInput> & { invitedAt?: string | null },
  isAdmin = false
) => {
  const existing = await prisma.eventGuest.findUnique({
    where: { id: guestId },
    include: { event: { select: { userId: true } } },
  });

  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Guest record not found!");
  }

  if (!isAdmin && existing.event.userId !== userId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Unauthorized access! You can only edit guests of your own event."
    );
  }

  const nextStatus = payload.rsvpStatus ?? existing.rsvpStatus;
  const shouldSetRespondedAt =
    payload.rsvpStatus !== undefined &&
    payload.rsvpStatus !== "INVITED" &&
    existing.rsvpStatus === "INVITED";

  const updated = await prisma.eventGuest.update({
    where: { id: guestId },
    data: {
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
      ...(payload.email !== undefined ? { email: payload.email } : {}),
      ...(payload.group !== undefined ? { group: payload.group } : {}),
      ...(payload.isVip !== undefined ? { isVip: payload.isVip } : {}),
      ...(payload.partySize !== undefined ? { partySize: payload.partySize } : {}),
      ...(payload.rsvpStatus !== undefined ? { rsvpStatus: nextStatus } : {}),
      ...(payload.mealPreference !== undefined
        ? { mealPreference: payload.mealPreference }
        : {}),
      ...(payload.tableNumber !== undefined ? { tableNumber: payload.tableNumber } : {}),
      ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
      ...(payload.invitedAt !== undefined
        ? { invitedAt: payload.invitedAt ? new Date(payload.invitedAt) : null }
        : {}),
      ...(shouldSetRespondedAt ? { respondedAt: new Date() } : {}),
    },
  });

  return updated;
};

const deleteGuest = async (userId: string, guestId: string, isAdmin = false) => {
  const existing = await prisma.eventGuest.findUnique({
    where: { id: guestId },
    include: { event: { select: { userId: true, id: true } } },
  });

  if (!existing) {
    throw new AppError(httpStatus.NOT_FOUND, "Guest record not found!");
  }

  if (!isAdmin && existing.event.userId !== userId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Unauthorized access! You can only remove guests from your own event."
    );
  }

  await prisma.eventGuest.delete({ where: { id: guestId } });

  await logAudit({
    actorId: userId,
    action: "GUEST_DELETED",
    entity: "EventGuest",
    entityId: guestId,
    before: { eventId: existing.event.id, name: existing.name },
  });

  return { id: guestId };
};

const checkInGuest = async (
  userId: string,
  eventId: string,
  payload: {
    guestId?: string;
    passCode?: string;
    checkedInCount?: number;
    undo?: boolean;
  },
  isAdmin = false
) => {
  await assertEventOwnership(eventId, userId, isAdmin);

  let guest = null;
  if (payload.guestId) {
    guest = await prisma.eventGuest.findFirst({
      where: { id: payload.guestId, eventId },
    });
  } else if (payload.passCode) {
    const cleanCode = parsePassCodeInput(payload.passCode);
    guest = await prisma.eventGuest.findFirst({
      where: {
        eventId,
        passCode: { equals: cleanCode, mode: "insensitive" },
      },
    });
  }

  if (!guest) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      "No matching guest pass found for this event."
    );
  }

  if (payload.undo) {
    const updated = await prisma.eventGuest.update({
      where: { id: guest.id },
      data: { checkedInAt: null, checkedInCount: 0 },
    });
    await logAudit({
      actorId: userId,
      action: "GUEST_CHECKIN_UNDONE",
      entity: "EventGuest",
      entityId: guest.id,
      after: { eventId, name: guest.name },
    });
    return updated;
  }

  const arrivedCount = Math.max(
    1,
    Number(payload.checkedInCount || guest.partySize || 1)
  );
  const promoteStatus =
    guest.rsvpStatus === "INVITED" || guest.rsvpStatus === "MAYBE";

  const updated = await prisma.eventGuest.update({
    where: { id: guest.id },
    data: {
      checkedInAt: new Date(),
      checkedInCount: arrivedCount,
      ...(promoteStatus
        ? { rsvpStatus: "CONFIRMED", respondedAt: guest.respondedAt || new Date() }
        : {}),
    },
  });

  await logAudit({
    actorId: userId,
    action: "GUEST_CHECKED_IN",
    entity: "EventGuest",
    entityId: guest.id,
    after: { eventId, name: guest.name, checkedInCount: arrivedCount },
  });

  return updated;
};

const syncGuestCountFromRsvps = async (
  userId: string,
  eventId: string,
  mode: "CONFIRMED" | "CONFIRMED_AND_MAYBE" = "CONFIRMED",
  isAdmin = false
) => {
  await assertEventOwnership(eventId, userId, isAdmin);
  const allGuests = await prisma.eventGuest.findMany({
    where: { eventId },
    select: {
      group: true,
      isVip: true,
      partySize: true,
      rsvpStatus: true,
      mealPreference: true,
      checkedInAt: true,
      checkedInCount: true,
    },
  });

  const summary = computeGuestSummary(allGuests, 0);
  const targetCount = Math.max(
    1,
    mode === "CONFIRMED_AND_MAYBE"
      ? summary.confirmedHeadcount + summary.maybeHeadcount
      : summary.confirmedHeadcount
  );

  const updatedEvent = await EventService.updateGuestCount(
    userId,
    eventId,
    targetCount,
    isAdmin
  );

  await logAudit({
    actorId: userId,
    action: "EVENT_GUEST_COUNT_SYNCED",
    entity: "Event",
    entityId: eventId,
    after: { syncedGuestCount: targetCount, mode },
  });

  return {
    syncedGuestCount: targetCount,
    mode,
    event: updatedEvent,
  };
};

const updateEventGuestSettings = async (
  userId: string,
  eventId: string,
  payload: { rsvpEnabled?: boolean; isGalleryPublic?: boolean },
  isAdmin = false
) => {
  const existing = await assertEventOwnership(eventId, userId, isAdmin);

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      ...(payload.rsvpEnabled !== undefined
        ? { rsvpEnabled: payload.rsvpEnabled }
        : {}),
      ...(payload.isGalleryPublic !== undefined
        ? { isGalleryPublic: payload.isGalleryPublic }
        : {}),
    },
    select: {
      id: true,
      title: true,
      rsvpEnabled: true,
      isGalleryPublic: true,
    },
  });

  await logAudit({
    actorId: userId,
    action: "EVENT_GUEST_SETTINGS_UPDATED",
    entity: "Event",
    entityId: eventId,
    before: {
      rsvpEnabled: existing.rsvpEnabled,
      isGalleryPublic: existing.isGalleryPublic,
    },
    after: updated,
  });

  return updated;
};

const getPublicEventInfo = async (
  eventIdOrCode: string,
  opts: { token?: string; passCode?: string } = {}
) => {
  const event = await resolvePublicEvent(eventIdOrCode);

  let matchedGuest = null;
  if (opts.token) {
    matchedGuest = await prisma.eventGuest.findFirst({
      where: { eventId: event.id, inviteToken: opts.token.trim() },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        group: true,
        isVip: true,
        partySize: true,
        rsvpStatus: true,
        mealPreference: true,
        tableNumber: true,
        notes: true,
        inviteToken: true,
        passCode: true,
        checkedInAt: true,
        checkedInCount: true,
      },
    });
  } else if (opts.passCode) {
    const cleanCode = parsePassCodeInput(opts.passCode);
    matchedGuest = await prisma.eventGuest.findFirst({
      where: {
        eventId: event.id,
        passCode: { equals: cleanCode, mode: "insensitive" },
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        group: true,
        isVip: true,
        partySize: true,
        rsvpStatus: true,
        mealPreference: true,
        tableNumber: true,
        notes: true,
        inviteToken: true,
        passCode: true,
        checkedInAt: true,
        checkedInCount: true,
      },
    });
  }

  return {
    event: {
      id: event.id,
      eventNo: event.eventNo,
      title: event.title,
      eventTypeName: event.eventType?.name || null,
      eventDate: event.eventDate,
      eventTime: event.eventTime,
      venue: event.venue,
      coverImage: event.coverImage,
      status: event.status,
      rsvpEnabled: event.rsvpEnabled,
      isGalleryPublic: event.isGalleryPublic,
      requiresPin: Boolean(event.galleryPin && event.galleryPin.trim().length > 0),
      photoCount: event._count.photos,
      hostName: event.user?.name || "Event Host",
    },
    guest: matchedGuest,
  };
};

const submitPublicRsvp = async (
  eventIdOrCode: string,
  payload: {
    inviteToken?: string | null;
    name: string;
    phone: string;
    email?: string | null;
    rsvpStatus: "CONFIRMED" | "MAYBE" | "DECLINED";
    partySize?: number;
    mealPreference?: string | null;
    notes?: string | null;
  }
) => {
  const event = await resolvePublicEvent(eventIdOrCode);
  if (!event.rsvpEnabled) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "RSVP is currently closed for this event. Please contact the host."
    );
  }

  const normalizedIncomingPhone = normalizePhone(payload.phone);
  let existing = null;

  if (payload.inviteToken) {
    existing = await prisma.eventGuest.findFirst({
      where: { eventId: event.id, inviteToken: payload.inviteToken.trim() },
    });
  }

  if (!existing && normalizedIncomingPhone) {
    const candidates = await prisma.eventGuest.findMany({
      where: { eventId: event.id, phone: { not: null } },
    });
    existing =
      candidates.find((g) => normalizePhone(g.phone) === normalizedIncomingPhone) ||
      null;
  }

  let savedGuest;
  let isNew = false;

  if (existing) {
    savedGuest = await prisma.eventGuest.update({
      where: { id: existing.id },
      data: {
        name: payload.name,
        phone: payload.phone,
        email: payload.email ?? existing.email,
        rsvpStatus: payload.rsvpStatus,
        partySize: Math.max(1, Number(payload.partySize || existing.partySize || 1)),
        mealPreference: payload.mealPreference ?? existing.mealPreference,
        notes: payload.notes ?? existing.notes,
        respondedAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        group: true,
        isVip: true,
        partySize: true,
        rsvpStatus: true,
        mealPreference: true,
        tableNumber: true,
        notes: true,
        inviteToken: true,
        passCode: true,
        checkedInAt: true,
        checkedInCount: true,
      },
    });
  } else {
    isNew = true;
    const { inviteToken, passCode } = await allocateUniqueCredentialsTx();
    savedGuest = await prisma.eventGuest.create({
      data: {
        eventId: event.id,
        name: payload.name,
        phone: payload.phone,
        email: payload.email || null,
        group: "FRIENDS",
        partySize: Math.max(1, Number(payload.partySize || 1)),
        rsvpStatus: payload.rsvpStatus,
        mealPreference: payload.mealPreference || null,
        notes: payload.notes || null,
        inviteToken,
        passCode,
        respondedAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        group: true,
        isVip: true,
        partySize: true,
        rsvpStatus: true,
        mealPreference: true,
        tableNumber: true,
        notes: true,
        inviteToken: true,
        passCode: true,
        checkedInAt: true,
        checkedInCount: true,
      },
    });
  }

  return {
    event: {
      id: event.id,
      eventNo: event.eventNo,
      title: event.title,
      eventTypeName: event.eventType?.name || null,
      eventDate: event.eventDate,
      eventTime: event.eventTime,
      venue: event.venue,
      coverImage: event.coverImage,
      status: event.status,
      rsvpEnabled: event.rsvpEnabled,
      isGalleryPublic: event.isGalleryPublic,
      requiresPin: Boolean(event.galleryPin && event.galleryPin.trim().length > 0),
      photoCount: event._count.photos,
      hostName: event.user?.name || "Event Host",
    },
    guest: savedGuest,
    isNew,
  };
};

export const GuestService = {
  getEventGuests,
  createGuest,
  bulkImportGuests,
  updateGuest,
  deleteGuest,
  checkInGuest,
  syncGuestCountFromRsvps,
  updateEventGuestSettings,
  getPublicEventInfo,
  submitPublicRsvp,
};

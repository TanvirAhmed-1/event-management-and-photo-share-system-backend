import prisma from "../../utils/prisma";
import { NotificationService } from "../notification/notification.service";

const createInquiry = async (payload: {
  name: string;
  phone: string;
  email?: string;
  eventType?: string;
  eventDate?: string;
  guestCount?: number;
  budget?: string;
  packageName?: string;
  message: string;
}) => {
  const parsedDate =
    payload.eventDate && !Number.isNaN(Date.parse(payload.eventDate))
      ? new Date(payload.eventDate)
      : null;

  const inquiry = await prisma.inquiry.create({
    data: {
      name: payload.name,
      phone: payload.phone,
      email: payload.email || null,
      eventType: payload.eventType || null,
      eventDate: parsedDate,
      guestCount: payload.guestCount ? Number(payload.guestCount) : null,
      budget: payload.budget || null,
      packageName: payload.packageName || null,
      message: payload.message,
    },
  });

  await NotificationService.notifyAdmins({
    type: "INQUIRY",
    title: `New Quote Request from ${inquiry.name}`,
    body: `${inquiry.eventType || "Event"} (${inquiry.guestCount || "TBD"} guests) — Phone: ${inquiry.phone}`,
    link: "/admin/inquiries",
  });

  return inquiry;
};

const getAllInquiriesAdmin = async () => {
  return prisma.inquiry.findMany({
    orderBy: { createdAt: "desc" },
  });
};

const updateInquiryAdmin = async (
  id: string,
  payload: { status?: "NEW" | "CONTACTED" | "CONVERTED" | "CLOSED"; adminNotes?: string | null }
) => {
  return prisma.inquiry.update({
    where: { id },
    data: {
      ...(payload.status !== undefined && { status: payload.status }),
      ...(payload.adminNotes !== undefined && { adminNotes: payload.adminNotes }),
    },
  });
};

const deleteInquiryAdmin = async (id: string) => {
  return prisma.inquiry.delete({ where: { id } });
};

export const InquiryService = {
  createInquiry,
  getAllInquiriesAdmin,
  updateInquiryAdmin,
  deleteInquiryAdmin,
};

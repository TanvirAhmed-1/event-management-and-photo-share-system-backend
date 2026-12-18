import prisma from "../../utils/prisma";
import { sendEmail } from "../../utils/mailer";

export interface NotifyUserPayload {
  userId: string;
  type?: string;
  title: string;
  body: string;
  link?: string;
  sendEmailCopy?: boolean;
}

const notifyUser = async (payload: NotifyUserPayload) => {
  const notif = await prisma.notification.create({
    data: {
      userId: payload.userId,
      type: payload.type || "INFO",
      title: payload.title,
      body: payload.body,
      link: payload.link || null,
    },
  });

  if (payload.sendEmailCopy) {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { email: true, name: true },
    });
    if (user?.email) {
      void sendEmail({
        to: user.email,
        subject: payload.title,
        text: `${payload.body}`,
        html: `<p>Hi <strong>${user.name}</strong>,</p><p>${payload.body}</p>`,
      });
    }
  }

  return notif;
};

const notifyAdmins = async (payload: {
  type?: string;
  title: string;
  body: string;
  link?: string;
}) => {
  const admins = await prisma.user.findMany({
    where: { role: { in: ["SUPER_ADMIN", "ADMIN"] }, isActive: true },
    select: { id: true },
  });

  if (admins.length === 0) return;

  await prisma.notification.createMany({
    data: admins.map((a) => ({
      userId: a.id,
      type: payload.type || "ADMIN",
      title: payload.title,
      body: payload.body,
      link: payload.link || null,
    })),
  });
};

const getMyNotifications = async (userId: string, limit = 30) => {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: Math.min(100, Math.max(5, limit)),
    }),
    prisma.notification.count({
      where: { userId, isRead: false },
    }),
  ]);

  return { items, unreadCount };
};

const markRead = async (userId: string, id: string) => {
  await prisma.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });
  return { id, isRead: true };
};

const markAllRead = async (userId: string) => {
  await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return { success: true };
};

export const NotificationService = {
  notifyUser,
  notifyAdmins,
  getMyNotifications,
  markRead,
  markAllRead,
};

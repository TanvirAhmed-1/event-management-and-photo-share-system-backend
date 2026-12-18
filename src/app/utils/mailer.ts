import nodemailer from "nodemailer";

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

const hasSmtp = Boolean(
  process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
);

const transporter = hasSmtp
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

export async function sendEmail(options: SendEmailOptions): Promise<{ delivered: boolean }> {
  const from = process.env.SMTP_FROM || "Eventora Bangladesh <no-reply@eventora.com.bd>";

  if (!transporter) {
    console.log(
      `\n[Eventora Mailer - Dev Mode] To: ${options.to} | Subject: ${options.subject}\n${options.text || options.html.replace(/<[^>]+>/g, " ")}\n`
    );
    return { delivered: false };
  }

  try {
    await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return { delivered: true };
  } catch (err: any) {
    console.error("[Eventora Mailer] Failed to send email:", err?.message || err);
    return { delivered: false };
  }
}

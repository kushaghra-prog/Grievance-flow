import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { cols } from "./db";
import { visibilityFilter } from "./grievances";
import type { GrievanceDoc, SessionUser } from "./types";

import { fmtIST as fmtWithZone } from "./format";

export const fmtIST = (d: Date | null | undefined) => fmtWithZone(d).replace(/ IST$/, "");

/**
 * Grievance register. Built from the grievance documents only; internal notes live in a
 * separate collection and are never read here, so a contractor export cannot contain them.
 * Officers additionally get a count of internal notes.
 */
export async function registerWorkbook(user: SessionUser): Promise<Buffer> {
  const { grievances, messages } = await cols();
  const list = await grievances.find(visibilityFilter(user)).sort({ createdAt: -1 }).toArray();
  const isStaff = user.role !== "contractor";
  const noteCounts = new Map<string, number>();
  if (isStaff && list.length) {
    const agg = await messages
      .aggregate<{ _id: unknown; n: number }>([
        { $match: { grievanceId: { $in: list.map((g) => g._id) }, internal: true } },
        { $group: { _id: "$grievanceId", n: { $sum: 1 } } },
      ])
      .toArray();
    for (const a of agg) noteCounts.set(String(a._id), a.n);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Grievance Portal";
  const ws = wb.addWorksheet("Register");
  ws.columns = [
    { header: "Number", key: "number", width: 18 },
    { header: "Submitted (IST)", key: "createdAt", width: 20 },
    { header: "Package", key: "pkg", width: 12 },
    { header: "Contractor", key: "company", width: 24 },
    { header: "Category", key: "category", width: 24 },
    { header: "Subject", key: "subject", width: 40 },
    { header: "Reference", key: "reference", width: 16 },
    { header: "Amount (₹)", key: "amount", width: 14, style: { numFmt: "#,##,##0" } },
    { header: "Status", key: "status", width: 18 },
    { header: "Level", key: "level", width: 7 },
    { header: "Current officer", key: "officer", width: 22 },
    { header: "Original deadline", key: "orig", width: 20 },
    { header: "Current deadline", key: "due", width: 20 },
    { header: "Breached", key: "breached", width: 10 },
    { header: "Resolved (IST)", key: "resolvedAt", width: 20 },
    { header: "Closed (IST)", key: "closedAt", width: 20 },
    { header: "Reopened", key: "reopen", width: 9 },
    { header: "Rating", key: "rating", width: 8 },
    ...(isStaff ? [{ header: "Internal notes", key: "notes", width: 14 }] : []),
  ];
  for (const g of list) {
    ws.addRow({
      number: g.number,
      createdAt: fmtIST(g.createdAt),
      pkg: g.packageCode,
      company: g.company,
      category: g.category,
      subject: g.subject,
      reference: g.reference ?? "",
      amount: g.amount ?? null,
      status: g.status,
      level: g.level,
      officer: g.currentOfficerName,
      orig: fmtIST(g.resolve.originalDueAt),
      due: fmtIST(g.resolve.dueAt),
      breached: g.breached ? "Yes" : "",
      resolvedAt: fmtIST(g.resolvedAt),
      closedAt: fmtIST(g.closedAt),
      reopen: g.reopenCount || "",
      rating: g.rating ?? "",
      ...(isStaff ? { notes: noteCounts.get(g._id.toHexString()) ?? 0 } : {}),
    });
  }
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: { row: 1, column: ws.columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Acknowledgement letter (stretch goal). Uses only public grievance fields. */
export async function ackLetterPdf(g: GrievanceDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let y = 790;
  const text = (s: string, opts: { size?: number; b?: boolean; x?: number } = {}) => {
    // Standard fonts only cover WinAnsi; replace the rupee sign and other unsupported characters.
    const safe = s.replace(/₹/g, "Rs. ").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
    page.drawText(safe, { x: opts.x ?? 56, y, size: opts.size ?? 11, font: opts.b ? bold : font, color: rgb(0.1, 0.1, 0.1) });
    y -= (opts.size ?? 11) + 7;
  };
  const wrap = (s: string, max = 88) => {
    const out: string[] = [];
    for (const para of s.split("\n")) {
      let line = "";
      for (const w of para.split(/\s+/)) {
        if ((line + " " + w).trim().length > max) {
          out.push(line);
          line = w;
        } else line = (line + " " + w).trim();
      }
      out.push(line);
    }
    return out;
  };

  text("ACKNOWLEDGEMENT OF GRIEVANCE", { size: 16, b: true });
  page.drawLine({ start: { x: 56, y: y + 6 }, end: { x: 539, y: y + 6 }, thickness: 1, color: rgb(0.2, 0.3, 0.6) });
  y -= 8;
  text(`Grievance number: ${g.number}`, { b: true, size: 13 });
  text(`Date of submission: ${fmtIST(g.createdAt)} IST`);
  text(`Acknowledged on: ${fmtIST(g.acknowledgedAt)} IST`);
  y -= 6;
  text(`To: ${g.company}`, { b: true });
  text(`Package: ${g.packageCode} - ${g.packageName}`);
  y -= 6;
  text(`Category: ${g.category}`);
  text(`Subject: ${g.subject}`);
  if (g.reference) text(`Reference: ${g.reference}`);
  if (g.amount != null) text(`Amount involved: Rs. ${g.amount.toLocaleString("en-IN")}`);
  y -= 6;
  for (const l of wrap(
    `This is to acknowledge receipt of the above grievance. It has been assigned to ${g.currentOfficerName} (Level ${g.level}) and is to be resolved by ${fmtIST(g.resolve.dueAt)} IST. If it is not resolved by then it will be escalated automatically to the next level.`,
  ))
    text(l);
  y -= 10;
  text("Please quote the grievance number in all further correspondence.");
  y -= 30;
  text("This is a system-generated letter and does not need a signature.", { size: 9 });
  return pdf.save();
}

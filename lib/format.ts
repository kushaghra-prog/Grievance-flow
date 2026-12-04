export const fmtIST = (d: Date | null | undefined) =>
  d
    ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(d) + " IST"
    : "";

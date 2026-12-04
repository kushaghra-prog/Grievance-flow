import { describe, expect, it } from "vitest";
import {
  addWorkingMinutes,
  ageingBucket,
  computeDue,
  extendDue,
  isWorkingDate,
  istDateKey,
  istTime,
  makeCalendar,
  pausedAmount,
  startDay,
  workingDaysBetween,
  workingMinutesBetween,
} from "@/lib/workcal";

// December 2026: Sat 5 = 1st Saturday (working), Sat 12 = 2nd (off), Sat 19 = 3rd (working),
// Sat 26 = 4th (off). Christmas, Fri 25, is in the holiday list.
const cal = makeCalendar(["2026-12-25", "2027-01-26"]);
const ist = istTime;
const endOf = (key: string) => ist(key, 23, 59, 59, 999);

describe("working dates", () => {
  it("skips Sundays", () => {
    expect(isWorkingDate("2026-12-06", cal)).toBe(false);
    expect(isWorkingDate("2026-12-07", cal)).toBe(true);
  });
  it("skips only the 2nd and 4th Saturdays", () => {
    expect(isWorkingDate("2026-12-05", cal)).toBe(true); // 1st
    expect(isWorkingDate("2026-12-12", cal)).toBe(false); // 2nd
    expect(isWorkingDate("2026-12-19", cal)).toBe(true); // 3rd
    expect(isWorkingDate("2026-12-26", cal)).toBe(false); // 4th
    expect(isWorkingDate("2027-01-30", cal)).toBe(true); // 5th Saturday
  });
  it("skips holidays from the database", () => {
    expect(isWorkingDate("2026-12-25", cal)).toBe(false);
    expect(isWorkingDate("2026-12-25", makeCalendar())).toBe(true);
  });
  it("uses IST dates, not UTC", () => {
    // 20:00 UTC on 7 Dec is 01:30 IST on 8 Dec
    expect(istDateKey(new Date("2026-12-07T20:00:00Z"))).toBe("2026-12-08");
  });
});

describe("day-mode deadlines", () => {
  it("counts from the submission day when raised before 18:00", () => {
    expect(computeDue(ist("2026-12-07", 10), 2, "days", cal)).toEqual(endOf("2026-12-09"));
  });
  it("treats exactly 18:00 as same-day", () => {
    expect(startDay(ist("2026-12-07", 18, 0), cal)).toBe("2026-12-07");
  });
  it("counts from the next working day when raised after 18:00", () => {
    expect(startDay(ist("2026-12-07", 18, 0, 1), cal)).toBe("2026-12-08");
    expect(computeDue(ist("2026-12-07", 18, 30), 2, "days", cal)).toEqual(endOf("2026-12-10"));
  });
  it("after 18:00 on a Friday before a 2nd Saturday starts on Monday", () => {
    expect(startDay(ist("2026-12-11", 19), cal)).toBe("2026-12-14");
    expect(computeDue(ist("2026-12-11", 19), 2, "days", cal)).toEqual(endOf("2026-12-16"));
  });
  it("raised on a Sunday starts on Monday", () => {
    expect(computeDue(ist("2026-12-06", 10), 2, "days", cal)).toEqual(endOf("2026-12-09"));
  });
  it("jumps over a 2nd Saturday and Sunday", () => {
    expect(computeDue(ist("2026-12-10", 10), 2, "days", cal)).toEqual(endOf("2026-12-14"));
  });
  it("counts a 3rd Saturday as a working day", () => {
    // Mon 14 + 5: 15,16,17,18,19(Sat, 3rd) -> Sat 19
    expect(computeDue(ist("2026-12-14", 10), 5, "days", cal)).toEqual(endOf("2026-12-19"));
  });
  it("skips a holiday, a 4th Saturday and a Sunday in one stretch", () => {
    // Mon 21 + 7: 22,23,24,(25 hol),(26 4th Sat),(27 Sun),28,29,30,31
    expect(computeDue(ist("2026-12-21", 10), 7, "days", cal)).toEqual(endOf("2026-12-31"));
  });
  it("submission on a holiday counts from the next working day", () => {
    expect(startDay(ist("2026-12-25", 9), cal)).toBe("2026-12-28");
  });
});

describe("pauses (Awaiting contractor)", () => {
  it("same-day pause and reply costs nothing", () => {
    expect(pausedAmount(ist("2026-12-08", 11), ist("2026-12-08", 16), "days", cal)).toBe(0);
  });
  it("counts working days paused", () => {
    expect(pausedAmount(ist("2026-12-08", 11), ist("2026-12-11", 15), "days", cal)).toBe(3);
  });
  it("does not count weekends or holidays while paused", () => {
    expect(pausedAmount(ist("2026-12-11", 11), ist("2026-12-14", 10), "days", cal)).toBe(1);
    expect(pausedAmount(ist("2026-12-24", 11), ist("2026-12-28", 10), "days", cal)).toBe(1);
  });
  it("moves the deadline forward by the paused working days", () => {
    const due = computeDue(ist("2026-12-07", 10), 7, "days", cal);
    expect(due).toEqual(endOf("2026-12-16"));
    const paused = pausedAmount(ist("2026-12-08", 11), ist("2026-12-11", 15), "days", cal);
    expect(extendDue(due, paused, "days", cal)).toEqual(endOf("2026-12-19"));
  });
  it("extends across a holiday", () => {
    expect(extendDue(endOf("2026-12-24"), 2, "days", cal)).toEqual(endOf("2026-12-29"));
  });
});

describe("hours mode (Variant B: 09:30–18:00)", () => {
  it("adds working minutes across days", () => {
    // Mon 17:00 + 17h: 1h Mon, 8.5h Tue, 7.5h Wed -> Wed 17:00
    expect(computeDue(ist("2026-12-07", 17), 2, "hours", cal)).toEqual(ist("2026-12-09", 17));
  });
  it("after 18:00 starts at 09:30 next working day", () => {
    expect(computeDue(ist("2026-12-07", 19), 2, "hours", cal)).toEqual(ist("2026-12-09", 18));
  });
  it("before 09:30 starts at 09:30 the same day", () => {
    expect(addWorkingMinutes(ist("2026-12-07", 7), 60, cal)).toEqual(ist("2026-12-07", 10, 30));
  });
  it("skips non-working days", () => {
    expect(addWorkingMinutes(ist("2026-12-11", 17), 120, cal)).toEqual(ist("2026-12-14", 10, 30));
  });
  it("measures paused working minutes", () => {
    expect(workingMinutesBetween(ist("2026-12-07", 17), ist("2026-12-08", 10, 30), cal)).toBe(120);
    expect(pausedAmount(ist("2026-12-11", 17), ist("2026-12-14", 10), "hours", cal)).toBe(90);
  });
  it("extends a deadline sitting on 18:00 into the next day", () => {
    expect(extendDue(ist("2026-12-09", 18), 60, "hours", cal)).toEqual(ist("2026-12-10", 10, 30));
  });
});

describe("ageing", () => {
  it("counts working days since submission", () => {
    expect(workingDaysBetween(ist("2026-12-07", 10), ist("2026-12-07", 17), cal)).toBe(0);
    expect(workingDaysBetween(ist("2026-12-07", 10), ist("2026-12-14", 10), cal)).toBe(5);
    expect(workingDaysBetween(ist("2026-12-07", 19), ist("2026-12-08", 10), cal)).toBe(0);
  });
  it("buckets", () => {
    expect(ageingBucket(0)).toBe("0–7");
    expect(ageingBucket(7)).toBe("0–7");
    expect(ageingBucket(8)).toBe("8–15");
    expect(ageingBucket(16)).toBe("16–30");
    expect(ageingBucket(31)).toBe("30+");
  });
});

// describeCronSpec puts a scheduler entry's spec into words ("0 3 * * *" is
// "every day at 03:00"), or returns null for a spec it can't describe.
//
// asynq's scheduler parses specs with robfig/cron: a "@every <duration>"
// interval, a descriptor such as "@daily", or five fields (minute, hour, day
// of month, month, day of week 0-6), optionally after "CRON_TZ=<zone> " or
// "TZ=<zone> ". Only the common shapes are described; anything else (lists,
// steps in the day fields, month or day names) returns null and the spec
// stands on its own.

const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const descriptors: Record<string, string> = {
  "@hourly": "every hour",
  "@daily": "every day at 00:00",
  "@midnight": "every day at 00:00",
  "@weekly": "every Sunday at 00:00",
  "@monthly": "on day 1 of every month at 00:00",
  "@yearly": "every January 1 at 00:00",
  "@annually": "every January 1 at 00:00",
};

// A plain number within [min, max], or null.
function plain(field: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(field)) return null;
  const n = Number(field);
  return n >= min && n <= max ? n : null;
}

// "*/N": every N units, or null.
function step(field: string): number | null {
  const m = /^\*\/(\d+)$/.exec(field);
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
}

function describeFields(fields: string[]): string | null {
  if (fields.length !== 5) return null;
  const [min, hour, dom, mon, dow] = fields;
  const anyDay = dom === "*" && mon === "*" && dow === "*";

  if (anyDay && hour === "*") {
    if (min === "*") return "every minute";
    const every = step(min);
    if (every !== null) return every === 1 ? "every minute" : `every ${every} minutes`;
    const m = plain(min, 0, 59);
    return m === null ? null : `every hour at minute ${m}`;
  }

  const m = plain(min, 0, 59);
  if (m === null) return null;
  const everyHours = step(hour);
  if (anyDay && everyHours !== null) {
    if (m !== 0) return null;
    return everyHours === 1 ? "every hour" : `every ${everyHours} hours`;
  }
  const h = plain(hour, 0, 23);
  if (h === null) return null;
  const at = `at ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

  if (anyDay) return `every day ${at}`;
  if (dom === "*" && mon === "*") {
    if (dow === "1-5") return `every weekday ${at}`;
    const d = plain(dow, 0, 6);
    return d === null ? null : `every ${weekdays[d]} ${at}`;
  }
  if (dow !== "*") return null;
  const day = plain(dom, 1, 31);
  if (day === null) return null;
  if (mon === "*") return `on day ${day} of every month ${at}`;
  const month = plain(mon, 1, 12);
  return month === null ? null : `every ${months[month - 1]} ${day} ${at}`;
}

export function describeCronSpec(spec: string): string | null {
  let s = spec.trim();
  let zone = "";
  const tz = /^(?:CRON_TZ|TZ)=(\S+)\s+/.exec(s);
  if (tz) {
    zone = tz[1];
    s = s.slice(tz[0].length);
  }
  let words: string | null;
  if (s.startsWith("@every ")) {
    words = `every ${s.slice("@every ".length).trim()}`;
  } else if (s.startsWith("@")) {
    words = descriptors[s] ?? null;
  } else {
    words = describeFields(s.split(/\s+/));
  }
  return words && zone ? `${words} (${zone})` : words;
}

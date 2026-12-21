/**
 * Indian Standard Time (IST, UTC+5:30) helper utilities
 * Guarantees consistent real-world time evaluation regardless of client device timezone or UTC server clocks.
 */

export interface ISTTimeInfo {
  dateStr: string;      // YYYY-MM-DD in IST
  time24: string;       // HH:mm in IST (24h)
  totalMinutes: number; // Minutes from midnight (0 - 1439)
}

/**
 * Returns current date and time strictly in Asia/Kolkata (IST).
 */
export function getNowIST(): ISTTimeInfo {
  const now = new Date();
  
  // Format YYYY-MM-DD in IST
  const dateStr = new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);

  // Format HH:mm (24h) in IST
  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit'
  });
  
  const timeParts = timeFormatter.formatToParts(now);
  const rawHour = parseInt(timeParts.find(p => p.type === 'hour')?.value || '0', 10);
  const hour = rawHour % 24;
  const minute = parseInt(timeParts.find(p => p.type === 'minute')?.value || '0', 10);
  const totalMinutes = hour * 60 + minute;
  const time24 = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return { dateStr, time24, totalMinutes };
}

/**
 * Parses a time string (e.g. "01:00 PM", "13:00", "9:00 PM", or a range like "10:00 AM - 01:00 PM")
 * into minutes from midnight.
 */
export function parseTimeToMinutes(rawStr: string): number {
  if (!rawStr || typeof rawStr !== 'string') return 1440; // Default to end of day if invalid

  // If a range is provided, take the end time
  const parts = rawStr.split(/[-–—]|to/i);
  const target = parts[parts.length - 1].trim();

  // Check 12-hour AM/PM format (e.g. "01:00 PM", "1:30 pm", "11:00 AM")
  const ampmMatch = target.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (ampmMatch) {
    let hour = parseInt(ampmMatch[1], 10);
    const minute = parseInt(ampmMatch[2] || '0', 10);
    const meridiem = ampmMatch[3].toLowerCase();

    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    return hour * 60 + minute;
  }

  // Check 24-hour format (e.g. "13:00", "09:30")
  const militaryMatch = target.match(/^(\d{1,2}):(\d{2})$/);
  if (militaryMatch) {
    const hour = parseInt(militaryMatch[1], 10);
    const minute = parseInt(militaryMatch[2], 10);
    return hour * 60 + minute;
  }

  // Check common session names
  const lower = target.toLowerCase();
  if (lower.includes('morn')) return 13 * 60; // 01:00 PM (780 mins)
  if (lower.includes('after')) return 17 * 60; // 05:00 PM (1020 mins)
  if (lower.includes('even')) return 21 * 60; // 09:00 PM (1260 mins)
  if (lower.includes('night')) return 23 * 60; // 11:00 PM (1380 mins)

  return 1440;
}

/**
 * Checks whether an OPD session has already expired in real-world Indian Standard Time.
 * 
 * @param sessionEndTimeOrRange E.g. "01:00 PM", "10:00 AM - 01:00 PM", or "Morning"
 * @param targetDateStr Target date in YYYY-MM-DD format. Defaults to today's IST date.
 * @returns boolean true if the session's scheduled end time has already elapsed.
 */
export function isSessionExpiredInIST(sessionEndTimeOrRange: string, targetDateStr?: string): boolean {
  const { dateStr: todayIST, totalMinutes: nowMinutesIST } = getNowIST();
  const dateToEvaluate = targetDateStr || todayIST;

  // Past calendar dates are always expired
  if (dateToEvaluate < todayIST) return true;

  // Future calendar dates are never expired
  if (dateToEvaluate > todayIST) return false;

  // For today: compare against session's end time in minutes
  const sessionEndMinutes = parseTimeToMinutes(sessionEndTimeOrRange);
  return nowMinutesIST >= sessionEndMinutes;
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata (IST) shifted by daysOffset (0 = today, -1 = yesterday, +1 = tomorrow).
 */
export function getISTDateOffset(daysOffset: number = 0): string {
  const target = new Date(Date.now() + daysOffset * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(target);
}

/**
 * Normalizes any token/appointment date string or Date into YYYY-MM-DD in Asia/Kolkata (IST).
 * Handles plain YYYY-MM-DD, ISO UTC timestamps (e.g. 2026-12-04T18:30:00.000Z), DD/MM/YYYY, and "Today"/"Tomorrow".
 */
export function normalizeDateToIST(rawDate?: unknown, fallbackDate: string = ''): string {
  if (rawDate === null || rawDate === undefined) return fallbackDate;
  const str = String(rawDate).trim();
  if (!str) return fallbackDate;

  const lower = str.toLowerCase();
  if (lower === 'today') return getISTDateOffset(0);
  if (lower === 'tomorrow') return getISTDateOffset(1);
  if (lower === 'yesterday') return getISTDateOffset(-1);

  // Plain YYYY-MM-DD calendar date — keep exact calendar day
  const plainMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (plainMatch) {
    return `${plainMatch[1]}-${plainMatch[2]}-${plainMatch[3]}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  // Full ISO timestamp with time/timezone (e.g. from Postgres DATE/TIMESTAMP serialization)
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(parsed);
  }

  const head = str.split('T')[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(head) ? head : fallbackDate;
}

/**
 * Formats YYYY-MM-DD into a compact IST label like "05 Dec".
 */
export function formatISTShortDate(dateStr: string): string {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateStr;
  const d = new Date(`${dateStr}T12:00:00+05:30`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
}

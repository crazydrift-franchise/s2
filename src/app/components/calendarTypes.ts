export type KanbanStatus = "todo" | "in-progress" | "done" | "paused" | "overdue" | "deleted";
export type TaskPriority = "standard" | "urgent" | "overdue";
export type AppView = "linear" | "kanban" | "crm" | "report" | "settings" | "blacklist" | "yclients";
export type ViewMode = "week" | "twoWeeks" | "month" | "quarter" | "year";

export interface Assignee {
  id: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  color: string;
  category: string;
  description: string;
  tags: string[];
  status: KanbanStatus;
  assignees?: Assignee[];
  clientId?: string;
  isCommunication?: boolean;
  priority?: TaskPriority;
  saleMade?: boolean;
  saleAssignee?: Assignee;
}

export const SOURCE_OPTIONS = [
  "сайт", "вк", "инстаграм", "телеграм", "друзья",
  "тик ток", "реклама", "рассылка", "неизвестно",
] as const;

export interface CrmContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  source?: string;
  notes?: string;
  createdAt: string;
  lastInteractionAt?: string;   // date of last completed touch/call
  tags?: string[];
  isBlacklisted?: boolean;
  blacklistReason?: string;
  blacklistedAt?: string;
  // YClients booking data
  yclientsBookings?: { serviceCategory?: string; serviceName?: string; date?: string; status?: string }[];
  hasYclientsBooking?: boolean;
  yclientsVisitCount?: number;
  // CallerAPI enrichment
  callerInfo?: {
    callerName?: string | null;
    provider?: string | null;
    photo?: string | null;
    spamScore?: number;
    enrichedAt?: string;
    raw?: unknown;
  };
}

export interface TouchTask {
  id: string;
  contactId: string;
  title: string;
  date: string;
  status: KanbanStatus;
  notes?: string;
  completedAt?: string;
}

export const TASK_COLORS = [
  "#3B82F6","#10B981","#F97316","#8B5CF6","#EC4899",
  "#06B6D4","#EF4444","#F59E0B","#84CC16","#6366F1",
];

export const ASSIGNEE_COLORS = [
  "#3B82F6","#10B981","#F97316","#8B5CF6",
  "#EC4899","#06B6D4","#EF4444","#F59E0B",
  "#84CC16","#6366F1","#14B8A6","#F43F5E",
];

export const KANBAN_COLUMNS: {
  id: KanbanStatus; label: string; color: string; bg: string; lightBg: string;
}[] = [
  { id: "todo", label: "К выполнению", color: "#64748B", bg: "#F1F5F9", lightBg: "#F8FAFC" },
  { id: "in-progress", label: "В процессе", color: "#3B82F6", bg: "#DBEAFE", lightBg: "#EFF6FF" },
  { id: "done", label: "Завершено", color: "#10B981", bg: "#D1FAE5", lightBg: "#ECFDF5" },
  { id: "paused", label: "На паузе", color: "#F97316", bg: "#FED7AA", lightBg: "#FFF7ED" },
  { id: "overdue", label: "Просрочено", color: "#DC2626", bg: "#FEE2E2", lightBg: "#FFF5F5" },
  { id: "deleted", label: "Удалённые", color: "#6B7280", bg: "#F3F4F6", lightBg: "#F9FAFB" },
];

export const VIEW_DAYS: Record<ViewMode, number> = {
  week: 7, twoWeeks: 14, month: 30, quarter: 90, year: 365,
};

export const DEFAULT_DAY_WIDTHS: Record<ViewMode, number> = {
  week: 82, twoWeeks: 58, month: 40, quarter: 22, year: 4,
};

export const DAY_WIDTHS = DEFAULT_DAY_WIDTHS;

export const RU_MONTHS = [
  "Январь","Февраль","Март","Апрель","Май","Июнь",
  "Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь",
];
export const RU_MONTHS_SHORT = [
  "янв","фев","мар","апр","май","июн",
  "июл","авг","сен","окт","ноя","дек",
];
export const RU_DAYS_SHORT = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
export const RU_DAYS_FULL = [
  "Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота",
];

export const DEFAULT_TOUCH_DAYS = [1, 7, 15, 30, 60, 120, 240, 380];

// Legacy - kept for backward compat
export const TOUCH_SCHEDULE_DAYS = [1,3,7,14,30,60,90,180,270,365,450,540,630,720];

export interface TouchSetting {
  day: number;
  enabled: boolean;
  message: string; // custom description template
}

export interface HolidaySetting {
  id: string;
  date: string;      // YYYY-MM-DD
  name: string;      // e.g. "Новый год"
  message: string;   // task description template
  enabled: boolean;
}

export interface AppSettings {
  touchSettings: TouchSetting[];
  holidays: HolidaySetting[];
  maxDailyCommTasks: number;  // max comm tasks per day (default 50), holidays are exempt
}

export function defaultTouchSettings(): TouchSetting[] {
  return DEFAULT_TOUCH_DAYS.map(day => ({
    day,
    enabled: true,
    message: "",
  }));
}

export function defaultHolidays(): HolidaySetting[] {
  return [
    { id: "h1", date: "01-01", name: "Новый год", message: "Поздравляем с Новым годом! {{name}}", enabled: true },
    { id: "h2", date: "02-23", name: "День защитника Отечества", message: "С праздником! {{name}}", enabled: true },
    { id: "h3", date: "03-08", name: "Международный женский день", message: "С 8 марта! {{name}}", enabled: true },
    { id: "h4", date: "05-09", name: "День Победы", message: "С Днём Победы! {{name}}", enabled: false },
  ];
}

// ── Smart touch task scheduler ──────────────────────────────────
// Distributes touch tasks respecting maxDailyCommTasks limit.
// Holiday tasks (isHoliday=true) are EXEMPT from the limit.
export interface ScheduledTask {
  contactId: string;
  touchIndex: number;   // 1-based index of touch in schedule
  day: number;          // original day offset from activeTouchDays
  isHoliday: boolean;
  message?: string;
}

export function scheduleTouchTasks(params: {
  contacts: { id: string; name: string; phone: string }[];
  activeTouchDays: TouchSetting[];
  existingCommTasksByDate: Record<string, number>; // date -> count of existing comm tasks
  maxPerDay: number;
  today: Date;
  holidays?: HolidaySetting[];
}): Array<{ contactId: string; date: string; touchIndex: number; day: number; isHoliday: boolean; message?: string }> {
  const { contacts, activeTouchDays, existingCommTasksByDate, maxPerDay, today, holidays = [] } = params;
  
  function dateToStr(d: Date) {
    return d.toISOString().slice(0, 10);
  }
  function addDaysToDate(d: Date, n: number): Date {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  }
  function isHolidayDate(dateStr: string): boolean {
    const mmdd = dateStr.slice(5); // MM-DD
    return holidays.some(h => h.enabled && h.date === mmdd);
  }

  // Day load tracker: date -> count of comm tasks being scheduled NOW
  const pendingLoad: Record<string, number> = {};
  const getLoad = (date: string) => (existingCommTasksByDate[date] || 0) + (pendingLoad[date] || 0);
  const addLoad = (date: string) => { pendingLoad[date] = (pendingLoad[date] || 0) + 1; };

  const result: Array<{ contactId: string; date: string; touchIndex: number; day: number; isHoliday: boolean; message?: string }> = [];

  // Process each contact
  for (const contact of contacts) {
    activeTouchDays.forEach((setting, idx) => {
      const isHol = false; // regular touch task
      const desiredDate = dateToStr(addDaysToDate(today, setting.day));
      
      // Find first available date from desiredDate onwards
      let targetDate = desiredDate;
      let offset = 0;
      while (!isHolidayDate(targetDate) && getLoad(targetDate) >= maxPerDay) {
        offset++;
        targetDate = dateToStr(addDaysToDate(addDaysToDate(today, setting.day), offset));
        if (offset > 365) break; // safety
      }
      
      addLoad(targetDate);
      result.push({ contactId: contact.id, date: targetDate, touchIndex: idx + 1, day: setting.day, isHoliday: false, message: setting.message || undefined });
    });
  }

  return result;
}

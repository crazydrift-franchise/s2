import { useState, useMemo, useCallback, useEffect, useRef, memo } from "react";
import {
  format, addDays, subDays, startOfWeek, differenceInDays,
  parseISO, isBefore, isAfter, isSameDay, isWeekend,
  getMonth, startOfYear,
} from "date-fns";
import {
  ChevronLeft, ChevronRight, Plus, Trash2, Edit2, X,
  Calendar, BarChart2, Columns, Download, Search, Tag,
  Users, GripVertical, PanelLeftOpen, PanelLeftClose,
  Database, Save, RotateCcw, ChevronDown, UserPlus,
  CheckCircle2, Loader2, AlertCircle, Copy, ClipboardPaste, FileBarChart2, Cog, Filter, Check, MessageCircle, ShieldBan,
  Zap, DollarSign, AlertOctagon, Link2,
  CheckSquare, ArrowRightLeft} from "lucide-react";
import { KanbanBoard } from "./KanbanBoard";
import { CrmView } from "./CrmView";
import { ReportView } from "./ReportView";
import { SettingsView } from "./SettingsView";
import { BlacklistView } from "./BlacklistView";
import { YClientsView } from "./YClientsView";
import {
  Task, KanbanStatus, AppView, ViewMode, TASK_COLORS, ASSIGNEE_COLORS,
  KANBAN_COLUMNS, VIEW_DAYS, DEFAULT_DAY_WIDTHS, RU_MONTHS, RU_MONTHS_SHORT, scheduleTouchTasks,
  RU_DAYS_SHORT, RU_DAYS_FULL, Assignee, CrmContact, TouchTask,
  TouchSetting, HolidaySetting, defaultTouchSettings, defaultHolidays, TaskPriority,
} from "./calendarTypes";
import { apiLoad, apiSave, downloadBackup, restoreFromFile } from "../api";

// ================================================================
// HELPERS
// ================================================================
function dateToStr(date: Date): string { return format(date, "yyyy-MM-dd"); }
function strToDate(str: string): Date { return parseISO(str); }
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function pluralizeDays(n: number): string {
  if (n === 1) return "1 день";
  if (n >= 2 && n <= 4) return `${n} дня`;
  return `${n} дней`;
}
function getLoadStyle(count: number): { bg: string; fg: string } {
  if (count === 0) return { bg: "#F9FAFB", fg: "#D1D5DB" };
  if (count === 1) return { bg: "#DCFCE7", fg: "#16A34A" };
  if (count === 2) return { bg: "#FEF9C3", fg: "#CA8A04" };
  return { bg: "#FEE2E2", fg: "#DC2626" };
}

// ================================================================
// SAVE STATUS INDICATOR
// ================================================================
type SaveStatus = "idle" | "saving" | "saved" | "error";

function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === "idle") return null;
  return (
    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
      status === "saving" ? "bg-blue-50 text-blue-600" :
      status === "saved"  ? "bg-green-50 text-green-600" :
                            "bg-red-50 text-red-600"
    }`}>
      {status === "saving" && <Loader2 className="w-3 h-3 animate-spin" />}
      {status === "saved"  && <CheckCircle2 className="w-3 h-3" />}
      {status === "error"  && <AlertCircle className="w-3 h-3" />}
      {status === "saving" ? "Сохранение..." :
       status === "saved"  ? "Сохранено" :
                             "Ошибка сохранения"}
    </div>
  );
}

// ================================================================
// SAMPLE DATA
// ================================================================
function createSampleTasks(): Task[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = (days: number) => dateToStr(addDays(today, days));
  return [
    { id: "1", title: "Редизайн веб-сайта", startDate: d(-3), endDate: d(10), color: "#3B82F6", category: "Разработка", description: "Полный редизайн корпоративного сайта", tags: ["фронтенд", "дизайн"], status: "in-progress", assignees: [{ id: "a1", name: "Анна", color: "#3B82F6" }] },
    { id: "2", title: "Маркетинговая кампания", startDate: d(2), endDate: d(18), color: "#10B981", category: "Маркетинг", description: "Запуск весенней рекламной кампании", tags: ["реклама", "соцсети"], status: "todo", assignees: [] },
    { id: "3", title: "Запуск продукта v2.0", startDate: d(14), endDate: d(22), color: "#F97316", category: "Продукт", description: "Официальный запуск новой версии", tags: ["релиз"], status: "todo", assignees: [] },
    { id: "4", title: "Обучение команды", startDate: d(3), endDate: d(7), color: "#8B5CF6", category: "HR", description: "Тренинг по новым инструментам", tags: ["обучение"], status: "in-progress", assignees: [{ id: "a2", name: "Иван", color: "#8B5CF6" }] },
    { id: "5", title: "Анализ бюджета", startDate: d(19), endDate: d(26), color: "#EC4899", category: "Финансы", description: "Квартальный анализ бюджета", tags: ["финансы"], status: "todo", assignees: [] },
    { id: "6", title: "Аудит безопасности", startDate: d(5), endDate: d(13), color: "#EF4444", category: "IT", description: "Плановая проверка безопасности", tags: ["безопасность"], status: "in-progress", assignees: [] },
    { id: "7", title: "Разработка API", startDate: d(-1), endDate: d(15), color: "#06B6D4", category: "Разработка", description: "Разработка REST API", tags: ["бэкенд", "api"], status: "in-progress", assignees: [] },
    { id: "8", title: "Исследование рынка", startDate: d(-10), endDate: d(-2), color: "#84CC16", category: "Маркетинг", description: "Анализ конкурентов", tags: ["аналитика"], status: "done", assignees: [] },
  ];
}

// ================================================================
// TAG INPUT
// ================================================================
function TagInput({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [input, setInput] = useState("");
  const addTag = (value: string) => {
    const trimmed = value.trim().replace(/,/g, "").toLowerCase().replace(/\s+/g, "-");
    if (trimmed && !tags.includes(trimmed) && tags.length < 8) onChange([...tags, trimmed]);
    setInput("");
  };
  return (
    <div className="flex flex-wrap gap-1.5 p-2.5 border border-gray-200 rounded-xl bg-gray-50/70 min-h-[42px] focus-within:border-blue-400 focus-within:bg-white transition-all cursor-text"
      onClick={e => (e.currentTarget.querySelector("input") as HTMLInputElement)?.focus()}>
      {tags.map(tag => (
        <span key={tag} className="flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full" style={{ fontSize: "12px" }}>
          #{tag}
          <button type="button" onClick={e => { e.stopPropagation(); onChange(tags.filter(t => t !== tag)); }} className="hover:text-blue-900">
            <X className="w-2.5 h-2.5" />
          </button>
        </span>
      ))}
      <input value={input} onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(input); } else if (e.key === "Backspace" && !input && tags.length > 0) onChange(tags.slice(0, -1)); }}
        onBlur={() => { if (input.trim()) addTag(input); }}
        placeholder={tags.length === 0 ? "Добавьте тег, нажмите Enter..." : ""}
        className="flex-1 min-w-[120px] outline-none bg-transparent text-sm" style={{ fontSize: "13px" }} />
    </div>
  );
}

// ================================================================
// ASSIGNEE PICKER
// ================================================================
function AssigneePicker({ assignees, onChange, maxOne }: { assignees: Assignee[]; onChange: (a: Assignee[]) => void; maxOne?: boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const addAssignee = () => {
    const n = name.trim();
    if (!n) return;
    if (assignees.find(a => a.name.toLowerCase() === n.toLowerCase())) { setName(""); return; }
    const color = ASSIGNEE_COLORS[assignees.length % ASSIGNEE_COLORS.length];
    const newList = maxOne ? [{ id: genId(), name: n, color }] : [...assignees, { id: genId(), name: n, color }];
    onChange(newList);
    setName("");
  };

  return (
    <div className="relative">
      <label className="block text-sm text-gray-600 mb-1.5 font-medium flex items-center gap-1.5">
        <UserPlus className="w-3.5 h-3.5" />Ответственные
      </label>
      <div className="flex flex-wrap gap-1.5 p-2.5 border border-gray-200 rounded-xl bg-gray-50/70 min-h-[42px] focus-within:border-blue-400 focus-within:bg-white transition-all">
        {assignees.map(a => (
          <span key={a.id} className="flex items-center gap-1 px-2 py-0.5 rounded-full text-white text-xs font-medium" style={{ backgroundColor: a.color }}>
            {a.name}
            <button onClick={() => onChange(assignees.filter(x => x.id !== a.id))}><X className="w-2.5 h-2.5" /></button>
          </span>
        ))}
        <div className="flex items-center gap-1 flex-1 min-w-[140px]">
          <input value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addAssignee(); } }}
            placeholder="Имя ответственного..."
            className="flex-1 outline-none bg-transparent text-sm" style={{ fontSize: "13px" }} />
          {name.trim() && (
            <button onClick={addAssignee} className="text-xs px-2 py-0.5 bg-blue-500 text-white rounded-lg hover:bg-blue-600">+</button>
          )}
        </div>
      </div>
      <p className="text-xs text-gray-400 mt-1">Введите имя и нажмите Enter или «+»</p>
    </div>
  );
}

// ================================================================
// TASK MODAL
// ================================================================
interface TaskModalProps {
  task: Task | null;
  defaultStatus?: KanbanStatus;
  onSave: (data: Omit<Task, "id">) => void;
  onClose: () => void;
}

function TaskModal({ task, defaultStatus = "todo", onSave, onClose }: TaskModalProps) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [startDate, setStartDate] = useState(task?.startDate ?? dateToStr(new Date()));
  const [endDate, setEndDate] = useState(task?.endDate ?? dateToStr(addDays(new Date(), 5)));
  const [color, setColor] = useState(task?.color ?? TASK_COLORS[0]);
  const [category, setCategory] = useState(task?.category ?? "");
  const [tags, setTags] = useState<string[]>(task?.tags ?? []);
  const [status, setStatus] = useState<KanbanStatus>(task?.status ?? defaultStatus);
  const [assignees, setAssignees] = useState<Assignee[]>(task?.assignees ?? []);
  const [isCommunication, setIsCommunication] = useState(task?.isCommunication ?? false);
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? "standard");
  const [saleMade, setSaleMade] = useState(task?.saleMade ?? false);
  const [saleAssignee, setSaleAssignee] = useState<Assignee | null>(task?.saleAssignee ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Введите название задачи";
    if (!startDate) e.startDate = "Выберите дату начала";
    if (!endDate) e.endDate = "Выберите дату окончания";
    if (startDate && endDate && startDate > endDate) e.endDate = "Дата окончания должна быть позже даты начала";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    onSave({ title: title.trim(), description, startDate, endDate, color, category, tags, status, assignees, isCommunication, priority, saleMade: isCommunication ? saleMade : undefined, saleAssignee: isCommunication && saleMade ? saleAssignee ?? undefined : undefined });
  };

  const duration = startDate && endDate && startDate <= endDate
    ? differenceInDays(strToDate(endDate), strToDate(startDate)) + 1 : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + "22" }}>
              <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: color }} />
            </div>
            <h2 className="text-gray-900 text-base font-semibold">{task ? "Редактировать задачу" : "Новая задача"}</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-6 py-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div>
            <label className="block text-sm text-gray-600 mb-1.5 font-medium">Название *</label>
            <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Введите название задачи..." autoFocus
              className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all ${errors.title ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50/70 focus:border-blue-400 focus:bg-white"}`} />
            {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-gray-600 mb-1.5 font-medium">Начало *</label>
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all ${errors.startDate ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50/70 focus:border-blue-400 focus:bg-white"}`} />
              {errors.startDate && <p className="text-red-500 text-xs mt-1">{errors.startDate}</p>}
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1.5 font-medium">Окончание *</label>
              <input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all ${errors.endDate ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50/70 focus:border-blue-400 focus:bg-white"}`} />
              {errors.endDate && <p className="text-red-500 text-xs mt-1">{errors.endDate}</p>}
            </div>
          </div>

          {duration > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 rounded-xl">
              <BarChart2 className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
              <span className="text-xs text-blue-600 font-medium">Продолжительность: {pluralizeDays(duration)}</span>
            </div>
          )}

          {/* Assignees */}
          <AssigneePicker assignees={assignees} onChange={setAssignees} />

          {/* Status */}
          <div>
            <label className="block text-sm text-gray-600 mb-2 font-medium">Статус</label>
            <div className="grid grid-cols-2 gap-2">
              {KANBAN_COLUMNS.map(col => (
                <button key={col.id} type="button" onClick={() => setStatus(col.id)}
                  className="py-2 px-3 rounded-xl text-xs transition-all flex items-center gap-2"
                  style={status === col.id ? { backgroundColor: col.color, color: "white", fontWeight: 600 } : { backgroundColor: col.bg, color: col.color, fontWeight: 500 }}>
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: status === col.id ? "rgba(255,255,255,0.7)" : col.color }} />
                  {col.label}
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-sm text-gray-600 mb-1.5 font-medium">Категория</label>
            <input type="text" value={category} onChange={e => setCategory(e.target.value)} placeholder="Разработка, Маркетинг, HR..."
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50/70 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all" />
          </div>

          {/* Tags */}
          <div>
            <label className="block text-sm text-gray-600 mb-1.5 font-medium flex items-center gap-1.5"><Tag className="w-3.5 h-3.5" />Теги</label>
            <TagInput tags={tags} onChange={setTags} />
            <p className="text-xs text-gray-400 mt-1">Введите тег и нажмите Enter или запятую</p>
          </div>

          {/* Priority */}
          <div>
            <label className="block text-sm text-gray-600 mb-2 font-medium">Приоритет</label>
            <div className="flex gap-2">
              {([
                ["standard", "Стандарт", "#64748B", "📋"],
                ["urgent", "Срочно", "#F97316", "⚡"],
                ["overdue", "Просрочена", "#DC2626", "🔴"],
              ] as [TaskPriority, string, string, string][]).map(([val, label, clr, icon]) => (
                <button key={val} type="button" onClick={() => setPriority(val)}
                  className="flex-1 py-2 px-2 rounded-xl text-xs font-medium border-2 transition-all flex items-center justify-center gap-1"
                  style={priority === val
                    ? { borderColor: clr, backgroundColor: clr + "18", color: clr }
                    : { borderColor: "#E5E7EB", backgroundColor: "#F9FAFB", color: "#9CA3AF" }}>
                  <span>{icon}</span>{label}
                </button>
              ))}
            </div>
          </div>

          {/* Communication checkbox */}
          <button
            type="button"
            onClick={() => setIsCommunication(p => !p)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
              isCommunication
                ? "border-blue-400 bg-blue-50"
                : "border-gray-200 bg-gray-50/70 hover:border-gray-300"
            }`}
          >
            <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border-2 transition-all ${
              isCommunication ? "bg-blue-500 border-blue-500 text-white" : "border-gray-300 bg-white"
            }`}>
              {isCommunication && <Check className="w-3 h-3" />}
            </div>
            <div className="text-left">
              <p className={`text-sm font-medium ${isCommunication ? "text-blue-700" : "text-gray-700"}`}>
                Коммуникация
              </p>
              <p className="text-xs text-gray-400">Задача относится к общению с клиентом</p>
            </div>
            {isCommunication && (
              <span className="ml-auto text-xs px-2 py-0.5 bg-blue-500 text-white rounded-full font-medium">✓ активно</span>
            )}
          </button>

          {/* Sale made (only for communication tasks) */}
          {isCommunication && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setSaleMade(p => !p)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
                  saleMade ? "border-green-400 bg-green-50" : "border-gray-200 bg-gray-50/70 hover:border-gray-300"
                }`}
              >
                <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border-2 transition-all ${
                  saleMade ? "bg-green-500 border-green-500 text-white" : "border-gray-300 bg-white"
                }`}>
                  {saleMade && <Check className="w-3 h-3" />}
                </div>
                <div className="text-left flex-1">
                  <p className={`text-sm font-medium ${saleMade ? "text-green-700" : "text-gray-700"}`}>
                    💰 Совершена продажа
                  </p>
                  <p className="text-xs text-gray-400">Отметить успешную сделку</p>
                </div>
                {saleMade && <span className="text-xs px-2 py-0.5 bg-green-500 text-white rounded-full font-medium">✓</span>}
              </button>
              {saleMade && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5 font-medium">Ответственный за продажу</label>
                  <AssigneePicker
                    assignees={saleAssignee ? [saleAssignee] : []}
                    onChange={(list) => setSaleAssignee(list[list.length - 1] ?? null)}
                    maxOne
                  />
                </div>
              )}
            </div>
          )}

          {/* Color */}
          <div>
            <label className="block text-sm text-gray-600 mb-2 font-medium">Цвет полосы</label>
            <div className="flex gap-2 flex-wrap">
              {TASK_COLORS.map(c => (
                <button key={c} type="button" onClick={() => setColor(c)}
                  className="w-8 h-8 rounded-full transition-all hover:scale-110 focus:outline-none"
                  style={{ backgroundColor: c, boxShadow: color === c ? `0 0 0 3px white, 0 0 0 5px ${c}` : "none", transform: color === c ? "scale(1.15)" : undefined }} />
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm text-gray-600 mb-1.5 font-medium">Описание</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Краткое описание задачи..." rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50/70 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all resize-none" />
          </div>
        </div>

        <div className="flex gap-3 px-6 py-4 bg-gray-50/70 border-t border-gray-100">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-white transition-all">Отмена</button>
          <button onClick={handleSubmit} className="flex-1 px-4 py-2.5 rounded-xl text-sm text-white transition-all hover:brightness-105 active:scale-95 shadow-sm"
            style={{ backgroundColor: color, fontWeight: 500 }}>
            {task ? "Сохранить" : "Добавить задачу"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ================================================================
// ================================================================
// MEMOIZED PERFORMANCE COMPONENTS
// ================================================================

// Grid background — rendered ONCE per view, not per task row
const CalendarGridBackground = memo(function CalendarGridBackground({
  dates, dayWidth, today
}: { dates: Date[]; dayWidth: number; today: Date }) {
  return (
    <>
      {dates.map((date, i) => {
        const isToday = isSameDay(date, today);
        const isWknd = isWeekend(date);
        return (
          <div key={i} className="absolute top-0 bottom-0 border-r border-gray-100"
            style={{
              left: i * dayWidth,
              width: dayWidth,
              backgroundColor: isToday ? "rgba(59,130,246,0.04)" : isWknd ? "rgba(0,0,0,0.012)" : "transparent"
            }}
          />
        );
      })}
    </>
  );
});

// Single task bar — memoized, only re-renders when this task changes
const TaskBarRow = memo(function TaskBarRow({
  task, barProps, isDragging, isSelected, selectMode,
  dayWidth, dates, today,
  onMouseDown, onMouseEnter, onMouseMove, onMouseLeave,
  onClick, onToggleSelect, onCopy, onCopyLink,
}: {
  task: Task;
  barProps: { left: number; width: number; isClippedLeft: boolean; isClippedRight: boolean } | null;
  isDragging: boolean;
  isSelected: boolean;
  selectMode: boolean;
  dayWidth: number;
  dates: Date[];
  today: Date;
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseEnter: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
  onClick: () => void;
  onToggleSelect: () => void;
  onCopy: () => void;
  onCopyLink: () => void;
}) {
  const col = KANBAN_COLUMNS.find(c => c.id === task.status);
  const totalWidth = dates.length * dayWidth;
  return (
    <div
      className={`flex border-b border-gray-100 group transition-colors hover:bg-white/80 ${isSelected ? "bg-violet-50" : ""}`}
      style={{ height: "46px" }}
      onClick={selectMode ? onToggleSelect : undefined}
    >
      {selectMode && (
        <div className="flex-shrink-0 flex items-center justify-center w-8 border-r border-gray-100 cursor-pointer">
          <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${isSelected ? "bg-violet-500 border-violet-500" : "border-gray-300"}`}>
            {isSelected && <span className="text-white text-xs leading-none">✓</span>}
          </div>
        </div>
      )}
      <div className="relative flex-shrink-0" style={{ width: totalWidth, height: "46px" }}>
        {barProps && (
          <div
            className={`absolute flex items-center transition-all ${isDragging ? "cursor-grabbing opacity-75" : "cursor-grab hover:brightness-110"}`}
            style={{
              top: "8px", bottom: "8px", left: barProps.left, width: barProps.width,
              backgroundColor: task.color,
              borderRadius: barProps.isClippedLeft && barProps.isClippedRight ? "0" : barProps.isClippedLeft ? "0 6px 6px 0" : barProps.isClippedRight ? "6px 0 0 6px" : "6px",
              opacity: isDragging ? 0.75 : 0.88,
              boxShadow: isDragging ? `0 4px 12px ${task.color}66` : `0 1px 3px ${task.color}44`,
              zIndex: isDragging ? 10 : 1,
            }}
            onMouseDown={onMouseDown}
            onMouseEnter={onMouseEnter}
            onMouseMove={onMouseMove}
            onMouseLeave={onMouseLeave}
            onClick={onClick}
          >
            {barProps.isClippedLeft && <div className="absolute left-0 top-0 bottom-0 w-1 rounded-r" style={{ backgroundColor: "rgba(0,0,0,0.2)" }} />}
            {barProps.width > 36 && (
              <span className="text-white truncate px-2 flex items-center gap-1" style={{ fontSize: "11px", fontWeight: 500, textShadow: "0 1px 2px rgba(0,0,0,0.2)" }}>
                {task.priority === "urgent" && "⚡"}
                {(task.priority === "overdue" || task.status === "overdue") && "🔴"}
                {task.saleMade && "💰"}
                {task.title}
                {(task.assignees ?? []).length > 0 && ` · ${task.assignees!.map(a => a.name.split(" ")[0]).join(", ")}`}
              </span>
            )}
            {barProps.width > 48 && (
              <div className="absolute right-1 top-1/2 -translate-y-1/2 flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <button className="w-5 h-5 rounded flex items-center justify-center"
                  style={{ backgroundColor: "rgba(255,255,255,0.25)", backdropFilter: "blur(2px)" }}
                  title="Копировать задачу"
                  onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onCopy(); }}>
                  <Copy className="w-2.5 h-2.5 text-white" />
                </button>
                <button className="w-5 h-5 rounded flex items-center justify-center"
                  style={{ backgroundColor: "rgba(255,255,255,0.25)", backdropFilter: "blur(2px)" }}
                  title="Скопировать ссылку"
                  onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onCopyLink(); }}>
                  <Link2 className="w-2.5 h-2.5 text-white" />
                </button>
              </div>
            )}
            {barProps.isClippedRight && <div className="absolute right-0 top-0 bottom-0 w-1 rounded-l" style={{ backgroundColor: "rgba(0,0,0,0.2)" }} />}
          </div>
        )}
      </div>
    </div>
  );
});

// EXPORT MODAL
// ================================================================
function ExportModal({ tasks, onClose }: { tasks: Task[]; onClose: () => void }) {
  const [startDate, setStartDate] = useState(dateToStr(subDays(new Date(), 30)));
  const [endDate, setEndDate] = useState(dateToStr(addDays(new Date(), 30)));

  const filteredTasks = useMemo(
    () => tasks.filter(t => t.startDate <= endDate && t.endDate >= startDate),
    [tasks, startDate, endDate]
  );

  const handleExport = () => {
    const statusLabels: Record<KanbanStatus, string> = { todo: "К выполнению", "in-progress": "В процессе", done: "Завершено", paused: "На паузе" };
    const headers = ["Название", "Ответственные", "Категория", "Теги", "Статус", "Дата начала", "Дата окончания", "Длительность", "Описание"];
    const rows = filteredTasks.map(t => [
      t.title,
      (t.assignees ?? []).map(a => a.name).join("; "),
      t.category,
      t.tags.join("; "),
      statusLabels[t.status],
      t.startDate, t.endDate,
      pluralizeDays(differenceInDays(strToDate(t.endDate), strToDate(t.startDate)) + 1),
      t.description,
    ]);
    const csv = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `tasks_${startDate}_${endDate}.csv`;
    document.body.appendChild(link); link.click();
    document.body.removeChild(link); URL.revokeObjectURL(url);
    onClose();
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center"><Download className="w-4 h-4 text-green-600" /></div>
            <h2 className="text-gray-900 text-base font-semibold">Выгрузка задач в CSV</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-gray-500">Выберите период для выгрузки. Будут экспортированы все задачи, пересекающиеся с указанным диапазоном.</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-gray-600 mb-1.5 font-medium">С даты</label>
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50/70 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all" />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1.5 font-medium">По дату</label>
              <input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50/70 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all" />
            </div>
          </div>
          <div className={`px-4 py-3 rounded-xl flex items-center gap-3 ${filteredTasks.length > 0 ? "bg-green-50" : "bg-gray-50"}`}>
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: filteredTasks.length > 0 ? "#D1FAE5" : "#F3F4F6" }}>
              <span className="text-sm font-bold" style={{ color: filteredTasks.length > 0 ? "#059669" : "#9CA3AF" }}>{filteredTasks.length}</span>
            </div>
            <p className="text-sm font-medium" style={{ color: filteredTasks.length > 0 ? "#065F46" : "#6B7280" }}>
              {filteredTasks.length === 0 ? "Нет задач за выбранный период" : `${filteredTasks.length} задач будет выгружено`}
            </p>
          </div>
        </div>
        <div className="flex gap-3 px-6 py-4 bg-gray-50/70 border-t border-gray-100">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-white transition-all">Отмена</button>
          <button onClick={handleExport} disabled={filteredTasks.length === 0}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm text-white font-medium transition-all hover:brightness-105 active:scale-95 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            style={{ backgroundColor: "#10B981" }}>
            <Download className="w-4 h-4" /> Скачать CSV
          </button>
        </div>
      </div>
    </div>
  );
}

// ================================================================
// SIDEBAR TASK LIST
// ================================================================
function SidebarTaskList({
  tasks, expanded, onToggle, onEdit, onDelete, onCopy, copiedTaskId
}: {
  tasks: Task[]; expanded: boolean;
  onToggle: () => void; onEdit: (t: Task) => void; onDelete: (id: string) => void;
  onCopy: (t: Task) => void; copiedTaskId: string | null;
}) {
  const sorted = [...tasks].sort((a, b) => a.startDate.localeCompare(b.startDate));

  return (
    <div
      className="bg-white border-r border-gray-200 flex flex-col flex-shrink-0 transition-all duration-300 overflow-hidden"
      style={{ width: expanded ? "100vw" : "25vw", minWidth: expanded ? "100vw" : "220px", maxWidth: expanded ? "100vw" : "420px", position: expanded ? "absolute" : "relative", zIndex: expanded ? 20 : "auto", top: 0, left: 0, bottom: 0, height: expanded ? "100%" : "auto", overflow: expanded ? "hidden" : undefined }}
    >
      {/* Sidebar header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100 flex-shrink-0">
        <span className="text-xs text-gray-500 font-semibold uppercase tracking-wide">Задачи ({tasks.length})</span>
        <button
          onClick={onToggle}
          title={expanded ? "Свернуть список" : "Развернуть на весь экран"}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
            expanded
              ? "bg-red-500 text-white hover:bg-red-600 shadow-lg"
              : "text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          }`}
        >
          {expanded ? (
            <><X className="w-3.5 h-3.5" /><span>Закрыть</span></>
          ) : (
            <PanelLeftOpen className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Task list */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="px-3 py-8 text-center text-gray-400 text-xs">Нет задач</div>
        ) : (
          sorted.map(task => {
            const col = KANBAN_COLUMNS.find(c => c.id === task.status);
            const start = strToDate(task.startDate);
            const end = strToDate(task.endDate);
            const duration = differenceInDays(end, start) + 1;
            const todayDate = new Date(); todayDate.setHours(0,0,0,0);
            const isOverdue = end < todayDate && task.status !== "done";
            return (
              <div key={task.id} className="px-3 py-3 border-b border-gray-100 hover:bg-gray-50/80 transition-colors group">
                {/* Title + actions */}
                <div className="flex items-start gap-2 mb-2">
                  <div className="w-3 h-3 rounded-full flex-shrink-0 mt-0.5" style={{ backgroundColor: task.color }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800 font-semibold leading-tight">{task.title}</p>
                  </div>
                  <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                    <button onClick={() => onCopy(task)} title="Копировать" className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${copiedTaskId === task.id ? "text-blue-500 bg-blue-50" : "text-gray-400 hover:text-blue-500"}`}><Copy className="w-3 h-3" /></button>
                    <button onClick={() => onEdit(task)} className="w-5 h-5 rounded flex items-center justify-center text-gray-400 hover:text-blue-500"><Edit2 className="w-3 h-3" /></button>
                    <button onClick={() => onDelete(task.id)} className="w-5 h-5 rounded flex items-center justify-center text-gray-400 hover:text-red-500"><Trash2 className="w-3 h-3" /></button>
                  </div>
                </div>

                {/* Category */}
                {task.category && (
                  <p className="text-gray-500 mb-1.5 ml-5" style={{ fontSize: "11px" }}>📁 {task.category}</p>
                )}

                {/* Dates + duration */}
                <p className={`ml-5 mb-1.5 flex items-center gap-1 ${isOverdue ? "text-red-400" : "text-gray-400"}`} style={{ fontSize: "11px" }}>
                  📅 {format(start, "dd.MM.yyyy")} → {format(end, "dd.MM.yyyy")} · {pluralizeDays(duration)}
                  {isOverdue && <span className="text-red-400 font-semibold">⚠ просрочено</span>}
                </p>

                {/* Status badge */}
                <div className="ml-5 mb-1.5">
                  <span className="inline-block px-2 py-0.5 rounded-full text-white font-medium" style={{ backgroundColor: col?.color, fontSize: "10px" }}>{col?.label}</span>
                </div>

                {/* Assignees */}
                {task.assignees && task.assignees.length > 0 && (
                  <div className="ml-5 flex flex-wrap gap-1 mb-1.5">
                    {task.assignees.map(a => (
                      <span key={a.id} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-white font-medium" style={{ backgroundColor: a.color, fontSize: "10px" }}>
                        👤 {a.name}
                      </span>
                    ))}
                  </div>
                )}

                {/* Tags */}
                {task.tags.length > 0 && (
                  <div className="ml-5 flex flex-wrap gap-1 mb-1.5">
                    {task.tags.map(tag => (
                      <span key={tag} className="px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: task.color + "18", color: task.color, fontSize: "10px" }}>#{tag}</span>
                    ))}
                  </div>
                )}

                {/* Description */}
                {task.description && (
                  <p className="ml-5 text-gray-400 leading-relaxed" style={{ fontSize: "11px" }}>{task.description}</p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ================================================================
// TODAY PANEL — dropdown showing all tasks sorted by date
// ================================================================
function TodayPanel({
  tasks, today, onEdit, onClose
}: {
  tasks: Task[]; today: Date;
  onEdit: (t: Task) => void; onClose: () => void;
}) {
  const sorted = [...tasks].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const todayStr = format(today, "yyyy-MM-dd");

  const groups: { label: string; color: string; items: Task[] }[] = [
    {
      label: "Активны сегодня",
      color: "#3B82F6",
      items: sorted.filter(t => t.startDate <= todayStr && t.endDate >= todayStr && t.status !== "done"),
    },
    {
      label: "Просрочены",
      color: "#EF4444",
      items: sorted.filter(t => t.endDate < todayStr && t.status !== "done"),
    },
    {
      label: "Предстоящие",
      color: "#10B981",
      items: sorted.filter(t => t.startDate > todayStr).slice(0, 20),
    },
    {
      label: "Завершены",
      color: "#9CA3AF",
      items: sorted.filter(t => t.status === "done").slice(0, 10),
    },
  ].filter(g => g.items.length > 0);

  return (
    <div className="absolute left-0 right-0 top-full z-50 bg-white border-b border-gray-200 shadow-xl"
      style={{ maxHeight: "60vh", overflowY: "auto" }}>
      {/* Panel header */}
      <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between z-10">
        <div>
          <span className="font-semibold text-gray-800 text-sm">
            {format(today, "d")} {RU_MONTHS[today.getMonth()]} {format(today, "yyyy")}
          </span>
          <span className="ml-2 text-xs text-gray-400">{tasks.length} задач всего</span>
        </div>
        <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Groups */}
      {groups.length === 0 ? (
        <div className="px-5 py-10 text-center text-gray-400 text-sm">Нет задач</div>
      ) : (
        <div className="divide-y divide-gray-50">
          {groups.map(group => (
            <div key={group.label}>
              <div className="px-5 py-2 bg-gray-50 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: group.color }} />
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{group.label}</span>
                <span className="text-xs text-gray-400">({group.items.length})</span>
              </div>
              {group.items.map(task => {
                const col = KANBAN_COLUMNS.find(c => c.id === task.status);
                const start = parseISO(task.startDate);
                const end = parseISO(task.endDate);
                const dur = differenceInDays(end, start) + 1;
                return (
                  <button
                    key={task.id}
                    onClick={() => { onEdit(task); onClose(); }}
                    className="w-full flex items-start gap-3 px-5 py-3 hover:bg-gray-50 transition-colors text-left group"
                  >
                    <div className="w-3 h-3 rounded-full flex-shrink-0 mt-1" style={{ backgroundColor: task.color }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800 font-medium truncate group-hover:text-blue-600 transition-colors">{task.title}</p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-xs text-gray-400">
                          {format(start, "d")} {RU_MONTHS_SHORT[start.getMonth()]}
                          {dur > 1 && ` → ${format(end, "d")} ${RU_MONTHS_SHORT[end.getMonth()]}`}
                        </span>
                        {dur > 1 && <span className="text-xs text-gray-300">·</span>}
                        {dur > 1 && <span className="text-xs text-gray-400">{dur} дн.</span>}
                        {task.category && <span className="text-xs text-gray-300">·</span>}
                        {task.category && <span className="text-xs text-gray-400">{task.category}</span>}
                        {(task.assignees ?? []).length > 0 && (
                          <div className="flex gap-0.5">
                            {task.assignees!.slice(0, 3).map(a => (
                              <span key={a.id} className="text-xs px-1.5 py-0.5 rounded-full text-white" style={{ backgroundColor: a.color, fontSize: "10px" }}>{a.name.split(" ")[0]}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full flex-shrink-0 mt-0.5 font-medium" style={{ backgroundColor: col?.bg, color: col?.color }}>{col?.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ================================================================
// DAY WIDTH CONTROL
// ================================================================
function DayWidthControl({ viewMode, value, onChange }: { viewMode: ViewMode; value: number; onChange: (v: number) => void }) {
  const min = 2, max = 200;
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl">
      <GripVertical className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
      <span className="text-xs text-gray-500 whitespace-nowrap">Ширина дня</span>
      <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))}
        className="w-20 accent-blue-500" />
      <span className="text-xs text-gray-600 font-mono w-8 text-right">{value}px</span>
      <button onClick={() => onChange(DEFAULT_DAY_WIDTHS[viewMode])} className="text-xs text-gray-400 hover:text-blue-500 transition-colors" title="Сбросить">↺</button>
    </div>
  );
}

// ================================================================
// MAIN COMPONENT
// ================================================================
export function LinearCalendar() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [touchTasks, setTouchTasks] = useState<TouchTask[]>([]);
  const [dayWidths, setDayWidths] = useState<Record<ViewMode, number>>({ ...DEFAULT_DAY_WIDTHS });
  const [appLoading, setAppLoading] = useState(true);
  const [touchSettings, setTouchSettings] = useState<TouchSetting[]>(defaultTouchSettings());
  const [holidays, setHolidays] = useState<HolidaySetting[]>(defaultHolidays());
  const [maxDailyCommTasks, setMaxDailyCommTasks] = useState(50);

  // Load from server on mount
  useEffect(() => {
    apiLoad().then(data => {
      if (data) {
        if (data.tasks)      setTasks(data.tasks as Task[]);
        if (data.contacts)   setContacts(data.contacts as CrmContact[]);
        if (data.touchTasks) setTouchTasks(data.touchTasks as TouchTask[]);
        if ((data as any).dayWidths) setDayWidths((data as any).dayWidths as Record<ViewMode, number>);
        if ((data as any).touchSettings) setTouchSettings((data as any).touchSettings as TouchSetting[]);
        if ((data as any).holidays) setHolidays((data as any).holidays as HolidaySetting[]);
        if ((data as any).maxDailyCommTasks) setMaxDailyCommTasks((data as any).maxDailyCommTasks as number);
      } else {
        setTasks(createSampleTasks());
      }
      setAppLoading(false);
    });
  }, []);

  const [appView, setAppView] = useState<AppView>("linear");
  const [viewMode, setViewMode] = useState<ViewMode>("twoWeeks");
  const [viewStart, setViewStart] = useState<Date>(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return startOfWeek(d, { weekStartsOn: 1 });
  });

  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [todayPanelOpen, setTodayPanelOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [defaultNewStatus, setDefaultNewStatus] = useState<KanbanStatus>("todo");
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [hideComm, setHideComm] = useState(false);
  const [showCommOnly, setShowCommOnly] = useState(false);

  const [tooltip, setTooltip] = useState<{ task: Task; x: number; y: number } | null>(null);
  const [dayInfo, setDayInfo] = useState<{ date: Date; tasks: Task[] } | null>(null);
  const [dayFilterDate, setDayFilterDate] = useState<Date | null>(null);

  const [saveStatus, setSaveStatus] = useState<"idle"|"saving"|"saved"|"error">("idle");
  const saveStatusTimer = useRef<ReturnType<typeof setTimeout>|null>(null);

  // Drag
  const dragRef = useRef<{ taskId: string; startClientX: number; originalStartDate: string; originalEndDate: string } | null>(null);
  const dragDeltaRef = useRef(0);
  const wasDraggedRef = useRef(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragDeltaDays, setDragDeltaDays] = useState(0);

  // Copy / Paste
  const [copiedTask, setCopiedTask] = useState<Task | null>(null);
  const [pasteHint, setPasteHint] = useState("");
  const pasteHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showPasteHint = (msg: string) => {
    setPasteHint(msg);
    if (pasteHintTimer.current) clearTimeout(pasteHintTimer.current);
    pasteHintTimer.current = setTimeout(() => setPasteHint(""), 2500);
  };

  // Ctrl/Cmd+C — copy focused/hovered task; Ctrl/Cmd+V — paste with +1 day offset
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ignore when typing in inputs/textareas
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.key === "c") {
        // Copy: use last hovered task from tooltip, or most recently edited
        const taskToCopy = tooltip?.task ?? editingTask;
        if (taskToCopy) {
          setCopiedTask(taskToCopy);
          showPasteHint(`Скопировано: «${taskToCopy.title}» — нажмите Ctrl+V для вставки`);
          e.preventDefault();
        }
      }

      if (e.key === "v") {
        if (!copiedTask) return;
        e.preventDefault();
        // Shift start to today if in the past, otherwise +1 day from original start
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const origStart = parseISO(copiedTask.startDate);
        const origEnd = parseISO(copiedTask.endDate);
        const duration = differenceInDays(origEnd, origStart);
        const newStart = isBefore(origStart, today) ? today : addDays(origStart, 1);
        const newEnd = addDays(newStart, duration);
        const newTask: Task = {
          ...copiedTask,
          id: genId(),
          title: `${copiedTask.title} (копия)`,
          startDate: dateToStr(newStart),
          endDate: dateToStr(newEnd),
          status: "todo",
        };
        setTasks(p => [...p, newTask]);
        showPasteHint(`Вставлено: «${newTask.title}»`);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [copiedTask, tooltip, editingTask]);

  // Auto-save to server after every change (skip until fully loaded)
  const isFirstRender = useRef(true);
  const dataLoadedRef = useRef(false);
  useEffect(() => {
    if (appLoading) return;
    if (!dataLoadedRef.current) { dataLoadedRef.current = true; return; }
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    setSaveStatus("saving");
    if (saveStatusTimer.current) clearTimeout(saveStatusTimer.current);
    apiSave({ tasks, contacts, touchTasks, dayWidths, touchSettings, holidays, maxDailyCommTasks } as any, (ok) => {
      setSaveStatus(ok ? "saved" : "error");
      saveStatusTimer.current = setTimeout(() => setSaveStatus("idle"), 2500);
    });
  }, [tasks, contacts, touchTasks, dayWidths, touchSettings]);

  // Auto-mark tasks as overdue on mount
  useEffect(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    setTasks(prev => prev.map(t => {
      if (t.status !== "done" && t.status !== "overdue" && t.endDate < todayStr) {
        return { ...t, status: "overdue" as KanbanStatus };
      }
      return t;
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // runs once on mount after data loads

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);

  const dayWidth = dayWidths[viewMode];
  const numDays = VIEW_DAYS[viewMode];
  const totalWidth = numDays * dayWidth;

  const dates = useMemo(() => Array.from({ length: numDays }, (_, i) => addDays(viewStart, i)), [viewStart, numDays]);

  const filteredTasks = useMemo(() => {
    let result = tasks.filter(t => t.status !== "deleted");
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some(tag => tag.toLowerCase().includes(q)) ||
        (t.assignees ?? []).some(a => a.name.toLowerCase().includes(q))
      );
    }
    if (filterFrom || filterTo) {
      const from = filterFrom || "0000-01-01";
      const to = filterTo || "9999-12-31";
      result = result.filter(t => t.startDate <= to && t.endDate >= from);
    }
    if (hideComm) result = result.filter(t => !t.isCommunication);
    if (showCommOnly) result = result.filter(t => t.isCommunication);
    return result;
  }, [tasks, searchQuery, filterFrom, filterTo, hideComm, showCommOnly]);

  const dailyLoad = useMemo(() => {
    return dates.map(date =>
      filteredTasks.filter(task => {
        const effStart = draggingTaskId === task.id ? dateToStr(addDays(strToDate(task.startDate), dragDeltaDays)) : task.startDate;
        const effEnd = draggingTaskId === task.id ? dateToStr(addDays(strToDate(task.endDate), dragDeltaDays)) : task.endDate;
        return !isBefore(date, strToDate(effStart)) && !isAfter(date, strToDate(effEnd));
      }).length
    );
  }, [dates, filteredTasks, draggingTaskId, dragDeltaDays]);

  const monthGroups = useMemo(() => {
    const groups: { month: number; year: string; startIdx: number; count: number }[] = [];
    dates.forEach((date, i) => {
      const m = getMonth(date), y = format(date, "yyyy");
      const last = groups[groups.length - 1];
      if (!last || last.month !== m || last.year !== y) groups.push({ month: m, year: y, startIdx: i, count: 1 });
      else last.count++;
    });
    return groups;
  }, [dates]);

  const periodLabel = useMemo(() => {
    if (viewMode === "year") return format(viewStart, "yyyy");
    const end = addDays(viewStart, numDays - 1);
    const sm = getMonth(viewStart), em = getMonth(end);
    const sy = format(viewStart, "yyyy"), ey = format(end, "yyyy");
    if (sm === em && sy === ey) return `${RU_MONTHS[sm]} ${sy}`;
    if (sy === ey) return `${RU_MONTHS_SHORT[sm]} – ${RU_MONTHS_SHORT[em]} ${ey}`;
    return `${RU_MONTHS_SHORT[sm]} ${sy} – ${RU_MONTHS_SHORT[em]} ${ey}`;
  }, [viewStart, numDays, viewMode]);

  const getBarProps = useCallback((task: Task) => {
    const effStart = draggingTaskId === task.id ? dateToStr(addDays(strToDate(task.startDate), dragDeltaDays)) : task.startDate;
    const effEnd = draggingTaskId === task.id ? dateToStr(addDays(strToDate(task.endDate), dragDeltaDays)) : task.endDate;
    const taskStart = strToDate(effStart), taskEnd = strToDate(effEnd);
    const viewEnd = addDays(viewStart, numDays - 1);
    if (isAfter(taskStart, viewEnd) || isBefore(taskEnd, viewStart)) return null;
    const clampedStart = isBefore(taskStart, viewStart) ? viewStart : taskStart;
    const clampedEnd = isAfter(taskEnd, viewEnd) ? viewEnd : taskEnd;
    return {
      left: differenceInDays(clampedStart, viewStart) * dayWidth + 2,
      width: (differenceInDays(clampedEnd, clampedStart) + 1) * dayWidth - 4,
      isClippedLeft: isBefore(taskStart, viewStart),
      isClippedRight: isAfter(taskEnd, viewEnd),
    };
  }, [viewStart, numDays, dayWidth, draggingTaskId, dragDeltaDays]);

  const goToPrev = useCallback(() => setViewStart(p => subDays(p, numDays)), [numDays]);
  const goToNext = useCallback(() => setViewStart(p => addDays(p, numDays)), [numDays]);

  // Jump to today without changing view mode
  const goToToday = useCallback(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    setViewStart(viewMode === "year" ? startOfYear(d) : startOfWeek(d, { weekStartsOn: 1 }));
  }, [viewMode]);

  // Navigate to today keeping current viewMode intact
  const handleGoToday = () => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    setViewStart(viewMode === "year" ? startOfYear(d) : startOfWeek(d, { weekStartsOn: 1 }));
  };

  const handleQuickPeriod = (mode: ViewMode) => {
    setViewMode(mode);
    const d = new Date(); d.setHours(0, 0, 0, 0);
    setViewStart(mode === "year" ? startOfYear(d) : startOfWeek(d, { weekStartsOn: 1 }));
  };

  // Drag
  const startDrag = useCallback((task: Task, clientX: number) => {
    dragRef.current = { taskId: task.id, startClientX: clientX, originalStartDate: task.startDate, originalEndDate: task.endDate };
    dragDeltaRef.current = 0; wasDraggedRef.current = false;
    setDraggingTaskId(task.id); setDragDeltaDays(0);
    document.body.style.cursor = "grabbing"; document.body.style.userSelect = "none";
  }, []);

  useEffect(() => {
    if (!draggingTaskId) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const deltaPx = e.clientX - dragRef.current.startClientX;
      const newDelta = Math.round(deltaPx / dayWidth);
      dragDeltaRef.current = newDelta;
      if (Math.abs(deltaPx) > 4) wasDraggedRef.current = true;
      setDragDeltaDays(newDelta);
    };
    const handleMouseUp = () => {
      if (!dragRef.current) return;
      const { taskId, originalStartDate, originalEndDate } = dragRef.current;
      const finalDelta = dragDeltaRef.current;
      if (finalDelta !== 0) {
        setTasks(prev => prev.map(t => t.id !== taskId ? t : {
          ...t,
          startDate: dateToStr(addDays(strToDate(originalStartDate), finalDelta)),
          endDate: dateToStr(addDays(strToDate(originalEndDate), finalDelta)),
        }));
      }
      dragRef.current = null; dragDeltaRef.current = 0;
      setDraggingTaskId(null); setDragDeltaDays(0);
      document.body.style.cursor = ""; document.body.style.userSelect = "";
    };
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => { document.removeEventListener("mousemove", handleMouseMove); document.removeEventListener("mouseup", handleMouseUp); document.body.style.cursor = ""; document.body.style.userSelect = ""; };
  }, [draggingTaskId, dayWidth]);

  // Task actions
  const handleAddTask = (status?: KanbanStatus) => { setEditingTask(null); setDefaultNewStatus(status ?? "todo"); setModalOpen(true); };
  const handleEditTask = (task: Task) => { if (wasDraggedRef.current) { wasDraggedRef.current = false; return; } setEditingTask(task); setModalOpen(true); };
  const handleDeleteTask = (id: string) => { setTasks(p => p.filter(t => t.id !== id)); setDayInfo(prev => prev ? { ...prev, tasks: prev.tasks.filter(t => t.id !== id) } : null); };
  const handleSaveTask = (data: Omit<Task, "id">) => {
    if (editingTask) setTasks(p => p.map(t => t.id === editingTask.id ? { ...data, id: editingTask.id } : t));
    else setTasks(p => [...p, { ...data, id: genId() }]);
    setModalOpen(false); setEditingTask(null);
  };
  const handleRestoreFromBlacklist = (id: string) => {
    setContacts(prev => prev.map(c =>
      c.id === id ? { ...c, isBlacklisted: false, blacklistReason: undefined, blacklistedAt: undefined } : c
    ));
  };
  const handleDeleteFromBlacklist = (id: string) => {
    setContacts(prev => prev.filter(c => c.id !== id));
    setTouchTasks(prev => prev.filter(t => t.contactId !== id));
    setTasks(prev => prev.filter(t => t.clientId !== id));
  };

  const handleUpdateStatus = (taskId: string, status: KanbanStatus) => setTasks(p => p.map(t => t.id === taskId ? { ...t, status } : t));

  // ── Bulk selection ──────────────────────────────────────────────
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);

  const toggleSelect = (id: string) => setSelectedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const clearSelection = () => { setSelectedIds(new Set()); setSelectMode(false); setBulkMenuOpen(false); };
  const bulkDelete = () => {
    if (!window.confirm(`Удалить ${selectedIds.size} задач?`)) return;
    setTasks(p => p.filter(t => !selectedIds.has(t.id)));
    clearSelection();
  };
  const bulkSetStatus = (status: KanbanStatus) => {
    setTasks(p => p.map(t => selectedIds.has(t.id) ? { ...t, status } : t));
    clearSelection();
  };
  const handleDayClick = (date: Date, i: number) => {
    if (dailyLoad[i] === 0) { setDayInfo(null); setDayFilterDate(null); return; }
    // Toggle: click same day again to clear filter
    if (dayFilterDate && isSameDay(date, dayFilterDate)) {
      setDayFilterDate(null);
      setDayInfo(null);
      return;
    }
    const dayTasks = filteredTasks.filter(task => !isBefore(date, strToDate(task.startDate)) && !isAfter(date, strToDate(task.endDate)));
    setDayInfo({ date, tasks: dayTasks });
    setDayFilterDate(date);
  };

  // Backup / Restore
  const handleBackup = () => {
    downloadBackup();
    setSaveStatus("saved");
    if (saveStatusTimer.current) clearTimeout(saveStatusTimer.current);
    saveStatusTimer.current = setTimeout(() => setSaveStatus("idle"), 2500);
  };

  const restoreRef = useRef<HTMLInputElement>(null);
  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const data = await restoreFromFile(file);
      if (data.tasks)      setTasks(data.tasks as Task[]);
      if (data.contacts)   setContacts(data.contacts as CrmContact[]);
      if (data.touchTasks) setTouchTasks(data.touchTasks as TouchTask[]);
      if ((data as any).dayWidths) setDayWidths((data as any).dayWidths as Record<ViewMode, number>);
      setSaveStatus("saved");
      if (saveStatusTimer.current) clearTimeout(saveStatusTimer.current);
      saveStatusTimer.current = setTimeout(() => setSaveStatus("idle"), 2500);
    } catch { alert("Ошибка: неверный формат файла бэкапа"); }
    if (restoreRef.current) restoreRef.current.value = "";
  };

  const showHasMonthRow = viewMode === "month" || viewMode === "quarter" || viewMode === "year";
  const stickyTopOffset = showHasMonthRow ? "32px" : "0px";
  const QUICK_PERIODS: { label: string; mode: ViewMode }[] = [
    { label: "7 дн", mode: "week" }, { label: "2 нед", mode: "twoWeeks" },
    { label: "Месяц", mode: "month" }, { label: "Год", mode: "year" },
  ];

  const LABEL_WIDTH = 224;

  if (appLoading) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-slate-50 gap-4">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-lg animate-pulse">
          <BarChart2 className="w-7 h-7 text-white" />
        </div>
        <div className="flex items-center gap-2 text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm font-medium">Загрузка данных...</span>
        </div>
      </div>
    );
  }

  // Tasks filtered to selected day (for day-click inline filter mode)
  const dayViewTasks = dayFilterDate
    ? filteredTasks.filter(t => !isBefore(dayFilterDate, strToDate(t.startDate)) && !isAfter(dayFilterDate, strToDate(t.endDate)))
    : filteredTasks;

  const selectAll = () => setSelectedIds(new Set(dayViewTasks.map(t => t.id)));

  return (
    <div className="flex flex-col h-screen bg-slate-100/60" style={{ overflow: "hidden" }}>
      {/* ══ HEADER 1 ══ */}
      <div className="bg-white border-b border-gray-200 px-5 py-3 flex-shrink-0 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Logo */}
          <div className="flex items-center gap-2.5 flex-shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-sm">
              <BarChart2 className="w-5 h-5 text-white" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-gray-900 font-bold" style={{ fontSize: "15px", lineHeight: 1.2 }}>Календарь CrazyDrift</h1>
              <p className="text-gray-400" style={{ fontSize: "11px" }}>Казань</p>
            </div>
          </div>

          {/* Search */}
          <div style={{ minWidth: "20vw" }} className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-all flex-shrink-0 ${searchFocused ? "border-blue-400 bg-white shadow-sm" : "border-gray-200 bg-gray-50"}`}>
            <Search className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)}
              placeholder="Поиск по задачам, тегам, ответственным..."
              className="flex-1 text-sm bg-transparent outline-none min-w-0" style={{ fontSize: "13px" }} />
            {searchQuery && <button onClick={() => setSearchQuery("")} className="text-gray-400 hover:text-gray-600 flex-shrink-0"><X className="w-3.5 h-3.5" /></button>}
          </div>

          <div className="flex-1 hidden md:block" />

          {/* View toggle */}
          <div className="flex items-center bg-gray-100 rounded-xl p-1 flex-shrink-0">
            {([ ["linear", "CrazyWorkspace", <BarChart2 className="w-3.5 h-3.5" />], ["kanban", "Канбан", <Columns className="w-3.5 h-3.5" />], ["crm", "CRM", <Database className="w-3.5 h-3.5" />], ["report", "Отчёт", <FileBarChart2 className="w-3.5 h-3.5" />], ["settings", "Настройки", <Cog className="w-3.5 h-3.5" />] ] as [AppView, string, React.ReactNode][]).map(([v, label, icon]) => (
              <button key={v} onClick={() => setAppView(v)}
                className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 transition-all ${appView === v ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
                style={{ fontWeight: appView === v ? 600 : 400 }}>
                {icon}{label}
              </button>
            ))}
          </div>

          {/* Backup controls (hidden input only — buttons moved to Settings) */}
          <input ref={restoreRef} type="file" accept=".json" className="hidden" onChange={handleRestore} />

          {/* Export */}
          <button onClick={() => setExportModalOpen(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 transition-colors flex-shrink-0">
            <Download className="w-3.5 h-3.5" /><span className="hidden sm:inline">CSV</span>
          </button>

          {/* Add */}
          <button onClick={() => handleAddTask()} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm text-white shadow-sm transition-all hover:brightness-105 active:scale-95 flex-shrink-0" style={{ backgroundColor: "#3B82F6", fontWeight: 500 }}>
            <Plus className="w-4 h-4" /><span>Добавить задачу</span>
          </button>
        </div>

        <SaveIndicator status={saveStatus} />
      </div>

      {/* ══ HEADER 2 — navigation ══ */}
      {appView === "linear" && (
        <div className="bg-white border-b border-gray-200 px-5 py-2 flex-shrink-0 flex items-center gap-2 flex-wrap relative">
          {/* Today panel dropdown */}
          {todayPanelOpen && (
            <TodayPanel
              tasks={filteredTasks}
              today={today}
              onEdit={task => { handleEditTask(task); setTodayPanelOpen(false); }}
              onClose={() => setTodayPanelOpen(false)}
            />
          )}
          <button
            onClick={() => setTodayPanelOpen(p => !p)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium border transition-all ${
              todayPanelOpen
                ? "bg-blue-500 text-white border-blue-500 shadow-sm"
                : "text-blue-600 border-blue-200 bg-blue-50 hover:bg-blue-100"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            Сегодня
            {(() => {
              const cnt = tasks.filter(t => {
                const s = parseISO(t.startDate), e = parseISO(t.endDate);
                return !isNaN(s.getTime()) && isSameDay(today, s) || (!isBefore(today, s) && !isAfter(today, e));
              }).length;
              return cnt > 0 ? (
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${todayPanelOpen ? "bg-blue-400 text-white" : "bg-blue-500 text-white"}`}>{cnt}</span>
              ) : null;
            })()}
          </button>
          <button onClick={goToToday} title="Перейти к сегодня в календаре" className="px-2 py-1.5 rounded-xl text-xs text-gray-500 border border-gray-200 bg-white hover:bg-gray-50 transition-colors">↩</button>
          <div className="flex items-center gap-1">
            {QUICK_PERIODS.map(qp => (
              <button key={qp.mode} onClick={() => handleQuickPeriod(qp.mode)}
                className={`px-3 py-1.5 rounded-xl text-sm transition-all ${viewMode === qp.mode ? "bg-blue-100 text-blue-700 border border-blue-200" : "text-gray-500 border border-gray-200 bg-white hover:bg-gray-50"}`}
                style={{ fontWeight: viewMode === qp.mode ? 600 : 400 }}>
                {qp.label}
              </button>
            ))}
          </div>
          <div className="w-px h-5 bg-gray-200 hidden sm:block" />
          <div className="flex items-center gap-1.5">
            <button onClick={goToPrev} className="w-8 h-8 rounded-xl border border-gray-200 bg-white flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-colors"><ChevronLeft className="w-4 h-4" /></button>
            <span className="text-sm text-gray-700 min-w-[130px] text-center font-medium">{periodLabel}</span>
            <button onClick={goToNext} className="w-8 h-8 rounded-xl border border-gray-200 bg-white flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-colors"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <div className="w-px h-5 bg-gray-200 hidden sm:block" />
          {/* Day width control */}
          <DayWidthControl viewMode={viewMode} value={dayWidth} onChange={v => setDayWidths(prev => ({ ...prev, [viewMode]: v }))} />
          {searchQuery && <span className="text-xs text-blue-600 ml-2 font-medium">Найдено: {filteredTasks.length} из {tasks.length}</span>}

          {/* Communication filter */}
          <div className="flex items-center gap-1 ml-auto">
            <button
              onClick={() => { setShowCommOnly(false); setHideComm(p => !p); }}
              title="Скрыть задачи коммуникации"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition-all ${
                hideComm ? "bg-gray-800 text-white border-gray-800" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {hideComm ? "Скрыты" : "Скрыть коммуникации"}
            </button>
            <button
              onClick={() => { setHideComm(false); setShowCommOnly(p => !p); }}
              title="Показать только коммуникации"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition-all ${
                showCommOnly ? "bg-blue-500 text-white border-blue-500" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {showCommOnly ? "Только комм." : "Только комм."}
            </button>
          </div>

          {/* Bulk select toggle */}
          <button
            onClick={() => { setSelectMode(p => !p); if (selectMode) clearSelection(); }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm border transition-all ${
              selectMode ? "bg-violet-50 border-violet-300 text-violet-600" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            Выбрать
            {selectedIds.size > 0 && <span className="bg-violet-500 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">{selectedIds.size}</span>}
          </button>

          {/* Date period filter */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowDateFilter(p => !p)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm border transition-all ${
                showDateFilter || filterFrom || filterTo
                  ? "bg-blue-50 border-blue-300 text-blue-600"
                  : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Период
              {(filterFrom || filterTo) && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />}
            </button>
            {(filterFrom || filterTo) && (
              <button onClick={() => { setFilterFrom(""); setFilterTo(""); }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-500 text-sm hover:bg-red-100 transition-colors">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Date filter panel — full-width row inside the flex-wrap container */}
          {showDateFilter && (
            <div className="w-full flex items-center gap-3 pt-1 pb-1">
              <span className="text-xs text-blue-700 font-medium whitespace-nowrap">Фильтр по периоду:</span>
              <div className="flex items-center gap-2">
                <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-sm bg-white outline-none focus:border-blue-400" />
                <span className="text-gray-400 text-sm">—</span>
                <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-sm bg-white outline-none focus:border-blue-400" />
              </div>
              {(filterFrom || filterTo) && (
                <span className="text-xs text-blue-600 font-medium">{filteredTasks.length} из {tasks.length} задач</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══ CONTENT ══ */}
      {appView === "crm" ? (
        <CrmView
          contacts={contacts}
          touchTasks={touchTasks}
          calendarTasks={tasks}
          touchSettings={touchSettings}
          onContactsChange={setContacts}
          onTouchTasksChange={(updated) => {
            // Also mark calendar tasks deleted if their touchTask counterpart was just deleted
            const deletedIds = new Set(
              updated.filter(t => t.status === "deleted").map(t => t.id)
            );
            if (deletedIds.size > 0) {
              setTasks(prev => prev.map(t =>
                deletedIds.has(t.id) && t.status !== "done"
                  ? { ...t, status: "deleted" as KanbanStatus }
                  : t
              ));
            }
            setTouchTasks(updated);
          }}
          onAddToCalendar={task => setTasks(p => {
            if (p.find(t => t.id === task.id)) return p;
            return [...p, task];
          })}
        />
      ) : appView === "report" ? (
        <ReportView tasks={tasks} />
      ) : appView === "blacklist" ? (
        <BlacklistView
          contacts={contacts}
          onRestore={handleRestoreFromBlacklist}
          onDelete={handleDeleteFromBlacklist}
        />
      ) : appView === "yclients" ? (
        <YClientsView onSyncDone={(freshContacts) => {
          const prevIds = new Set(contacts.map((c: CrmContact) => c.id));
          const newOnes = (freshContacts as CrmContact[]).filter(c => !prevIds.has(c.id));
          setContacts(freshContacts as CrmContact[]);

          // Create touchTasks for new contacts (same as CSV import)
          if (newOnes.length > 0 && touchSettings && touchSettings.length > 0) {
            const activeTouchDays = touchSettings.filter((s: any) => s.enabled !== false);
            const today = new Date(); today.setHours(0, 0, 0, 0);
            // Build existing comm load map from current tasks
            const existingLoad: Record<string, number> = {};
            tasks.filter((t: any) => t.isCommunication && t.status !== "deleted").forEach((t: any) => {
              existingLoad[t.startDate] = (existingLoad[t.startDate] || 0) + 1;
            });
            const scheduled = scheduleTouchTasks({ contacts: newOnes as any, activeTouchDays, existingCommTasksByDate: existingLoad, maxPerDay: maxDailyCommTasks, today, holidays });
            const newTT: any[] = [];
            const newCalTasks: any[] = [];
            scheduled.forEach((s) => {
              const contact = newOnes.find((c: any) => c.id === s.contactId) as any;
              const tt = { id: genId(), contactId: s.contactId, title: `Касание #${s.touchIndex} (день ${s.day}) — ${contact.name}`, date: s.date, status: "todo" as KanbanStatus, notes: s.message || undefined };
              newTT.push(tt);
              newCalTasks.push({ id: tt.id, title: tt.title, startDate: s.date, endDate: s.date, color: "#06B6D4", category: "CRM звонок", description: `Плановый звонок: ${contact.name} (${contact.phone})`, tags: ["crm", "звонок"], isCommunication: true, status: "todo" as KanbanStatus, clientId: s.contactId });
            });
            if (newTT.length > 0) {
              setTouchTasks((prev: any[]) => [...prev, ...newTT]);
              setTasks((prev: any[]) => [...prev, ...newCalTasks]);
            }
          }
        }} />
      ) : appView === "settings" ? (
        <SettingsView
          touchSettings={touchSettings}
          holidays={holidays}
          maxDailyCommTasks={maxDailyCommTasks}
          onChangeMaxDailyCommTasks={setMaxDailyCommTasks}
          onChangeTouch={setTouchSettings}
          onChangeHolidays={setHolidays}
          onOpenBlacklist={() => setAppView("blacklist")}
          onOpenYClients={() => setAppView("yclients")}
          onBackup={handleBackup}
          onRestore={() => restoreRef.current?.click()}
        />
      ) : appView === "kanban" ? (
        <div className="flex-1 overflow-hidden flex flex-col">
          {searchQuery && (
            <div className="px-5 pt-3 flex-shrink-0">
              <span className="text-xs text-blue-600 bg-blue-50 px-3 py-1.5 rounded-full font-medium">Найдено: {filteredTasks.length} из {tasks.length} задач</span>
            </div>
          )}
          <KanbanBoard tasks={filteredTasks} onEdit={handleEditTask} onDelete={handleDeleteTask} onUpdateStatus={handleUpdateStatus} onAdd={handleAddTask} />
        </div>
      ) : (
        /* LINEAR VIEW */
        <div className="flex-1 overflow-hidden flex relative">
          {/* Sidebar */}
          <SidebarTaskList
            tasks={filteredTasks}
            expanded={sidebarExpanded}
            onToggle={() => setSidebarExpanded(p => !p)}
            onEdit={handleEditTask}
            onDelete={handleDeleteTask}
            onCopy={(task) => { setCopiedTask(task); showPasteHint(`Скопировано: «${task.title}» — нажмите Ctrl+V для вставки`); }}
            copiedTaskId={copiedTask?.id ?? null}
          />

          {/* Overlay when sidebar is expanded */}
          {sidebarExpanded && (
            <div className="fixed inset-0 z-10 bg-black/20" style={{ top: "96px" }} onClick={() => setSidebarExpanded(false)} />
          )}

          {/* Calendar area + optional time ruler */}
          <div className="flex-1 overflow-hidden flex">
            <div className="flex-1 overflow-auto flex flex-col" id="calendar-scroll">
            <div style={{ minWidth: totalWidth + 1 }}>
              {/* Month row */}
              {showHasMonthRow && (
                <div className="flex border-b border-gray-200 bg-white sticky top-0 z-30" style={{ height: "32px" }}>
                  {monthGroups.map((g, i) => (
                    <div key={i} className="absolute top-0 bottom-0 flex items-center border-r border-gray-200 overflow-hidden"
                      style={{ left: g.startIdx * dayWidth, width: g.count * dayWidth }}>
                      {g.count * dayWidth > 28 && <span className="text-xs text-gray-500 px-2 truncate font-semibold">{RU_MONTHS[g.month]}{viewMode === "year" ? "" : ` ${g.year}`}</span>}
                    </div>
                  ))}
                </div>
              )}

              {/* Day header */}
              <div className="flex border-b border-gray-200 bg-white sticky z-30" style={{ top: stickyTopOffset, height: "48px" }}>
                {dates.map((date, i) => {
                  const isToday = isSameDay(date, today), isWknd = isWeekend(date);
                  return (
                    <div key={i}
                      className={`flex-shrink-0 flex flex-col items-center justify-center border-r ${isToday ? "bg-blue-50 border-blue-200" : isWknd ? "bg-gray-50/80 border-gray-100" : "border-gray-100"}`}
                      style={{ width: dayWidth }}>
                      {dayWidth >= 20 && !isToday && <span className={isWknd ? "text-gray-400" : "text-gray-400"} style={{ fontSize: "10px" }}>{RU_DAYS_SHORT[date.getDay()]}</span>}
                      {dayWidth >= 12 && (
                        <div className={`flex items-center justify-center ${isToday ? "bg-blue-500 text-white rounded-full" : isWknd ? "text-gray-400" : "text-gray-700"}`}
                          style={{ width: isToday ? "22px" : undefined, height: isToday ? "22px" : undefined, fontSize: dayWidth < 20 ? "8px" : "12px", fontWeight: isToday ? 700 : 500 }}>
                          {parseInt(format(date, "d"))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Load row */}
              <div className="flex border-b border-gray-200 bg-white sticky z-20" style={{ top: `calc(${stickyTopOffset} + 48px)`, height: "34px" }}>
                {dates.map((date, i) => {
                  const load = dailyLoad[i], { bg, fg } = getLoadStyle(load);
                  return (
                    <div key={i} className="flex-shrink-0 flex items-center justify-center border-r border-gray-100 cursor-pointer transition-opacity hover:opacity-80 select-none"
                      style={{ width: dayWidth, backgroundColor: bg }}
                      onClick={() => handleDayClick(date, i)}
                      title={load === 0 ? "Нет задач" : `${load} задач`}>
                      {load > 0 && dayWidth >= 20 && <span className="text-xs font-bold" style={{ color: fg, fontSize: "11px" }}>{load}</span>}
                      {load > 0 && dayWidth < 20 && <div className="w-1 h-1 rounded-full" style={{ backgroundColor: fg }} />}
                    </div>
                  );
                })}
              </div>

              {/* Day filter active banner */}
              {dayFilterDate && (
                <div className="sticky z-20 flex items-center gap-3 px-4 py-2 bg-blue-500 text-white text-xs font-medium" style={{ top: `calc(${stickyTopOffset} + 82px)` }}>
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Фильтр: {RU_DAYS_FULL[dayFilterDate.getDay()]}, {parseInt(format(dayFilterDate, "d"))} {RU_MONTHS_SHORT[getMonth(dayFilterDate)]} · {dayViewTasks.length} задач</span>
                  <button onClick={() => { setDayFilterDate(null); setDayInfo(null); }} className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 transition-colors">
                    <X className="w-3 h-3" />сбросить
                  </button>
                </div>
              )}

              {/* Bulk action bar */}
              {selectMode && (
                <div className="sticky z-20 flex items-center gap-2 px-4 py-2 bg-violet-600 text-white text-xs font-medium flex-wrap" style={{ top: `calc(${stickyTopOffset} + ${dayFilterDate ? "114px" : "82px"})` }}>
                  <button onClick={selectAll} className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 transition-colors">
                    Выбрать все ({dayViewTasks.length})
                  </button>
                  <span className="text-white/60">|</span>
                  <span className="text-white/80">{selectedIds.size > 0 ? `Выбрано: ${selectedIds.size}` : "Нажмите на задачу чтобы выбрать"}</span>
                  {selectedIds.size > 0 && <>
                    <span className="text-white/60 ml-auto">Действия:</span>
                    <div className="relative">
                      <button
                        onClick={() => setBulkMenuOpen(p => !p)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 transition-colors"
                      >
                        <ArrowRightLeft className="w-3 h-3" /> Статус ▾
                      </button>
                      {bulkMenuOpen && (
                        <div className="absolute right-0 top-full mt-1 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-50 min-w-40">
                          {KANBAN_COLUMNS.filter(c => c.id !== "overdue" && c.id !== "deleted").map(col => (
                            <button key={col.id} onClick={() => { bulkSetStatus(col.id as KanbanStatus); setBulkMenuOpen(false); }}
                              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-left text-sm text-gray-700">
                              <span className="text-base">{col.icon}</span> {col.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button onClick={bulkDelete} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/80 hover:bg-red-500 transition-colors">
                      <Trash2 className="w-3 h-3" /> Удалить
                    </button>
                  </>}
                  <button onClick={clearSelection} className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 transition-colors ml-1">✕</button>
                </div>
              )}

              {/* Task rows */}
              {dayViewTasks.length === 0 ? (
                <div className="flex items-center justify-center py-24 text-gray-400">
                  <div className="text-center">
                    <Calendar className="w-10 h-10 mx-auto mb-3 opacity-25" />
                    <p className="text-sm">{searchQuery ? `По запросу «${searchQuery}» ничего не найдено` : "Нет задач. Нажмите «Добавить», чтобы начать."}</p>
                  </div>
                </div>
              ) : (
                dayViewTasks.map(task => {
                  const barProps = getBarProps(task);
                  const isDragging = draggingTaskId === task.id;
                  const isSelected = selectedIds.has(task.id);
                  return (
                    <TaskBarRow
                      key={task.id}
                      task={task}
                      barProps={barProps}
                      isDragging={isDragging}
                      isSelected={isSelected}
                      selectMode={selectMode}
                      dayWidth={dayWidth}
                      dates={dates}
                      today={today}
                      onMouseDown={e => { e.preventDefault(); startDrag(task, e.clientX); }}
                      onMouseEnter={e => !draggingTaskId && setTooltip({ task, x: e.clientX, y: e.clientY })}
                      onMouseMove={e => tooltip && setTooltip({ task, x: e.clientX, y: e.clientY })}
                      onMouseLeave={() => setTooltip(null)}
                      onClick={() => handleEditTask(task)}
                      onToggleSelect={() => toggleSelect(task.id)}
                      onCopy={() => { setCopiedTask(task); showPasteHint(`Скопировано: «${task.title}» — нажмите Ctrl+V`); }}
                      onCopyLink={() => { const url = `${window.location.origin}${window.location.pathname}?task=${task.id}`; navigator.clipboard.writeText(url); showPasteHint(`Ссылка скопирована`); }}
                    />
                  );
                })
              )}
              <div className="h-6" />
            </div>
            </div>{/* end overflow-auto */}

            {/* Time ruler — visible when day filter is active */}
            {dayFilterDate && (
              <div className="flex-shrink-0 w-16 border-l border-gray-200 bg-white overflow-y-auto flex flex-col" style={{ minHeight: 0 }}>
                <div className="px-2 py-2 bg-gray-50 border-b border-gray-200 sticky top-0 z-10">
                  <p className="text-xs font-semibold text-gray-500 text-center">Время</p>
                </div>
                <div className="relative flex-1">
                  {Array.from({ length: 16 }, (_, i) => i + 8).map(hour => (
                    <div key={hour} className="flex items-start border-b border-gray-100" style={{ height: "48px" }}>
                      <span className="text-xs text-gray-400 px-2 pt-1 w-full text-right font-mono">
                        {String(hour).padStart(2, "0")}:00
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>{/* end calendar area flex */}
        </div>
      )}

      {/* Legend */}
      {appView === "linear" && (
        <div className="bg-white border-t border-gray-200 px-5 py-2.5 flex items-center gap-5 flex-wrap flex-shrink-0">
          <span className="text-xs text-gray-400 font-semibold">НАГРУЗКА:</span>
          {[{ label: "Нет", bg: "#F9FAFB", fg: "#D1D5DB" }, { label: "1", bg: "#DCFCE7", fg: "#16A34A" }, { label: "2", bg: "#FEF9C3", fg: "#CA8A04" }, { label: "3+", bg: "#FEE2E2", fg: "#DC2626" }].map((item, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <div className="w-5 h-5 rounded flex items-center justify-center" style={{ backgroundColor: item.bg }}>
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.fg }} />
              </div>
              <span className="text-xs text-gray-500">{item.label}</span>
            </div>
          ))}
          <div className="ml-auto text-xs text-gray-400 hidden lg:flex items-center gap-3"><span>Перетащите полосу для переноса</span><span>·</span><span className="flex items-center gap-1"><kbd className="px-1 py-0.5 bg-gray-100 rounded font-mono">Ctrl+C</kbd> копировать задачу <kbd className="px-1 py-0.5 bg-gray-100 rounded font-mono">Ctrl+V</kbd> вставить</span></div>
        </div>
      )}

      {/* Floating close button for expanded sidebar — always visible top-right */}
      {sidebarExpanded && (
        <button
          onClick={() => setSidebarExpanded(false)}
          className="fixed top-4 right-6 z-[200] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold shadow-xl hover:bg-red-600 active:scale-95 transition-all"
          style={{ boxShadow: "0 4px 20px rgba(239,68,68,0.4)" }}
        >
          <X className="w-4 h-4" />
          Закрыть
        </button>
      )}

      {/* Paste hint toast */}
      {pasteHint && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 pointer-events-none animate-fade-in" style={{ fontSize: "13px" }}>
          <ClipboardPaste className="w-4 h-4 text-blue-400 flex-shrink-0" />
          <span>{pasteHint}</span>
          {copiedTask && <kbd className="ml-1 px-1.5 py-0.5 bg-gray-700 rounded text-xs font-mono">Ctrl+V</kbd>}
        </div>
      )}

      {/* Tooltip */}
      {tooltip && !draggingTaskId && (
        <div className="fixed z-50 bg-gray-900 text-white rounded-xl px-4 py-3 shadow-2xl pointer-events-none"
          style={{ left: Math.min(tooltip.x + 14, window.innerWidth - 260), top: Math.min(tooltip.y + 14, window.innerHeight - 200), maxWidth: "260px" }}>
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: tooltip.task.color }} />
            <span className="text-sm font-semibold">{tooltip.task.title}</span>
          </div>
          {(tooltip.task.assignees ?? []).length > 0 && (
            <div className="flex items-center gap-1 mb-1">
              <Users className="w-3 h-3 text-gray-400" />
              <span className="text-gray-300" style={{ fontSize: "11px" }}>{tooltip.task.assignees!.map(a => a.name).join(", ")}</span>
            </div>
          )}
          {tooltip.task.category && <p className="text-gray-400" style={{ fontSize: "11px" }}>{tooltip.task.category}</p>}
          <p className="text-gray-300 mt-1.5" style={{ fontSize: "11px" }}>
            {format(strToDate(tooltip.task.startDate), "dd.MM.yyyy")} → {format(strToDate(tooltip.task.endDate), "dd.MM.yyyy")}
          </p>
          <p className="text-gray-400" style={{ fontSize: "11px" }}>{pluralizeDays(differenceInDays(strToDate(tooltip.task.endDate), strToDate(tooltip.task.startDate)) + 1)}</p>
          {tooltip.task.description && <p className="text-gray-300 mt-2 pt-2 border-t border-gray-700" style={{ fontSize: "11px" }}>{tooltip.task.description}</p>}
        </div>
      )}

      {/* Day info panel */}


      {/* Modals */}
      {modalOpen && <TaskModal task={editingTask} defaultStatus={defaultNewStatus} onSave={handleSaveTask} onClose={() => { setModalOpen(false); setEditingTask(null); }} />}
      {exportModalOpen && <ExportModal tasks={tasks} onClose={() => setExportModalOpen(false)} />}
    </div>
  );
}

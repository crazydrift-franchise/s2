import { useState, useRef } from "react";
import {
  Users, Phone, Mail, Building2, Plus, Edit2, Trash2, X,
  Upload, ChevronDown, ChevronUp, Calendar, Check, Clock,
  FileText, Tag, Search, Filter, ShieldBan, AlertTriangle, RotateCcw, Link2, UserPlus, CheckSquare
} from "lucide-react";
import { format, addDays, parseISO } from "date-fns";
import {
  CrmContact, TouchTask, KanbanStatus, TASK_COLORS, Task,
  TOUCH_SCHEDULE_DAYS, KANBAN_COLUMNS, RU_MONTHS_SHORT, SOURCE_OPTIONS,
  scheduleTouchTasks
} from "./calendarTypes";

function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

// Format phone to +7 900 900 99 99
function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  let d = digits;
  if (d.startsWith("8") && d.length === 11) d = "7" + d.slice(1);
  if (d.startsWith("7") && d.length === 11) {
    return `+7 ${d.slice(1,4)} ${d.slice(4,7)} ${d.slice(7,9)} ${d.slice(9,11)}`;
  }
  if (d.length === 10) {
    return `+7 ${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6,8)} ${d.slice(8,10)}`;
  }
  return raw; // fallback if unrecognized format
}
function dateToStr(d: Date) { return format(d, "yyyy-MM-dd"); }

import { TouchSetting, defaultTouchSettings } from "./calendarTypes";

interface CrmViewProps {
  contacts: CrmContact[];
  touchTasks: TouchTask[];
  calendarTasks?: Task[];
  touchSettings?: TouchSetting[];
  onContactsChange: (c: CrmContact[]) => void;
  onTouchTasksChange: (t: TouchTask[]) => void;
  onAddToCalendar: (task: Task) => void;
}

// ── Contact Modal ──────────────────────────────────────────────
function ContactModal({
  contact, onSave, onClose, touchTasks = [], calendarTasks = [], onEnrichDone
}: {
  contact: CrmContact | null;
  onSave: (c: Omit<CrmContact, "id" | "createdAt">) => void;
  onClose: () => void;
  touchTasks?: TouchTask[];
  calendarTasks?: import("./calendarTypes").Task[];
  onEnrichDone?: (data: CrmContact["callerInfo"]) => void;
}) {
  const [activeTab, setActiveTab] = useState<"info" | "activity" | "bookings">("info");
  const [name, setName] = useState(contact?.name ?? "");
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const [source, setSource] = useState(contact?.source ?? "");
  const [customSource, setCustomSource] = useState(
    contact?.source && !["сайт","вк","инстаграм","телеграм","друзья","тик ток","реклама","рассылка","неизвестно"].includes(contact.source)
      ? contact.source : ""
  );
  const [notes, setNotes] = useState(contact?.notes ?? "");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(contact?.tags ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  
  const myTasks = touchTasks.filter(t => t.contactId === contact?.id);
  const myCalTasks = calendarTasks.filter(t => t.clientId === contact?.id);
  const doneTasks = myTasks.filter(t => t.status === "done");
  const pendingTasks = myTasks.filter(t => t.status !== "done" && t.status !== "deleted").sort((a,b) => a.date.localeCompare(b.date));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = "Введите имя";
    if (!phone.trim()) e.phone = "Введите телефон";
    setErrors(e);
    return !Object.keys(e).length;
  };

  const addTag = (v: string) => {
    const t = v.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
  };

  const SOURCE_LIST = ["сайт","вк","инстаграм","телеграм","друзья","тик ток","реклама","рассылка","неизвестно"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col" style={{ maxHeight: "90vh" }}>
        
        {/* Header */}
        <div className="flex items-center gap-4 px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-violet-500 flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
            {(name || "?").charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-gray-900 font-bold text-base truncate">{name || (contact ? contact.name : "Новый контакт")}</h2>
            <div className="flex items-center gap-3 mt-0.5 flex-wrap">
              {contact?.createdAt && <span className="text-xs text-gray-400 flex items-center gap-1"><UserPlus className="w-3 h-3" />С {format(parseISO(contact.createdAt), "dd.MM.yyyy")}</span>}
              {contact?.lastInteractionAt && <span className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3 h-3 text-green-400" />Контакт {format(parseISO(contact.lastInteractionAt), "dd.MM.yyyy")}</span>}
              {(contact?.yclientsVisitCount || doneTasks.length > 0) && <span className="text-xs font-semibold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-full">{contact?.yclientsVisitCount ?? doneTasks.length} визитов</span>}
              {contact?.hasYclientsBooking && <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">Были покупки</span>}
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100 flex-shrink-0"><X className="w-4 h-4" /></button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100 flex-shrink-0 px-6">
          {([["info","📋 Контакт"], ["activity","📞 Активность"], ["bookings","📅 Брони"], ["enrich","🔍 Разведка"]] as const).map(([tab, label]) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${activeTab === tab ? "border-blue-500 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
              {label}
              {tab === "activity" && myTasks.length > 0 && <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">{myTasks.length}</span>}
              {tab === "bookings" && contact?.yclientsBookings?.length ? <span className="ml-1.5 text-xs bg-emerald-100 text-emerald-600 px-1.5 py-0.5 rounded-full">{contact.yclientsBookings.length}</span> : null}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">

          {/* TAB: Контакт */}
          {activeTab === "info" && (
            <div className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Имя *</label>
                  <input value={name} onChange={e => setName(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all ${errors.name ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white"}`}
                    placeholder="Иван Иванов" />
                  {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Телефон *</label>
                  <input value={phone} onChange={e => setPhone(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all ${errors.phone ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white"}`}
                    placeholder="+7 900 000 00 00" />
                  {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Email</label>
                  <input value={email} onChange={e => setEmail(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all"
                    placeholder="email@example.com" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Источник</label>
                  <select value={SOURCE_LIST.includes(source) ? source : (source ? "custom" : "")} onChange={e => setSource(e.target.value === "custom" ? customSource : e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all">
                    <option value="">— выбрать —</option>
                    {SOURCE_LIST.map(s => <option key={s} value={s}>{s}</option>)}
                    <option value="custom">✏️ указать свою</option>
                  </select>
                </div>
              </div>
              {(!SOURCE_LIST.includes(source) && source !== "") && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Свой источник</label>
                  <input value={source} onChange={e => setSource(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all"
                    placeholder="Например: ярмарка, партнёр..." />
                </div>
              )}
              <div>
                <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide flex items-center gap-1"><Tag className="w-3 h-3" />Теги</label>
                <div className="flex flex-wrap gap-1.5 p-2.5 border border-gray-200 rounded-xl bg-gray-50 min-h-[42px] focus-within:border-blue-400 focus-within:bg-white transition-all">
                  {tags.map(t => (
                    <span key={t} className="flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">#{t}
                      <button onClick={() => setTags(tags.filter(x => x !== t))}><X className="w-2.5 h-2.5" /></button>
                    </span>
                  ))}
                  <input value={tagInput} onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); } }}
                    onBlur={() => { if (tagInput.trim()) addTag(tagInput); }}
                    placeholder={tags.length === 0 ? "Добавьте тег..." : ""}
                    className="flex-1 min-w-[100px] outline-none bg-transparent text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Заметки</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all resize-none" />
              </div>
            </div>
          )}

          {/* TAB: Активность */}
          {activeTab === "activity" && (
            <div className="px-6 py-4 space-y-3">
              {/* Stats row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-blue-50 rounded-xl px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-blue-600">{myTasks.length}</p>
                  <p className="text-xs text-blue-500 mt-0.5">Всего касаний</p>
                </div>
                <div className="bg-green-50 rounded-xl px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-green-600">{doneTasks.length}</p>
                  <p className="text-xs text-green-500 mt-0.5">Выполнено</p>
                </div>
                <div className="bg-orange-50 rounded-xl px-4 py-3 text-center">
                  <p className="text-2xl font-bold text-orange-600">{pendingTasks.length}</p>
                  <p className="text-xs text-orange-500 mt-0.5">Запланировано</p>
                </div>
              </div>

              {/* Pending tasks */}
              {pendingTasks.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">📅 Запланированные</p>
                  <div className="space-y-2">
                    {pendingTasks.slice(0, 10).map((t, i) => (
                      <div key={t.id} className="flex items-center gap-3 px-3 py-2.5 bg-blue-50 rounded-xl">
                        <span className="text-xs text-blue-400 font-mono w-16 flex-shrink-0">{format(parseISO(t.date), "dd.MM.yyyy")}</span>
                        <span className="text-xs text-blue-800 flex-1 truncate">{t.title}</span>
                        <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-600 rounded-full flex-shrink-0">{t.status === "todo" ? "Ожидает" : "В работе"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Done tasks */}
              {doneTasks.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">✅ История</p>
                  <div className="space-y-2">
                    {[...doneTasks].sort((a,b) => (b.completedAt ?? b.date).localeCompare(a.completedAt ?? a.date)).slice(0, 15).map(t => (
                      <div key={t.id} className="flex items-center gap-3 px-3 py-2.5 bg-green-50 rounded-xl">
                        <span className="text-xs text-green-400 font-mono w-16 flex-shrink-0">{format(parseISO(t.completedAt ?? t.date), "dd.MM.yyyy")}</span>
                        <span className="text-xs text-green-800 flex-1 truncate">{t.title}</span>
                        <span className="text-xs px-2 py-0.5 bg-green-100 text-green-600 rounded-full flex-shrink-0">Выполнено</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {myTasks.length === 0 && (
                <div className="text-center py-12 text-gray-400">
                  <Phone className="w-10 h-10 mx-auto mb-3 opacity-25" />
                  <p className="text-sm">Нет касаний для этого контакта</p>
                </div>
              )}
            </div>
          )}

          {/* TAB: Брони из YClients */}
          {activeTab === "bookings" && (
            <div className="px-6 py-4">
              {contact?.yclientsBookings && contact.yclientsBookings.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs text-gray-400 mb-3">Данные из YClients · {contact.yclientsBookings.length} записей</p>
                  {contact.yclientsBookings.map((b, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3 bg-emerald-50 border border-emerald-100 rounded-xl">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
                        <span className="text-sm">✦</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-emerald-800 truncate">{b.serviceName || "Услуга"}</p>
                        {b.serviceCategory && <p className="text-xs text-emerald-500">{b.serviceCategory}</p>}
                      </div>
                      <div className="text-right flex-shrink-0">
                        {b.date && <p className="text-xs text-emerald-600 font-mono">{b.date.slice(5).replace("-", ".")}.{b.date.slice(0,4)}</p>}
                        <span className={`text-xs px-2 py-0.5 rounded-full ${b.status === "visited" ? "bg-green-100 text-green-600" : b.status === "cancelled" ? "bg-red-100 text-red-500" : "bg-blue-100 text-blue-600"}`}>
                          {b.status === "visited" ? "Посетил" : b.status === "cancelled" ? "Отменено" : "Запись"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-gray-400">
                  <span className="text-4xl block mb-3">📅</span>
                  <p className="text-sm">Нет данных о бронях из YClients</p>
                  <p className="text-xs mt-1">Синхронизируйте контакты через вкладку YClients</p>
                </div>
              )}
            </div>
          )}

          {/* TAB: Разведка (CallerAPI) */}
          {activeTab === "enrich" && (
            <EnrichTab contact={contact} onEnrichDone={onEnrichDone} />
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100 flex-shrink-0">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-white transition-all">Отмена</button>
          <button onClick={() => { if (validate()) onSave({ name, phone: formatPhone(phone), email, source: SOURCE_LIST.includes(source) ? source : source, notes, tags, lastInteractionAt: contact?.lastInteractionAt, yclientsBookings: contact?.yclientsBookings, hasYclientsBooking: contact?.hasYclientsBooking, yclientsVisitCount: contact?.yclientsVisitCount }); }}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm text-white font-medium bg-blue-500 hover:bg-blue-600 transition-all">
            {contact ? "Сохранить изменения" : "Добавить контакт"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Client Card ────────────────────────────────────────────────
function ClientCard({
  contact, touchTasks, calendarTasks, onEdit, onDelete, onUpdateTask, onBlacklist, onEnrich
}: {
  contact: CrmContact;
  touchTasks: TouchTask[];
  calendarTasks: import("./calendarTypes").Task[];
  onEdit: () => void;
  onDelete: () => void;
  onUpdateTask: (id: string, status: KanbanStatus) => void;
  onBlacklist: (reason: string) => void;
  onEnrich?: () => void;
}) {
  const [showBlacklistModal, setShowBlacklistModal] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [enrichLoading, setEnrichLoading] = useState(false);
  const tasks = touchTasks.filter(t => t.contactId === contact.id);
  const pending = tasks.filter(t => t.status !== "done");
  const done = tasks.filter(t => t.status === "done");
  const sorted = [...tasks].sort((a, b) => a.date.localeCompare(b.date));
  const next = pending.sort((a, b) => a.date.localeCompare(b.date))[0];

  // Last completed touch task
  const lastDone = [...done].sort((a, b) => (b.completedAt ?? b.date).localeCompare(a.completedAt ?? a.date))[0];
  // Touch number = position in full sorted schedule
  const touchIndex = (t: TouchTask) => sorted.findIndex(x => x.id === t.id) + 1;
  // Calendar task for this contact
  const clientCalTasks = calendarTasks.filter(t => t.clientId === contact.id);
  // Assignee from matching calendar task
  const getAssignee = (tt: TouchTask) => {
    const ct = clientCalTasks.find(t => t.id === tt.id);
    return ct?.assignees?.[0]?.name ?? null;
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow">
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-violet-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {contact.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 truncate">{contact.name}</p>
              <p className="text-sm text-gray-500 flex items-center gap-1"><Phone className="w-3 h-3" />{formatPhone(contact.phone)}</p>
              {contact.callerInfo?.callerName && (
                <p className="text-xs text-amber-600 flex items-center gap-1 mt-0.5">🔍 {contact.callerInfo.callerName}{contact.callerInfo.spamScore && contact.callerInfo.spamScore > 0 ? <span className="text-red-400 ml-1">⚠️ спам {contact.callerInfo.spamScore}</span> : null}</p>
              )}
            </div>
          </div>
          <div className="flex gap-1 flex-shrink-0 items-center">
            <button onClick={onEdit} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors font-medium text-xs" title="Редактировать"><Edit2 className="w-3.5 h-3.5" />Ред.</button>
            <button
              disabled={enrichLoading}
              onClick={async () => {
                if (!onEnrich) return;
                setEnrichLoading(true);
                try { await onEnrich(); } finally { setEnrichLoading(false); }
              }}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-sm ${enrichLoading ? "bg-gray-100 text-gray-400 cursor-wait" : contact.callerInfo ? "bg-amber-50 text-amber-500 hover:bg-amber-100" : "bg-gray-100 text-gray-500 hover:bg-amber-50 hover:text-amber-500"}`}
              title={contact.callerInfo ? `Обновить: ${contact.callerInfo.callerName || "данные есть"}` : "Пробить номер (CallerAPI)"}>
              {enrichLoading ? "⏳" : "🔍"}
            </button>
            <button
              onClick={() => { const url = `${window.location.origin}${window.location.pathname}?contact=${contact.id}`; navigator.clipboard.writeText(url); }}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 transition-colors" title="Скопировать ссылку">
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setShowBlacklistModal(true)} className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 bg-gray-100 hover:bg-orange-50 hover:text-orange-500 transition-colors" title="В чёрный список"><ShieldBan className="w-3.5 h-3.5" /></button>
            <button onClick={onDelete} className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 bg-gray-100 hover:bg-red-50 hover:text-red-500 transition-colors" title="Удалить"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </div>

        {/* Meta info row: created, last interaction, source */}
        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1">
          {contact.createdAt && (
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <UserPlus className="w-3 h-3" />
              {format(parseISO(contact.createdAt), "dd.MM.yyyy")}
            </span>
          )}
          {(contact.lastInteractionAt || lastDone) && (
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <Clock className="w-3 h-3 text-green-400" />
              {format(parseISO((contact.lastInteractionAt || lastDone?.completedAt || lastDone?.date)!), "dd.MM.yyyy")}
            </span>
          )}
          {(contact.yclientsVisitCount || done.length > 0) && (
            <span className="text-xs font-semibold text-violet-600 bg-violet-50 px-1.5 py-0.5 rounded-full flex items-center gap-1" title={contact.yclientsVisitCount ? "Визиты из YClients" : "Выполненные касания"}>
              <Phone className="w-3 h-3" />{contact.yclientsVisitCount ?? done.length} визитов
            </span>
          )}
          {contact.hasYclientsBooking && (
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full flex items-center gap-1">
              📅 Бронь
            </span>
          )}
        </div>
        {(contact.email || contact.source) && (
          <div className="mt-1.5 space-y-0.5">
            {contact.source && (
              <p className="text-xs text-gray-500 flex items-center gap-1.5">
                <span className="text-gray-400">📍</span>
                {contact.source}
              </p>
            )}
            {contact.email && <p className="text-xs text-gray-500 flex items-center gap-1.5"><Mail className="w-3 h-3" />{contact.email}</p>}
          </div>
        )}
        {/* YClients booking info */}
        {contact.yclientsBookings && contact.yclientsBookings.length > 0 && (
          <div className="mt-2 space-y-1">
            {contact.yclientsBookings.slice(0, 2).map((b, i) => (
              <div key={i} className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-1.5">
                <span className="text-emerald-400">✦</span>
                <span className="font-medium truncate">{b.serviceName || b.serviceCategory || "Услуга"}</span>
                {b.serviceCategory && b.serviceName && <span className="text-emerald-400 truncate">· {b.serviceCategory}</span>}
                {b.date && <span className="ml-auto text-emerald-500 flex-shrink-0">{b.date.slice(5).replace("-", ".")}</span>}
              </div>
            ))}
            {contact.yclientsBookings.length > 2 && (
              <p className="text-xs text-gray-400 px-2">+{contact.yclientsBookings.length - 2} бронирований</p>
            )}
          </div>
        )}

        {contact.tags && contact.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {contact.tags.map(tag => (
              <span key={tag} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded text-xs">#{tag}</span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span className="flex items-center gap-1"><Clock className="w-3 h-3 text-orange-400" />{pending.length} звонков</span>
            <span className="flex items-center gap-1"><Check className="w-3 h-3 text-green-500" />{done.length} выполнено</span>
          </div>
          {next && (
            <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              След: {format(parseISO(next.date), "dd.MM")}
            </span>
          )}
        </div>

        {/* Activity info: last done + next */}
        {(lastDone || next) && (
          <div className="mt-2 space-y-1.5">
            {lastDone && (
              <div className="flex gap-2 px-3 py-2 bg-green-50 rounded-xl">
                <Check className="w-3.5 h-3.5 text-green-500 flex-shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-green-700">Последнее касание</span>
                    <span className="text-xs text-green-500 font-mono">#{touchIndex(lastDone)}</span>
                    <span className="text-xs text-gray-400">{format(parseISO(lastDone.completedAt ?? lastDone.date), "dd.MM.yyyy")}</span>
                    {getAssignee(lastDone) && (
                      <span className="text-xs px-1.5 py-0.5 bg-green-100 text-green-700 rounded-full">{getAssignee(lastDone)}</span>
                    )}
                  </div>
                  {lastDone.notes && (
                    <p className="text-xs text-gray-500 mt-0.5 truncate" title={lastDone.notes}>💬 {lastDone.notes}</p>
                  )}
                  {!lastDone.notes && (
                    <p className="text-xs text-gray-400 mt-0.5 truncate">{lastDone.title}</p>
                  )}
                </div>
              </div>
            )}
            {next && (
              <div className="flex gap-2 px-3 py-2 bg-blue-50 rounded-xl">
                <Calendar className="w-3.5 h-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-blue-700">Следующее касание</span>
                    <span className="text-xs text-blue-500 font-mono">#{touchIndex(next)}</span>
                    <span className="text-xs text-gray-500">{format(parseISO(next.date), "dd.MM.yyyy")}</span>
                    {getAssignee(next) && (
                      <span className="text-xs px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded-full">{getAssignee(next)}</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5 truncate">{next.title}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Task history toggle */}
      {tasks.length > 0 && (
        <>
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full px-4 py-2 bg-gray-50 border-t border-gray-100 text-xs text-gray-500 font-medium flex items-center justify-between hover:bg-gray-100 transition-colors"
          >
            <span className="flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" />История касаний ({tasks.length})</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {expanded && (
            <div className="max-h-64 overflow-y-auto">
              {tasks.sort((a, b) => a.date.localeCompare(b.date)).map(task => {
                const col = KANBAN_COLUMNS.find(c => c.id === task.status);
                const d = parseISO(task.date);
                return (
                  <div key={task.id} className="px-4 py-2.5 border-t border-gray-50 flex items-center justify-between gap-2 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: col?.color }} />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-gray-700 truncate">{task.title}</p>
                        <p className="text-xs text-gray-400">{d.getDate()} {RU_MONTHS_SHORT[d.getMonth()]} {d.getFullYear()}</p>
                      </div>
                    </div>
                    <select
                      value={task.status}
                      onChange={e => onUpdateTask(task.id, e.target.value as KanbanStatus)}
                      className="text-xs border border-gray-200 rounded-lg px-2 py-1 outline-none bg-white cursor-pointer flex-shrink-0"
                      style={{ color: col?.color }}
                    >
                      {KANBAN_COLUMNS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Blacklist modal */}
      {showBlacklistModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center">
                <ShieldBan className="w-5 h-5 text-orange-500" />
              </div>
              <div>
                <p className="font-semibold text-gray-900">В чёрный список</p>
                <p className="text-xs text-gray-400">{contact.name}</p>
              </div>
            </div>
            <label className="block text-sm text-gray-600 mb-1.5 font-medium">Причина (необязательно)</label>
            <textarea
              value={blacklistReason}
              onChange={e => setBlacklistReason(e.target.value)}
              placeholder="Спамит, грубит, не перезванивает..."
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-orange-400 focus:bg-white transition-all resize-none mb-4"
            />
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-4 flex gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-700">Все будущие задачи «к выполнению» будут сняты из канбана и календаря.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setShowBlacklistModal(false); setBlacklistReason(""); }}
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                Отмена
              </button>
              <button onClick={() => { onBlacklist(blacklistReason); setShowBlacklistModal(false); setBlacklistReason(""); }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-medium hover:bg-orange-600 transition-colors flex items-center justify-center gap-1.5">
                <ShieldBan className="w-3.5 h-3.5" />
                Внести
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ── EnrichTab — CallerAPI phone lookup ───────────────────────────
function EnrichTab({ contact, onEnrichDone }: { contact: CrmContact | null; onEnrichDone?: (data: CrmContact["callerInfo"]) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(contact?.callerInfo ?? null);

  const run = async () => {
    if (!contact) return;
    setLoading(true); setError("");
    try {
      const res = await fetch(`/api/enrich/${contact.id}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка запроса");
      setResult(json.data);
      onEnrichDone?.(json.data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-6 py-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-gray-800 text-sm">Разведка номера</h3>
          <p className="text-xs text-gray-400 mt-0.5">Данные из CallerAPI — имя, оператор, спам-рейтинг</p>
        </div>
        <button onClick={run} disabled={loading}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${loading ? "bg-gray-100 text-gray-400 cursor-wait" : "bg-amber-500 hover:bg-amber-600 text-white"}`}>
          {loading ? "⏳ Запрос..." : "🔍 Пробить номер"}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
          <span>⚠️</span> {error}
        </div>
      )}

      {result ? (
        <div className="space-y-3">
          {/* Photo + name row */}
          <div className="flex items-center gap-4 p-4 bg-amber-50 border border-amber-100 rounded-xl">
            {result.photo ? (
              <img src={result.photo} alt="Фото" className="w-16 h-16 rounded-full object-cover border-2 border-amber-200 flex-shrink-0" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0 text-2xl">📞</div>
            )}
            <div>
              <p className="font-bold text-gray-900 text-base">{result.callerName || "Имя не найдено"}</p>
              {result.provider && <p className="text-sm text-gray-500 mt-0.5">📡 {result.provider}</p>}
              {result.enrichedAt && <p className="text-xs text-gray-400 mt-1">Обновлено: {format(new Date(result.enrichedAt), "dd.MM.yyyy HH:mm")}</p>}
            </div>
          </div>

          {/* Spam score */}
          {(result.spamScore ?? 0) > 0 ? (
            <div className="flex items-center gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl">
              <span className="text-xl">⚠️</span>
              <div>
                <p className="text-sm font-semibold text-red-700">Спам-рейтинг: {result.spamScore}</p>
                <p className="text-xs text-red-500">Номер отмечен как спам другими пользователями</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 px-4 py-3 bg-green-50 border border-green-100 rounded-xl">
              <span className="text-xl">✅</span>
              <p className="text-sm text-green-700">Спам-жалоб не обнаружено</p>
            </div>
          )}

          {/* Raw provider info */}
          {result.raw && (
            <details className="text-xs text-gray-400">
              <summary className="cursor-pointer hover:text-gray-600 select-none">Показать сырые данные API</summary>
              <pre className="mt-2 p-3 bg-gray-50 rounded-xl overflow-auto max-h-48 text-gray-600 text-xs">
                {JSON.stringify(result.raw, null, 2)}
              </pre>
            </details>
          )}
        </div>
      ) : (
        <div className="text-center py-12 text-gray-400">
          <span className="text-5xl block mb-3">🔍</span>
          <p className="text-sm font-medium text-gray-500">Данных нет</p>
          <p className="text-xs mt-1">Нажмите «Пробить номер» для поиска по базам CallerAPI</p>
        </div>
      )}
    </div>
  );
}

// ── Main CRM View ──────────────────────────────────────────────

// ── Bulk Communication Task Modal ────────────────────────────────
const COMM_CHANNELS = [
  { id: "telegram", label: "Telegram", icon: "✈️" },
  { id: "whatsapp", label: "WhatsApp", icon: "💬" },
  { id: "vk", label: "ВКонтакте", icon: "🔵" },
  { id: "instagram", label: "Instagram", icon: "📸" },
  { id: "call", label: "Позвонить", icon: "📞" },
];

function BulkTaskModal({
  selectedCount, contacts, onApply, onClose
}: {
  selectedCount: number;
  contacts: CrmContact[];
  onApply: (task: { message: string; date: string; time: string; channel: string; assignee: string }) => void;
  onClose: () => void;
}) {
  const tomorrow = dateToStr(addDays(new Date(), 1));
  const [message, setMessage] = useState("");
  const [date, setDate] = useState(tomorrow);
  const [time, setTime] = useState("10:00");
  const [channel, setChannel] = useState("call");
  const [assignee, setAssignee] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Build hours list 10:00—22:00
  const hours = Array.from({ length: 13 }, (_, i) => {
    const h = 10 + i;
    return `${String(h).padStart(2, "0")}:00`;
  });

  const validate = () => {
    const e: Record<string, string> = {};
    if (!message.trim()) e.message = "Введите текст задачи";
    if (!date) e.date = "Выберите дату";
    if (date < tomorrow.slice(0, 10) && date < dateToStr(new Date())) e.date = "Дата должна быть в будущем";
    setErrors(e);
    return !Object.keys(e).length;
  };

  const channelLabel = COMM_CHANNELS.find(c => c.id === channel)?.label ?? channel;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-gray-900 text-base">Массовая задача</h2>
            <p className="text-xs text-gray-400 mt-0.5">Назначить {selectedCount} контактам</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* Channel */}
          <div>
            <label className="block text-xs text-gray-500 mb-2 font-semibold uppercase tracking-wide">Канал связи</label>
            <div className="grid grid-cols-5 gap-2">
              {COMM_CHANNELS.map(ch => (
                <button key={ch.id} onClick={() => setChannel(ch.id)}
                  className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border-2 text-xs font-medium transition-all ${channel === ch.id ? "border-blue-500 bg-blue-50 text-blue-700" : "border-gray-200 text-gray-600 hover:border-gray-300"}`}>
                  <span className="text-lg">{ch.icon}</span>
                  <span>{ch.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Message */}
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Текст задачи *</label>
            <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3}
              placeholder={`Например: ${channelLabel} — напомнить о записи, предложить акцию...`}
              className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all resize-none ${errors.message ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white"}`} />
            {errors.message && <p className="text-red-500 text-xs mt-1">{errors.message}</p>}
          </div>

          {/* Date + Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Дата *</label>
              <input type="date" value={date} min={dateToStr(new Date())} onChange={e => setDate(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition-all ${errors.date ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50 focus:border-blue-400 focus:bg-white"}`} />
              {errors.date && <p className="text-red-500 text-xs mt-1">{errors.date}</p>}
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Время</label>
              <select value={time} onChange={e => setTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all">
                {hours.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
          </div>

          {/* Assignee */}
          <div>
            <label className="block text-xs text-gray-500 mb-1.5 font-semibold uppercase tracking-wide">Ответственный <span className="text-gray-400 font-normal normal-case">(необязательно)</span></label>
            <input value={assignee} onChange={e => setAssignee(e.target.value)}
              placeholder="Имя сотрудника..."
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all" />
          </div>

          {/* Summary */}
          <div className="bg-blue-50 rounded-xl px-4 py-3 text-xs text-blue-700">
            <strong>{selectedCount}</strong> контактам будет создана задача:<br />
            <span className="text-blue-600">{COMM_CHANNELS.find(c => c.id === channel)?.icon} {channelLabel}</span>
            {message && <> · <span className="truncate">{message.slice(0, 40)}{message.length > 40 ? "..." : ""}</span></>}
            {" · "}{date} в {time}
            {assignee && <> · ответ: <strong>{assignee}</strong></>}
          </div>
        </div>

        <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-white transition-all">Отмена</button>
          <button onClick={() => { if (validate()) onApply({ message, date, time, channel, assignee }); }}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm text-white font-semibold bg-blue-500 hover:bg-blue-600 transition-all">
            Создать задачи ({selectedCount})
          </button>
        </div>
      </div>
    </div>
  );
}

export function CrmView({ contacts, touchTasks, calendarTasks = [], touchSettings, maxDailyCommTasks = 50, calendarTasksForLoad = [], onContactsChange, onTouchTasksChange, onAddToCalendar }: CrmViewProps) {
  const activeTouchDays = (touchSettings ?? defaultTouchSettings()).filter(s => s.enabled);
  const [search, setSearch] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [filterCategory, setFilterCategory] = useState("");
  const [filterService, setFilterService] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<CrmContact | null>(null);
  const [importError, setImportError] = useState("");
  const [bulkTaskModal, setBulkTaskModal] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Bulk selection ──────────────────────────────────────────
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleSelectContact = (id: string) => setSelectedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const selectAllVisible = () => setSelectedIds(new Set(filtered.map(c => c.id)));
  const clearSelection = () => { setSelectedIds(new Set()); setSelectMode(false); };
  const deleteSelected = () => {
    if (!window.confirm(`Удалить ${selectedIds.size} контактов и все их задачи?`)) return;
    const ids = selectedIds;
    onContactsChange(contacts.filter(c => !ids.has(c.id)));
    onTouchTasksChange(touchTasks.filter(t => !ids.has(t.contactId)));
    clearSelection();
  };

  const handleEnrich = async (contactId: string) => {
    try {
      const res = await fetch(`/api/enrich/${contactId}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка");
      // Merge callerInfo into contact in state
      onContactsChange(contacts.map(c =>
        c.id === contactId ? { ...c, callerInfo: json.data } : c
      ));
    } catch (e: unknown) {
      alert("Ошибка CallerAPI: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  const handleBulkTask = (taskParams: { message: string; date: string; time: string; channel: string; assignee: string }) => {
    const channelLabel = { telegram: "Telegram", whatsapp: "WhatsApp", vk: "ВКонтакте", instagram: "Instagram", call: "Позвонить" }[taskParams.channel] ?? taskParams.channel;
    const selectedContacts = contacts.filter(c => selectedIds.has(c.id));
    const newTouchTasks: TouchTask[] = [];
    selectedContacts.forEach(contact => {
      const tt: TouchTask = {
        id: genId(),
        contactId: contact.id,
        title: `${channelLabel} — ${contact.name}: ${taskParams.message.slice(0, 60)}`,
        date: taskParams.date,
        status: "todo",
        notes: `${channelLabel} · ${taskParams.time}${taskParams.assignee ? ` · ${taskParams.assignee}` : ""}
${taskParams.message}`,
      };
      newTouchTasks.push(tt);
      onAddToCalendar({
        id: tt.id,
        title: tt.title,
        startDate: taskParams.date,
        endDate: taskParams.date,
        color: taskParams.channel === "call" ? "#10B981" : taskParams.channel === "telegram" ? "#3B82F6" : taskParams.channel === "whatsapp" ? "#22C55E" : taskParams.channel === "instagram" ? "#EC4899" : "#8B5CF6",
        category: channelLabel,
        description: `${taskParams.message}

Время: ${taskParams.time}${taskParams.assignee ? `
Ответственный: ${taskParams.assignee}` : ""}`,
        tags: ["crm", taskParams.channel],
        isCommunication: true,
        status: "todo",
        clientId: contact.id,
        assignees: taskParams.assignee ? [{ id: genId(), name: taskParams.assignee, color: "#3B82F6" }] : undefined,
      });
    });
    onTouchTasksChange([...touchTasks, ...newTouchTasks]);
    setBulkTaskModal(false);
    clearSelection();
    alert(`✅ Создано ${newTouchTasks.length} задач на ${taskParams.date} в ${taskParams.time}`);
  };

  // Derive unique categories and services from all contacts' bookings
  const allCategories = Array.from(new Set(
    contacts.flatMap(c => (c.yclientsBookings ?? []).map(b => b.serviceCategory).filter(Boolean) as string[])
  )).sort();
  const allServices = Array.from(new Set(
    contacts.flatMap(c => (c.yclientsBookings ?? [])
      .filter(b => !filterCategory || b.serviceCategory === filterCategory)
      .map(b => b.serviceName).filter(Boolean) as string[])
  )).sort();

  const filtered = contacts.filter(c => {
    if (c.isBlacklisted) return false;
    const matchSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      (c.source ?? "").toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (filterFrom || filterTo) {
      const from = filterFrom || "0000-01-01";
      const to = filterTo || "9999-12-31";
      const hasTouchInRange = touchTasks.some(t =>
        t.contactId === c.id && t.date >= from && t.date <= to
      );
      if (!hasTouchInRange) return false;
    }
    if (filterCategory) {
      const has = (c.yclientsBookings ?? []).some(b => b.serviceCategory === filterCategory);
      if (!has) return false;
    }
    if (filterService) {
      const has = (c.yclientsBookings ?? []).some(b => b.serviceName === filterService);
      if (!has) return false;
    }
    return true;
  });

  const handleSaveContact = (data: Omit<CrmContact, "id" | "createdAt">) => {
    if (editingContact) {
      onContactsChange(contacts.map(c => c.id === editingContact.id ? { ...data, id: editingContact.id, createdAt: editingContact.createdAt } : c));
    } else {
      const newContact: CrmContact = { ...data, id: genId(), createdAt: dateToStr(new Date()) };
      onContactsChange([...contacts, newContact]);
      // Auto-create touch tasks
      createTouchTasksForContact(newContact);
    }
    setModalOpen(false);
    setEditingContact(null);
  };

  const createTouchTasksForContact = (contact: CrmContact) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Build existing daily comm load
    const existingLoad: Record<string, number> = {};
    calendarTasksForLoad.filter(t => t.isCommunication && t.status !== "deleted" as KanbanStatus).forEach(t => {
      existingLoad[t.startDate] = (existingLoad[t.startDate] || 0) + 1;
    });

    const scheduled = scheduleTouchTasks({
      contacts: [contact],
      activeTouchDays,
      existingCommTasksByDate: existingLoad,
      maxPerDay: maxDailyCommTasks,
      today,
    });

    const newTasks: TouchTask[] = scheduled.map(s => ({
      id: genId(),
      contactId: s.contactId,
      title: `Касание #${s.touchIndex} (день ${s.day}) — ${contact.name}`,
      date: s.date,
      status: "todo" as KanbanStatus,
      notes: s.message || undefined,
    }));
    onTouchTasksChange([...touchTasks, ...newTasks]);

    // Add to calendar as tasks
    newTasks.forEach(tt => {
      onAddToCalendar({
        id: tt.id,
        title: tt.title,
        startDate: tt.date,
        endDate: tt.date,
        color: "#06B6D4",
        category: "CRM звонок",
        description: `Плановый звонок клиенту ${contact.name} (${contact.phone})`,
        tags: ["crm", "звонок"],
        isCommunication: true,
        status: "todo",
        clientId: contact.id,
      });
    });
  };

  const handleDeleteContact = (id: string) => {
    onContactsChange(contacts.filter(c => c.id !== id));
    onTouchTasksChange(touchTasks.filter(t => t.contactId !== id));
  };

  const handleBlacklist = (contactId: string, reason: string) => {
    const today = new Date().toISOString().slice(0, 10);
    // Mark contact as blacklisted
    onContactsChange(contacts.map(c =>
      c.id === contactId
        ? { ...c, isBlacklisted: true, blacklistReason: reason, blacklistedAt: today }
        : c
    ));
    // Move all future pending touch tasks to "deleted" status
    onTouchTasksChange(touchTasks.map(t =>
      t.contactId === contactId && t.status === "todo" && t.date >= today
        ? { ...t, status: "deleted" as KanbanStatus }
        : t
    ));
  };

  const handleUpdateTask = (taskId: string, status: KanbanStatus) => {
    const today = dateToStr(new Date());
    onTouchTasksChange(touchTasks.map(t =>
      t.id === taskId ? { ...t, status, completedAt: status === "done" ? today : undefined } : t
    ));
    // Update lastInteractionAt on the contact
    if (status === "done") {
      const task = touchTasks.find(t => t.id === taskId);
      if (task) {
        onContactsChange(contacts.map(c =>
          c.id === task.contactId ? { ...c, lastInteractionAt: today } : c
        ));
      }
    }
  };

  // CSV Import
  const handleCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError("");
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) { setImportError("CSV файл пуст или содержит только заголовок"); return; }

        // ── Определяем разделитель автоматически ──────────────
        // Считаем вхождения ; , \t в первой строке и берём победителя
        const firstLine = lines[0];
        const counts = {
          ";": (firstLine.match(/;/g) || []).length,
          ",": (firstLine.match(/,/g) || []).length,
          "\t": (firstLine.match(/\t/g) || []).length,
        };
        const sep = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];

        // ── Умный парсер одной строки CSV ─────────────────────
        // Корректно обрабатывает поля в кавычках, содержащие разделитель
        function parseLine(line: string): string[] {
          const result: string[] = [];
          let field = "";
          let inQuotes = false;
          for (let ci = 0; ci < line.length; ci++) {
            const ch = line[ci];
            if (ch === '"') {
              if (inQuotes && line[ci + 1] === '"') { field += '"'; ci++; }
              else inQuotes = !inQuotes;
            } else if (!inQuotes && line.slice(ci, ci + sep.length) === sep) {
              result.push(field.trim());
              field = "";
              ci += sep.length - 1;
            } else {
              field += ch;
            }
          }
          result.push(field.trim());
          return result;
        }

        const header = parseLine(lines[0]).map(h => h.toLowerCase().replace(/"/g, "").trim());
        const phoneIdx = header.findIndex(h => h.includes("phone") || h.includes("телефон") || h.includes("номер") || h === "tel");
        const nameIdx  = header.findIndex(h => h.includes("name") || h.includes("имя") || h.includes("фио") || h.includes("контакт"));
        const emailIdx = header.findIndex(h => h.includes("email") || h.includes("почта") || h.includes("mail"));
        const companyIdx = header.findIndex(h => h.includes("company") || h.includes("компания") || h.includes("организация") || h.includes("фирма"));

        if (phoneIdx === -1) {
          setImportError(`Не найдена колонка с телефоном. Обнаружены колонки: ${header.join(", ")}. Ожидается: phone / телефон / номер`);
          return;
        }

        const newContacts: CrmContact[] = [];
        const newTouchTasks: TouchTask[] = [];
        const today = new Date(); today.setHours(0, 0, 0, 0);

        for (let i = 1; i < lines.length; i++) {
          const cols = parseLine(lines[i]);
          const rawPhone = cols[phoneIdx]?.trim();
          if (!rawPhone) continue;
          const phone = formatPhone(rawPhone);

          const existing = contacts.find(c => c.phone === phone);
          if (existing) continue; // skip duplicates

          const name = nameIdx >= 0 ? cols[nameIdx]?.trim() : `Контакт ${phone}`;
          const contact: CrmContact = {
            id: genId(),
            name: name || `Контакт ${phone}`,
            phone,
            email: emailIdx >= 0 ? cols[emailIdx]?.trim() : undefined,
            company: companyIdx >= 0 ? cols[companyIdx]?.trim() : undefined,
            createdAt: dateToStr(today),
          };
          newContacts.push(contact);

        }

        if (newContacts.length === 0) { setImportError("Нет новых контактов для импорта (все дубликаты)"); return; }

        // Build existing daily comm load
        const existingLoad: Record<string, number> = {};
        calendarTasksForLoad.filter(t => t.isCommunication && t.status !== "deleted" as KanbanStatus).forEach(t => {
          existingLoad[t.startDate] = (existingLoad[t.startDate] || 0) + 1;
        });

        // Smart schedule — respect daily limit, overflow to next days
        const scheduled = scheduleTouchTasks({
          contacts: newContacts,
          activeTouchDays,
          existingCommTasksByDate: existingLoad,
          maxPerDay: maxDailyCommTasks,
          today,
        });

        const finalTouchTasks: TouchTask[] = scheduled.map(s => ({
          id: genId(),
          contactId: s.contactId,
          title: `Касание #${s.touchIndex} (день ${s.day}) — ${newContacts.find(c => c.id === s.contactId)!.name}`,
          date: s.date,
          status: "todo",
          notes: s.message || undefined,
        }));

        onContactsChange([...contacts, ...newContacts]);

        // Add touch tasks + calendar tasks
        finalTouchTasks.forEach(tt => {
          const contact = newContacts.find(c => c.id === tt.contactId)!;
          onAddToCalendar({
            id: tt.id,
            title: tt.title,
            startDate: tt.date,
            endDate: tt.date,
            color: "#06B6D4",
            category: "CRM звонок",
            description: `Плановый звонок: ${contact.name} (${contact.phone})`,
            tags: ["crm", "звонок"],
            isCommunication: true,
            status: "todo" as KanbanStatus,
            clientId: contact.id,
          });
        });
        onTouchTasksChange([...touchTasks, ...finalTouchTasks]);

        const overflow = scheduled.filter(s => s.date !== dateToStr(addDays(today, s.day))).length;
        alert(`Импортировано ${newContacts.length} контактов. Создано ${finalTouchTasks.length} задач на обзвон.${overflow > 0 ? `
⚠️ ${overflow} задач перенесено на другие дни из-за лимита ${maxDailyCommTasks}/день.` : ""}`);
      } catch {
        setImportError("Ошибка разбора CSV файла");
      }
    };
    reader.readAsText(file, "utf-8");
    if (fileRef.current) fileRef.current.value = "";
  };

  const totalPending = touchTasks.filter(t => t.status !== "done").length;
  const totalDone = touchTasks.filter(t => t.status === "done").length;
  const overdueCount = touchTasks.filter(t => t.status !== "done" && t.date < dateToStr(new Date())).length;

  return (
    <div className="flex-1 overflow-auto bg-slate-50">
      {/* CRM Header */}
      <div className="bg-white border-b border-gray-200 px-5 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-gray-900 font-bold text-lg flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-500" />
              CRM — Клиентская база
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {contacts.length} контактов · {totalPending} звонков ожидает · {totalDone} выполнено
              {overdueCount > 0 && <span className="text-red-500 ml-2">· {overdueCount} просрочено!</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Импорт CSV
            </button>
            <button
              onClick={() => { setEditingContact(null); setModalOpen(true); }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Добавить
            </button>
          </div>
        </div>

        {importError && (
          <div className="mt-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 flex items-center justify-between">
            {importError}
            <button onClick={() => setImportError("")}><X className="w-4 h-4" /></button>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Поиск по имени, телефону, компании..."
              className="flex-1 text-sm bg-transparent outline-none" />
            {search && <button onClick={() => setSearch("")} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>}
          </div>
          <button onClick={() => setShowDateFilter(p => !p)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm transition-colors ${showDateFilter || filterFrom || filterTo ? "bg-blue-50 border-blue-300 text-blue-600" : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
            <Filter className="w-3.5 h-3.5" />
            Период звонков
            {(filterFrom || filterTo) && <span className="w-2 h-2 rounded-full bg-blue-500" />}
          </button>
          {(filterFrom || filterTo) && (
            <button onClick={() => { setFilterFrom(""); setFilterTo(""); }}
              className="flex items-center gap-1 px-2.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-500 text-sm hover:bg-red-100">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {(filterFrom || filterTo) && (
            <span className="text-xs text-blue-600 font-medium">{filtered.length} из {contacts.length} контактов</span>
          )}

          {/* Select mode toggle */}
          <button
            onClick={() => { setSelectMode(p => !p); if (selectMode) clearSelection(); }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ml-auto ${
              selectMode ? "bg-violet-50 border-violet-300 text-violet-600" : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            Выбрать
            {selectedIds.size > 0 && (
              <span className="bg-violet-500 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">{selectedIds.size}</span>
            )}
          </button>
        </div>

        {/* Selection action bar */}
        {selectMode && (
          <div className="mt-2 flex items-center gap-2 px-4 py-2.5 bg-violet-600 rounded-xl text-white text-sm flex-wrap">
            <button
              onClick={selectAllVisible}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 transition-colors font-medium text-sm"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Выбрать все ({filtered.length})
            </button>
            {selectedIds.size > 0 ? (
              <span className="text-white/80 text-xs">Выбрано: <strong className="text-white">{selectedIds.size}</strong></span>
            ) : (
              <span className="text-white/60 text-xs">Нажмите на карточку чтобы выбрать</span>
            )}
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={() => setBulkTaskModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 transition-colors font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Назначить задачу
                </button>
                <button
                  onClick={deleteSelected}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-600 transition-colors font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Удалить ({selectedIds.size})
                </button>
              </div>
            )}
            <button onClick={clearSelection} className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-xs">✕ Отмена</button>
          </div>
        )}

        {showDateFilter && (
          <div className="mt-2 flex items-center gap-3 p-3 bg-blue-50 rounded-xl border border-blue-100">
            <span className="text-xs text-blue-700 font-medium whitespace-nowrap">Период звонков:</span>
            <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-sm bg-white outline-none focus:border-blue-400" />
            <span className="text-gray-400 text-sm">—</span>
            <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-sm bg-white outline-none focus:border-blue-400" />
            <span className="text-xs text-blue-500">Показывает контакты с касаниями в выбранном периоде</span>
          </div>
        )}

        {/* Category / Service filters */}
        {allCategories.length > 0 && (
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <span className="text-xs text-gray-500 font-medium flex-shrink-0">Услуги YClients:</span>
            <select value={filterCategory} onChange={e => { setFilterCategory(e.target.value); setFilterService(""); }}
              className={`px-3 py-1.5 rounded-xl border text-sm outline-none transition-colors ${filterCategory ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-white text-gray-600"}`}>
              <option value="">Все категории</option>
              {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filterService} onChange={e => setFilterService(e.target.value)}
              className={`px-3 py-1.5 rounded-xl border text-sm outline-none transition-colors ${filterService ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-white text-gray-600"}`}>
              <option value="">Все услуги</option>
              {allServices.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {(filterCategory || filterService) && (
              <button onClick={() => { setFilterCategory(""); setFilterService(""); }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-500 text-sm hover:bg-red-100">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {(filterCategory || filterService) && (
              <span className="text-xs text-emerald-600 font-medium">{filtered.length} контактов</span>
            )}
          </div>
        )}

        {/* CSV format hint */}
        <div className="mt-2 px-3 py-2 bg-blue-50 rounded-xl text-xs text-blue-600">
          💡 Разделитель определяется автоматически (<strong>;</strong> или <strong>,</strong> или Tab). Колонки: <strong>phone/телефон</strong>, <strong>name/имя</strong> (опц.), <strong>email</strong>, <strong>company/компания</strong>. Задачи на обзвон — 2 года.
        </div>
      </div>

      {/* Contact Grid */}
      <div className="p-5">
        {filtered.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-25" />
            <p className="text-sm">{search ? "Контакты не найдены" : "Нет контактов. Добавьте вручную или импортируйте CSV"}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map(contact => {
              const isSelected = selectedIds.has(contact.id);
              return (
                <div key={contact.id} className="relative" onClick={selectMode ? () => toggleSelectContact(contact.id) : undefined}>
                  {/* Selection overlay */}
                  {selectMode && (
                    <div className={`absolute inset-0 rounded-2xl z-10 pointer-events-none transition-all ${isSelected ? "ring-2 ring-violet-500 bg-violet-500/10" : "ring-1 ring-gray-300 hover:ring-violet-300"}`} />
                  )}
                  {/* Checkbox badge */}
                  {selectMode && (
                    <div className={`absolute top-3 left-3 z-20 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${isSelected ? "bg-violet-500 border-violet-500" : "bg-white border-gray-300"}`}>
                      {isSelected && <span className="text-white text-xs leading-none font-bold">✓</span>}
                    </div>
                  )}
                  <div className={selectMode ? "pointer-events-none" : ""}>
                    <ClientCard
                      contact={contact}
                      touchTasks={touchTasks.filter(t => t.contactId === contact.id)}
                      calendarTasks={calendarTasks}
                      onBlacklist={(reason) => handleBlacklist(contact.id, reason)}
                      onEdit={() => { setEditingContact(contact); setModalOpen(true); }}
                      onDelete={() => handleDeleteContact(contact.id)}
                      onUpdateTask={handleUpdateTask}
                      onEnrich={() => handleEnrich(contact.id)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen && (
        <ContactModal
          contact={editingContact}
          touchTasks={touchTasks}
          calendarTasks={calendarTasks}
          onSave={handleSaveContact}
          onClose={() => { setModalOpen(false); setEditingContact(null); }}
          onEnrichDone={(data) => {
            if (editingContact) {
              onContactsChange(contacts.map(c =>
                c.id === editingContact.id ? { ...c, callerInfo: data } : c
              ));
            }
          }}
        />
      )}
      {bulkTaskModal && (
        <BulkTaskModal
          selectedCount={selectedIds.size}
          contacts={contacts.filter(c => selectedIds.has(c.id))}
          onApply={handleBulkTask}
          onClose={() => setBulkTaskModal(false)}
        />
      )}
    </div>
  );
}

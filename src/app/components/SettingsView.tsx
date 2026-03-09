import { useState } from "react";
import {
  Settings, Save, RotateCcw, Check, Plus, Trash2, X,
  Phone, Calendar, ChevronDown, ChevronUp, Info
} from "lucide-react";
import {
  TouchSetting, HolidaySetting, DEFAULT_TOUCH_DAYS,
  defaultTouchSettings, defaultHolidays,
} from "./calendarTypes";

function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

interface SettingsViewProps {
  onOpenYClients?: () => void;
  onBackup?: () => void;
  onRestore?: () => void;
  maxDailyCommTasks?: number;
  onChangeMaxDailyCommTasks?: (n: number) => void;
  touchSettings: TouchSetting[];
  holidays: HolidaySetting[];
  onChangeTouch: (s: TouchSetting[]) => void;
  onChangeHolidays: (h: HolidaySetting[]) => void;
  onOpenBlacklist?: () => void;
}

// ── Checkbox row ──────────────────────────────────────────────
function TouchRow({
  s, onToggle, onMessage, onDelete, isCustom
}: {
  s: TouchSetting; onToggle: () => void;
  onMessage: (v: string) => void; onDelete: () => void;
  isCustom?: boolean;
}) {
  const label =
    s.day === 1 ? "завтра" :
    s.day < 7   ? `через ${s.day} дня` :
    s.day === 7 ? "через неделю" :
    s.day < 30  ? `через ${s.day} дн.` :
    s.day < 60  ? `через ${Math.round(s.day / 7)} нед.` :
    s.day < 365 ? `через ${Math.round(s.day / 30)} мес.` :
                  `через ${Math.round(s.day / 365)} г.`;

  return (
    <div className={`transition-colors ${s.enabled ? "bg-white" : "bg-gray-50/60"}`}>
      <div className="flex items-start gap-3 px-4 py-3 group">
        {/* Checkbox */}
        <button
          onClick={onToggle}
          className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-0.5 border-2 transition-all ${
            s.enabled ? "bg-blue-500 border-blue-500 text-white" : "border-gray-300 bg-white hover:border-blue-400"
          }`}
        >
          {s.enabled && <Check className="w-3 h-3" />}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-sm font-semibold ${s.enabled ? "text-gray-800" : "text-gray-400"}`}>
              День {s.day}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              s.enabled ? "bg-blue-100 text-blue-600" : "bg-gray-100 text-gray-400"
            }`}>{label}</span>
            {isCustom && (
              <span className="text-xs px-1.5 py-0.5 bg-violet-100 text-violet-600 rounded-full">своя</span>
            )}
          </div>

          {s.enabled && (
            <input
              value={s.message}
              onChange={e => onMessage(e.target.value)}
              placeholder={`Шаблон сообщения для дня ${s.day}… (оставьте пустым для стандартного)`}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-blue-400 focus:bg-white transition-all"
              style={{ fontSize: "13px" }}
            />
          )}
        </div>

        {isCustom && (
          <button
            onClick={onDelete}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0 mt-0.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

// ── Holiday row ──────────────────────────────────────────────
function HolidayRow({
  h, onChange, onDelete
}: {
  h: HolidaySetting; onChange: (updated: HolidaySetting) => void; onDelete: () => void;
}) {
  return (
    <div className={`transition-colors group ${h.enabled ? "bg-white" : "bg-gray-50/60"}`}>
      <div className="flex items-start gap-3 px-4 py-3">
        {/* Checkbox */}
        <button
          onClick={() => onChange({ ...h, enabled: !h.enabled })}
          className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-1 border-2 transition-all ${
            h.enabled ? "bg-orange-400 border-orange-400 text-white" : "border-gray-300 bg-white hover:border-orange-300"
          }`}
        >
          {h.enabled && <Check className="w-3 h-3" />}
        </button>

        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {/* Date (MM-DD) */}
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Дата (ежегодно)</label>
            <input
              type="text"
              value={h.date}
              onChange={e => onChange({ ...h, date: e.target.value })}
              placeholder="ММ-ДД, напр. 01-01"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-orange-400 focus:bg-white transition-all"
            />
          </div>
          {/* Name */}
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Название праздника</label>
            <input
              type="text"
              value={h.name}
              onChange={e => onChange({ ...h, name: e.target.value })}
              placeholder="Новый год"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-orange-400 focus:bg-white transition-all"
            />
          </div>
          {/* Message */}
          <div>
            <label className="text-xs text-gray-400 mb-1 block">Текст сообщения</label>
            <input
              type="text"
              value={h.message}
              onChange={e => onChange({ ...h, message: e.target.value })}
              placeholder="С праздником! {{name}}"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-orange-400 focus:bg-white transition-all"
            />
          </div>
        </div>

        <button
          onClick={onDelete}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0 mt-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ── Main Settings View ────────────────────────────────────────
export function SettingsView({ touchSettings, holidays, onChangeTouch, onChangeHolidays, onOpenBlacklist, onOpenYClients, onBackup, onRestore, maxDailyCommTasks = 50, onChangeMaxDailyCommTasks }: SettingsViewProps) {
  // Touch settings local state
  const [localTouch, setLocalTouch] = useState<TouchSetting[]>(() => {
    // Merge saved with defaults — keep custom days too
    const saved = touchSettings ?? defaultTouchSettings();
    return saved.length ? saved : defaultTouchSettings();
  });

  // Holidays local state
  const [localHolidays, setLocalHolidays] = useState<HolidaySetting[]>(
    () => (holidays ?? []).length ? holidays : defaultHolidays()
  );

  const [newDay, setNewDay] = useState("");
  const [saved, setSaved] = useState(false);
  const [touchOpen, setTouchOpen] = useState(true);
  const [holidaysOpen, setHolidaysOpen] = useState(true);

  const defaultDayNums = new Set(DEFAULT_TOUCH_DAYS);
  const customDays = localTouch.filter(s => !defaultDayNums.has(s.day));

  const toggleTouch = (day: number) =>
    setLocalTouch(p => p.map(s => s.day === day ? { ...s, enabled: !s.enabled } : s));

  const setTouchMsg = (day: number, msg: string) =>
    setLocalTouch(p => p.map(s => s.day === day ? { ...s, message: msg } : s));

  const deleteCustomDay = (day: number) =>
    setLocalTouch(p => p.filter(s => s.day !== day));

  const addCustomDay = () => {
    const d = parseInt(newDay);
    if (!d || d < 1 || d > 3650) return;
    if (localTouch.find(s => s.day === d)) { setNewDay(""); return; }
    setLocalTouch(p => [...p, { day: d, enabled: true, message: "" }].sort((a, b) => a.day - b.day));
    setNewDay("");
  };

  const updateHoliday = (id: string, updated: HolidaySetting) =>
    setLocalHolidays(p => p.map(h => h.id === id ? updated : h));

  const deleteHoliday = (id: string) =>
    setLocalHolidays(p => p.filter(h => h.id !== id));

  const addHoliday = () =>
    setLocalHolidays(p => [...p, { id: genId(), date: "", name: "", message: "", enabled: true }]);

  const handleSave = () => {
    onChangeTouch(localTouch);
    onChangeHolidays(localHolidays);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleReset = () => {
    setLocalTouch(defaultTouchSettings());
    setLocalHolidays(defaultHolidays());
  };

  const enabledTouchCount = localTouch.filter(s => s.enabled).length;
  const enabledHolidayCount = localHolidays.filter(h => h.enabled).length;

  // Separate default and custom touch days
  const defaultTouchRows = localTouch.filter(s => defaultDayNums.has(s.day));
  const customTouchRows = localTouch.filter(s => !defaultDayNums.has(s.day));

  return (
    <div className="flex-1 overflow-auto bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-gray-900 font-bold text-lg flex items-center gap-2">
              <Settings className="w-5 h-5 text-blue-500" />
              Настройки кабинета
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {enabledTouchCount} касаний активно · {enabledHolidayCount} праздников активно
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleReset}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 hover:bg-gray-50 transition-colors">
              <RotateCcw className="w-3.5 h-3.5" />По умолчанию
            </button>
            <button onClick={handleSave}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                saved ? "bg-green-500 text-white" : "bg-blue-500 text-white hover:bg-blue-600"
              }`}>
              {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {saved ? "Сохранено!" : "Сохранить"}
            </button>
          </div>
        </div>
      </div>

      <div className="p-5 max-w-4xl mx-auto space-y-6">

        {/* ══ SECTION 1: Touch settings ══════════════════════════ */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
          {/* Section header */}
          <button
            onClick={() => setTouchOpen(p => !p)}
            className="w-full flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-500 flex items-center justify-center shadow-sm">
                <Phone className="w-5 h-5 text-white" />
              </div>
              <div className="text-left">
                <p className="font-semibold text-gray-800">Касания при импорте базы</p>
                <p className="text-xs text-gray-500">
                  Автозадачи на обзвон — {enabledTouchCount} из {localTouch.length} активно
                </p>
              </div>
            </div>
            {touchOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
          </button>

          {touchOpen && (
            <>
              {/* Info */}
              <div className="mx-4 mt-4 mb-2 px-4 py-3 bg-blue-50 border border-blue-100 rounded-xl flex gap-2">
                <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700 leading-relaxed">
                  При импорте CSV с телефонами, для каждого контакта создаются задачи в указанные дни.
                  Отмеченные галочкой дни активны. Переменные:{" "}
                  <code className="bg-blue-100 px-1 rounded">{"{{name}}"}</code> — имя,{" "}
                  <code className="bg-blue-100 px-1 rounded">{"{{phone}}"}</code> — телефон.
                </p>
              </div>

              {/* Default days */}
              <div className="px-4 py-2">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Стандартные дни</p>
              </div>
              <div className="divide-y divide-gray-50">
                {defaultTouchRows.map(s => (
                  <TouchRow
                    key={s.day} s={s}
                    onToggle={() => toggleTouch(s.day)}
                    onMessage={v => setTouchMsg(s.day, v)}
                    onDelete={() => deleteCustomDay(s.day)}
                  />
                ))}
              </div>

              {/* Custom days */}
              {customTouchRows.length > 0 && (
                <>
                  <div className="px-4 py-2 border-t border-gray-100">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Свои дни</p>
                  </div>
                  <div className="divide-y divide-gray-50">
                    {customTouchRows.map(s => (
                      <TouchRow
                        key={s.day} s={s}
                        onToggle={() => toggleTouch(s.day)}
                        onMessage={v => setTouchMsg(s.day, v)}
                        onDelete={() => deleteCustomDay(s.day)}
                        isCustom
                      />
                    ))}
                  </div>
                </>
              )}

              {/* Add custom day */}
              <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center gap-2">
                <input
                  type="number"
                  min={1} max={3650}
                  value={newDay}
                  onChange={e => setNewDay(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") addCustomDay(); }}
                  placeholder="Добавить день (число)"
                  className="flex-1 max-w-xs px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm outline-none focus:border-blue-400 transition-all"
                />
                <button
                  onClick={addCustomDay}
                  disabled={!newDay}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />Добавить
                </button>
              </div>
            </>
          )}
        </div>

        {/* ══ SECTION 2: Holidays ════════════════════════════════ */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
          <button
            onClick={() => setHolidaysOpen(p => !p)}
            className="w-full flex items-center justify-between px-5 py-4 bg-gradient-to-r from-orange-50 to-yellow-50 hover:from-orange-100 hover:to-yellow-100 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-400 flex items-center justify-center shadow-sm">
                <Calendar className="w-5 h-5 text-white" />
              </div>
              <div className="text-left">
                <p className="font-semibold text-gray-800">Праздничные дни</p>
                <p className="text-xs text-gray-500">
                  Поздравления клиентам — {enabledHolidayCount} из {localHolidays.length} активно
                </p>
              </div>
            </div>
            {holidaysOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
          </button>

          {holidaysOpen && (
            <>
              {/* Info */}
              <div className="mx-4 mt-4 mb-2 px-4 py-3 bg-orange-50 border border-orange-100 rounded-xl flex gap-2">
                <Info className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-orange-700 leading-relaxed">
                  В указанные праздники для всех активных клиентов CRM автоматически создаются задачи-поздравления.
                  Формат даты: <code className="bg-orange-100 px-1 rounded">ММ-ДД</code> (ежегодно) или{" "}
                  <code className="bg-orange-100 px-1 rounded">ГГГГ-ММ-ДД</code> (конкретный год).
                </p>
              </div>

              {/* Holidays list */}
              {localHolidays.length === 0 ? (
                <div className="px-5 py-8 text-center text-gray-400 text-sm">
                  Праздники не добавлены. Нажмите «+» чтобы добавить.
                </div>
              ) : (
                <div className="divide-y divide-gray-50">
                  {localHolidays.map(h => (
                    <HolidayRow
                      key={h.id}
                      h={h}
                      onChange={updated => updateHoliday(h.id, updated)}
                      onDelete={() => deleteHoliday(h.id)}
                    />
                  ))}
                </div>
              )}

              {/* Add holiday button */}
              <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50">
                <button
                  onClick={addHoliday}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-400 text-white text-sm font-medium hover:bg-orange-500 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />Добавить праздник
                </button>
              </div>
            </>
          )}
        </div>

        {/* Daily comm limit */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-orange-100 flex items-center justify-center flex-shrink-0">
              <span className="text-lg">📊</span>
            </div>
            <div>
              <p className="font-semibold text-gray-800">Лимит коммуникаций в день</p>
              <p className="text-xs text-gray-400">Макс. задач-звонков на один день при импорте</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="number" min="1" max="500" value={maxDailyCommTasks}
              onChange={e => onChangeMaxDailyCommTasks?.(Math.max(1, Math.min(500, Number(e.target.value))))}
              className="w-24 px-3 py-2 rounded-xl border border-gray-200 text-sm text-center font-semibold outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-200"
            />
            <span className="text-sm text-gray-500">задач/день</span>
          </div>
          <p className="text-xs text-orange-500 mt-2.5 bg-orange-50 px-3 py-2 rounded-xl">
            ⚠️ Праздничные задачи добавляются сверх лимита. При превышении остаток переносится на следующие дни.
          </p>
        </div>

        <p className="text-xs text-gray-400 text-center pb-4">
          Настройки применяются к <strong>новым</strong> импортам. Уже созданные задачи не изменяются.
        </p>

        {/* Backup / Restore */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm divide-y divide-gray-100">
          <button onClick={onBackup}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
              <span className="text-lg">💾</span>
            </div>
            <div className="text-left flex-1">
              <p className="font-semibold text-gray-800">Сохранить бэкап</p>
              <p className="text-xs text-gray-400">Скачать все данные в файл .json</p>
            </div>
            <span className="text-gray-300">↓</span>
          </button>
          <button onClick={onRestore}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors">
            <div className="w-9 h-9 rounded-xl bg-green-100 flex items-center justify-center">
              <span className="text-lg">📂</span>
            </div>
            <div className="text-left flex-1">
              <p className="font-semibold text-gray-800">Восстановить из бэкапа</p>
              <p className="text-xs text-gray-400">Загрузить данные из файла .json</p>
            </div>
            <span className="text-gray-300">↑</span>
          </button>
        </div>

        {/* Blacklist + YClients links */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm divide-y divide-gray-100">
          <button
            onClick={onOpenBlacklist}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors"
          >
            <div className="w-9 h-9 rounded-xl bg-red-100 flex items-center justify-center">
              <span className="text-lg">🚫</span>
            </div>
            <div className="text-left flex-1">
              <p className="font-semibold text-gray-800">Чёрный список</p>
              <p className="text-xs text-gray-400">Контакты, перенесённые в чёрный список</p>
            </div>
            <span className="text-gray-300">→</span>
          </button>
          <button
            onClick={onOpenYClients}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-gray-50 transition-colors"
          >
            <div className="w-9 h-9 rounded-xl bg-violet-100 flex items-center justify-center">
              <span className="text-sm font-black text-violet-600">YC</span>
            </div>
            <div className="text-left flex-1">
              <p className="font-semibold text-gray-800">YClients</p>
              <p className="text-xs text-gray-400">Синхронизация клиентов из YClients</p>
            </div>
            <span className="text-gray-300">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

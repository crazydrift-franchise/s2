import { useState, useMemo } from "react";
import { Edit2, Trash2, Plus, Calendar, Search, X, Filter, Star, EyeOff, Eye, MessageCircle, Zap, AlertOctagon, DollarSign, Copy } from "lucide-react";
import { differenceInDays, parseISO, isWithinInterval, format } from "date-fns";
import { Task, KanbanStatus, KANBAN_COLUMNS, RU_MONTHS_SHORT, TaskPriority } from "./calendarTypes";

function formatShortDate(dateStr: string): string {
  const d = parseISO(dateStr);
  return `${d.getDate()} ${RU_MONTHS_SHORT[d.getMonth()]}`;
}
function pluralizeDays(n: number): string {
  if (n === 1) return "1 день";
  if (n >= 2 && n <= 4) return `${n} дня`;
  return `${n} дней`;
}

// "Задачи на сегодня" virtual column
const TODAY_COL_ID = "today" as const;
const TODAY_COLUMN = {
  id: TODAY_COL_ID,
  label: "Сегодня",
  color: "#F59E0B",
  bg: "#FEF3C7",
  lightBg: "#FFFBEB",
};

type ColId = KanbanStatus | typeof TODAY_COL_ID | typeof OVERDUE_COL_ID | typeof DELETED_COL_ID;

// Overdue virtual column (read-only computed)
const OVERDUE_COL_ID = "overdue" as const;
const OVERDUE_COLUMN = {
  id: OVERDUE_COL_ID,
  label: "Просрочено",
  color: "#DC2626",
  bg: "#FEE2E2",
  lightBg: "#FFF5F5",
};

// Deleted virtual column (read-only, tasks from blacklisted contacts)
const DELETED_COL_ID = "deleted" as const;
const DELETED_COLUMN = {
  id: DELETED_COL_ID,
  label: "Удалённые",
  color: "#6B7280",
  bg: "#F3F4F6",
  lightBg: "#F9FAFB",
};

// Base columns = only the non-virtual statuses (todo, in-progress, done, paused)
const BASE_KANBAN_COLUMNS = KANBAN_COLUMNS.filter(c => c.id !== "overdue" && c.id !== "deleted");

const ALL_COLUMNS = [TODAY_COLUMN, ...BASE_KANBAN_COLUMNS, OVERDUE_COLUMN, DELETED_COLUMN] as Array<{
  id: ColId; label: string; color: string; bg: string; lightBg: string;
}>;

interface KanbanBoardProps {
  tasks: Task[];
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onUpdateStatus: (taskId: string, status: KanbanStatus) => void;
  onAdd: (status: KanbanStatus) => void;
}

export function KanbanBoard({ tasks, onEdit, onDelete, onUpdateStatus, onAdd }: KanbanBoardProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<ColId | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Hidden columns
  const [hiddenCols, setHiddenCols] = useState<Set<ColId>>(new Set());
  // Communication filter
  const [commFilter, setCommFilter] = useState<"all"|"hide"|"only">("all");

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);

  // Apply filters
  const filtered = useMemo(() => {
    let result = tasks;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(t =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tags.some(tag => tag.toLowerCase().includes(q)) ||
        (t.assignees ?? []).some(a => a.name.toLowerCase().includes(q))
      );
    }
    if (filterFrom || filterTo) {
      const from = filterFrom || "0000-01-01";
      const to = filterTo || "9999-12-31";
      result = result.filter(t => t.startDate <= to && t.endDate >= from);
    }
    if (commFilter === "hide") result = result.filter(t => !t.isCommunication);
    if (commFilter === "only") result = result.filter(t => t.isCommunication);
    return result;
  }, [tasks, search, filterFrom, filterTo, commFilter]);

  // Today tasks
  const todayTasks = useMemo(() =>
    filtered.filter(t => {
      if (t.status === "done") return false;
      const s = parseISO(t.startDate), e = parseISO(t.endDate);
      return !isNaN(s.getTime()) && !isNaN(e.getTime()) &&
        isWithinInterval(today, { start: s, end: e });
    }),
  [filtered, today]);

  const deletedTasks = useMemo(() =>
    filtered.filter(t => t.status === "deleted"),
  [filtered]);

  const overdueTasks = useMemo(() => {
    const todayStr = format(today, "yyyy-MM-dd");
    return filtered.filter(t => t.status === "overdue" || (t.status !== "done" && t.endDate < todayStr));
  }, [filtered, today]);

  const getColTasks = (status: KanbanStatus) => {
    if (status === "overdue") return overdueTasks;
    if (status === "deleted") return deletedTasks;
    return filtered.filter(t => t.status === status && t.status !== "overdue" && t.status !== "deleted");
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    e.dataTransfer.setData("taskId", taskId);
    e.dataTransfer.effectAllowed = "move";
    setDraggedTaskId(taskId);
  };
  const handleDragEnd = () => { setDraggedTaskId(null); setDragOverColumn(null); };
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, col: ColId) => {
    e.preventDefault(); e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== col) setDragOverColumn(col);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverColumn(null);
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>, col: ColId) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("taskId");
    if (taskId && col !== TODAY_COL_ID && col !== OVERDUE_COL_ID && col !== DELETED_COL_ID) onUpdateStatus(taskId, col as KanbanStatus);
    setDraggedTaskId(null); setDragOverColumn(null);
  };

  const toggleCol = (id: ColId) => {
    setHiddenCols(prev => {
      const next = new Set(prev);
      // Don't allow hiding all columns
      const visibleCount = ALL_COLUMNS.length - prev.size;
      if (!prev.has(id)) {
        if (visibleCount <= 1) return prev; // keep at least 1
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const visibleColumns = ALL_COLUMNS.filter(c => !hiddenCols.has(c.id));
  const hasActiveFilters = search || filterFrom || filterTo;

  return (
    <div className="flex-1 overflow-auto flex flex-col">
      {/* Filter bar */}
      <div className="px-5 pt-4 pb-2 flex-shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Search */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white flex-1 min-w-0 max-w-sm shadow-sm">
            <Search className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Поиск по задачам, тегам, ответственным..."
              className="flex-1 text-sm bg-transparent outline-none min-w-0" style={{ fontSize: "13px" }} />
            {search && <button onClick={() => setSearch("")} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>}
          </div>

          {/* Period filter */}
          <button onClick={() => setShowFilters(p => !p)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm transition-colors ${showFilters || filterFrom || filterTo ? "bg-blue-50 border-blue-300 text-blue-600" : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
            <Filter className="w-3.5 h-3.5" />
            Период
            {(filterFrom || filterTo) && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />}
          </button>

          {/* Communication filter */}
          <div className="flex items-center gap-1 border border-gray-200 rounded-xl overflow-hidden bg-white">
            {([["all","Все"], ["hide","Без комм."], ["only","Только комм."]] as const).map(([val, label]) => (
              <button key={val} onClick={() => setCommFilter(val)}
                className={`flex items-center gap-1 px-2.5 py-2 text-xs font-medium transition-all ${
                  commFilter === val ? "bg-blue-500 text-white" : "text-gray-500 hover:bg-gray-50"
                }`}>
                {val !== "all" && <MessageCircle className="w-3 h-3" />}
                {label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button onClick={() => { setSearch(""); setFilterFrom(""); setFilterTo(""); }}
              className="flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-600 text-sm hover:bg-red-100 transition-colors">
              <X className="w-3.5 h-3.5" />Сбросить
            </button>
          )}

          <span className="text-xs text-gray-400 ml-1">
            {filtered.length !== tasks.length ? `Показано ${filtered.length} из ${tasks.length}` : `Всего: ${tasks.length}`}
          </span>

          {/* Column visibility toggles — right side */}
          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-xs text-gray-400 font-medium mr-1">Колонки:</span>
            {ALL_COLUMNS.map(col => {
              const hidden = hiddenCols.has(col.id);
              return (
                <button
                  key={col.id}
                  onClick={() => toggleCol(col.id)}
                  title={hidden ? `Показать «${col.label}»` : `Скрыть «${col.label}»`}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-all ${
                    hidden
                      ? "bg-gray-100 border-gray-200 text-gray-400 line-through"
                      : "border-transparent text-white shadow-sm hover:brightness-90"
                  }`}
                  style={hidden ? {} : { backgroundColor: col.color }}
                >
                  {hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span className="hidden sm:inline">{col.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date range filter panel */}
        {showFilters && (
          <div className="flex items-center gap-3 mt-2 p-3 bg-blue-50 rounded-xl border border-blue-100">
            <span className="text-xs text-blue-700 font-medium whitespace-nowrap">Период задач:</span>
            <div className="flex items-center gap-2">
              <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-sm bg-white outline-none focus:border-blue-400" />
              <span className="text-gray-400 text-sm">—</span>
              <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-blue-200 text-sm bg-white outline-none focus:border-blue-400" />
            </div>
            {(filterFrom || filterTo) && (
              <button onClick={() => { setFilterFrom(""); setFilterTo(""); }} className="text-xs text-blue-500 hover:text-blue-700">Сбросить</button>
            )}
          </div>
        )}
      </div>

      {/* Hidden columns chips */}
      {hiddenCols.size > 0 && (
        <div className="px-5 pb-2 flex items-center gap-2 flex-shrink-0">
          <span className="text-xs text-gray-400">Скрыты:</span>
          {Array.from(hiddenCols).map(id => {
            const col = ALL_COLUMNS.find(c => c.id === id)!;
            return (
              <button key={id} onClick={() => toggleCol(id)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border border-dashed border-gray-300 text-gray-500 hover:bg-gray-100 transition-colors">
                <Eye className="w-3 h-3" />
                {col.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Kanban columns — min 33vw each, horizontal scroll */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-5 pb-5">
        <div
          className="flex gap-4 h-full"
          style={{
            minHeight: "calc(100vh - 240px)",
            width: `max(100%, calc(${visibleColumns.length} * (33vw + 16px)))`,
          }}
        >
          {visibleColumns.map(col => {
            const colTasks = col.id === TODAY_COL_ID ? todayTasks : col.id === OVERDUE_COL_ID ? overdueTasks : col.id === DELETED_COL_ID ? deletedTasks : getColTasks(col.id as KanbanStatus);
            const isVirtual = col.id === TODAY_COL_ID || col.id === OVERDUE_COL_ID || col.id === DELETED_COL_ID;
            return (
              <KanbanColumn
                key={col.id}
                col={col}
                colTasks={colTasks}
                isDragOver={dragOverColumn === col.id}
                draggedTaskId={draggedTaskId}
                onDragOver={e => handleDragOver(e, col.id)}
                onDragLeave={handleDragLeave}
                onDrop={e => handleDrop(e, col.id)}
                onAdd={() => onAdd(isVirtual ? "todo" : col.id as KanbanStatus)}
                onEdit={onEdit}
                onDelete={onDelete}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                isVirtual={isVirtual}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Single Kanban Column ───────────────────────────────────────
function KanbanColumn({ col, colTasks, isDragOver, draggedTaskId, onDragOver, onDragLeave, onDrop, onAdd, onEdit, onDelete, onDragStart, onDragEnd, isVirtual }: {
  col: { id: ColId; label: string; color: string; bg: string; lightBg: string };
  colTasks: Task[];
  isDragOver: boolean;
  draggedTaskId: string | null;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onAdd: () => void;
  onEdit: (t: Task) => void;
  onDelete: (id: string) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragEnd: () => void;
  isVirtual?: boolean;
}) {
  return (
    // flex-1 makes each visible column take equal width automatically
    <div className="flex flex-col rounded-2xl overflow-hidden flex-shrink-0" style={{ minWidth: "33vw", flex: "1 0 33vw" }}>
      <div className="flex items-center justify-between px-4 py-3 flex-shrink-0" style={{ backgroundColor: col.bg }}>
        <div className="flex items-center gap-2">
          {isVirtual && <Star className="w-3.5 h-3.5" style={{ color: col.color }} />}
          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
          <span className="text-sm font-semibold" style={{ color: col.color }}>{col.label}</span>
          <span className="text-xs px-1.5 py-0.5 rounded-full font-bold" style={{ backgroundColor: col.color + "28", color: col.color }}>{colTasks.length}</span>
        </div>
        {!isVirtual && (
          <button onClick={onAdd} className="w-6 h-6 rounded-lg flex items-center justify-center transition-opacity hover:opacity-70" style={{ backgroundColor: col.color + "28", color: col.color }}>
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col gap-2.5 p-3 transition-all overflow-y-auto"
        style={{ backgroundColor: isDragOver ? col.lightBg : "#F8FAFC", border: isDragOver ? `2px dashed ${col.color}80` : "2px solid transparent", borderTop: "none", borderRadius: "0 0 16px 16px", minHeight: "120px" }}
        onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
        {colTasks.length === 0 && (
          <div className="flex-1 flex items-center justify-center py-8">
            <p className="text-xs text-gray-400 text-center">{isDragOver ? "Отпустите здесь" : isVirtual ? "Нет активных задач сегодня" : "Перетащите задачу сюда"}</p>
          </div>
        )}
        {colTasks.map(task => (
          <KanbanCard key={task.id} task={task} isDragging={draggedTaskId === task.id}
            onEdit={() => onEdit(task)} onDelete={() => onDelete(task.id)}
            onDragStart={e => onDragStart(e, task.id)} onDragEnd={onDragEnd} />
        ))}
      </div>
    </div>
  );
}

// ── Kanban Card ────────────────────────────────────────────────
function KanbanCard({ task, isDragging, onEdit, onDelete, onDragStart, onDragEnd }: {
  task: Task; isDragging: boolean;
  onEdit: () => void; onDelete: () => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const duration = differenceInDays(parseISO(task.endDate), parseISO(task.startDate)) + 1;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isOverdue = parseISO(task.endDate) < today && task.status !== "done";
  const col = KANBAN_COLUMNS.find(c => c.id === task.status);

  return (
    <div
      draggable onDragStart={onDragStart} onDragEnd={onDragEnd}
      className={`bg-white rounded-xl border border-gray-100 group transition-all select-none ${isDragging ? "opacity-30 scale-95 shadow-none" : "shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-grab active:cursor-grabbing"}`}
      style={{ borderLeft: `4px solid ${task.color}` }}
    >
      <div className="p-3">
        <div className="flex items-start justify-between gap-1.5 mb-1">
          <p className="text-sm text-gray-800 flex-1 leading-snug font-medium">{task.title}</p>
          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-0.5">
            <button onClick={e => { e.stopPropagation(); setExpanded(p => !p); }}
              className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-gray-600 hover:bg-gray-100 transition-colors text-xs font-bold">
              {expanded ? "▲" : "▼"}
            </button>
            <button onClick={e => { e.stopPropagation(); onEdit(); }}
              className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-gray-600 hover:bg-gray-100 transition-colors">
              <Edit2 className="w-2.5 h-2.5" />
            </button>
            <button onClick={e => { e.stopPropagation(); onDelete(); }}
              className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors">
              <Trash2 className="w-2.5 h-2.5" />
            </button>
            <button
              onClick={e => { e.stopPropagation(); const url = `${window.location.origin}${window.location.pathname}?task=${task.id}`; navigator.clipboard.writeText(url); }}
              className="w-5 h-5 rounded flex items-center justify-center text-gray-300 hover:text-blue-500 hover:bg-blue-50 transition-colors"
              title="Скопировать ссылку на задачу"
            >
              <Copy className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>

        {/* Priority badge + sale badge */}
        <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
          {task.priority === "urgent" && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600 font-semibold" style={{ fontSize: "10px" }}>
              <Zap className="w-2.5 h-2.5" />Срочно
            </span>
          )}
          {(task.priority === "overdue" || task.status === "overdue") && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 font-semibold" style={{ fontSize: "10px" }}>
              <AlertOctagon className="w-2.5 h-2.5" />Просрочена
            </span>
          )}
          {task.isCommunication && task.saleMade && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-green-100 text-green-600 font-semibold" style={{ fontSize: "10px" }}>
              <DollarSign className="w-2.5 h-2.5" />Продажа
              {task.saleAssignee && <span className="ml-0.5">{task.saleAssignee.name}</span>}
            </span>
          )}
          {task.isCommunication && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-500 font-medium" style={{ fontSize: "10px" }}>💬 Комм.</span>
          )}
        </div>
        {task.category && <p className="text-gray-400 mb-1.5" style={{ fontSize: "11px" }}>{task.category}</p>}

        {task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-1.5">
            {task.tags.slice(0, expanded ? 99 : 3).map(tag => (
              <span key={tag} className="px-1.5 py-0.5 rounded" style={{ backgroundColor: task.color + "18", color: task.color, fontSize: "10px", fontWeight: 500 }}>#{tag}</span>
            ))}
            {!expanded && task.tags.length > 3 && <span className="text-gray-400" style={{ fontSize: "10px" }}>+{task.tags.length - 3}</span>}
          </div>
        )}

        <div className={`flex items-center gap-1.5 mt-1 ${isOverdue ? "text-red-400" : "text-gray-400"}`}>
          <Calendar className="w-3 h-3 flex-shrink-0" />
          <span style={{ fontSize: "11px" }}>{formatShortDate(task.startDate)} → {formatShortDate(task.endDate)}</span>
          <span className="text-gray-200">·</span>
          <span style={{ fontSize: "11px" }}>{pluralizeDays(duration)}</span>
          {isOverdue && <span className="text-red-400 font-medium" style={{ fontSize: "10px" }}>просрочено</span>}
        </div>

        {(task.assignees ?? []).length > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            {task.assignees!.map(a => (
              <span key={a.id} className="text-xs px-1.5 py-0.5 rounded-full text-white font-medium" style={{ backgroundColor: a.color, fontSize: "10px" }}>{a.name}</span>
            ))}
          </div>
        )}

        {expanded && (
          <div className="mt-2.5 pt-2.5 border-t border-gray-100 space-y-1.5">
            {task.description && <p className="text-xs text-gray-500 leading-relaxed">{task.description}</p>}
            <div className="flex items-center gap-2">
              <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ backgroundColor: col?.bg, color: col?.color }}>{col?.label}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from "react";
import { ShieldBan, Trash2, RotateCcw, AlertTriangle, X, Search } from "lucide-react";
import { CrmContact } from "./calendarTypes";
import { format, parseISO } from "date-fns";

function formatPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  let d = digits;
  if (d.startsWith("8") && d.length === 11) d = "7" + d.slice(1);
  if (d.startsWith("7") && d.length === 11)
    return `+7 ${d.slice(1,4)} ${d.slice(4,7)} ${d.slice(7,9)} ${d.slice(9,11)}`;
  if (d.length === 10)
    return `+7 ${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6,8)} ${d.slice(8,10)}`;
  return raw;
}

interface BlacklistViewProps {
  contacts: CrmContact[];
  onRestore: (id: string) => void;
  onDelete: (id: string) => void;
}

export function BlacklistView({ contacts, onRestore, onDelete }: BlacklistViewProps) {
  const [search, setSearch] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const blacklisted = contacts
    .filter(c => c.isBlacklisted)
    .filter(c =>
      !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      (c.blacklistReason ?? "").toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => (b.blacklistedAt ?? "").localeCompare(a.blacklistedAt ?? ""));

  return (
    <div className="flex-1 overflow-auto bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500 flex items-center justify-center shadow-sm">
              <ShieldBan className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-gray-900 font-bold text-lg">Чёрный список</h2>
              <p className="text-xs text-gray-400">{blacklisted.length} контактов</p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-xl w-64">
            <Search className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            <input
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Поиск по имени, телефону..."
              className="bg-transparent text-sm outline-none flex-1"
            />
            {search && <button onClick={() => setSearch("")}><X className="w-3.5 h-3.5 text-gray-400" /></button>}
          </div>
        </div>
      </div>

      <div className="p-5 max-w-4xl mx-auto">
        {blacklisted.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <ShieldBan className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p className="text-sm font-medium">Чёрный список пуст</p>
            <p className="text-xs mt-1">Перенесите контакт из CRM через кнопку «В чёрный список»</p>
          </div>
        ) : (
          <div className="space-y-3">
            {blacklisted.map(contact => (
              <div key={contact.id} className="bg-white rounded-2xl border border-red-100 overflow-hidden shadow-sm">
                <div className="p-4 flex items-start gap-3">
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-red-400 to-rose-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                    {contact.name.charAt(0).toUpperCase()}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-gray-800">{contact.name}</p>
                        <p className="text-sm text-gray-500">{formatPhone(contact.phone)}</p>
                        {contact.source && (
                          <p className="text-xs text-gray-400 mt-0.5">📍 {contact.source}</p>
                        )}
                      </div>
                      {contact.blacklistedAt && (
                        <span className="text-xs text-red-400 flex-shrink-0 mt-0.5">
                          {format(parseISO(contact.blacklistedAt), "dd.MM.yyyy")}
                        </span>
                      )}
                    </div>

                    {contact.blacklistReason && (
                      <div className="mt-2 flex items-start gap-2 px-3 py-2 bg-red-50 rounded-xl">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                        <p className="text-xs text-red-700">{contact.blacklistReason}</p>
                      </div>
                    )}

                    <div className="flex items-center gap-2 mt-3">
                      <button
                        onClick={() => onRestore(contact.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-50 text-green-600 text-xs font-medium hover:bg-green-100 transition-colors border border-green-200"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Восстановить
                      </button>
                      <button
                        onClick={() => setConfirmDelete(contact.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 text-red-500 text-xs font-medium hover:bg-red-100 transition-colors border border-red-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Удалить навсегда
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm delete modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setConfirmDelete(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <p className="font-semibold text-gray-900">Удалить навсегда?</p>
                <p className="text-xs text-gray-400">Контакт и все его задачи будут удалены</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                Отмена
              </button>
              <button onClick={() => { onDelete(confirmDelete); setConfirmDelete(null); }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-colors">
                Удалить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

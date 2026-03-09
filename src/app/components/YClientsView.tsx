import { useState, useEffect } from "react";
import {
  RefreshCw, Check, X, Eye, EyeOff, AlertTriangle,
  Loader2, Users, Link2, Clock, ChevronDown, ChevronUp, Info
} from "lucide-react";

interface YClientsConfig {
  partnerToken: string;
  userToken: string;
  companyId: string;
  autoSync: boolean;
  syncIntervalHours: number;
  lastSync?: string;
  lastSyncAdded?: number;
  lastSyncTotal?: number;
}

const DEFAULT_CFG: YClientsConfig = {
  partnerToken: "",
  userToken: "",
  companyId: "",
  autoSync: false,
  syncIntervalHours: 24,
};

// Safe fetch that always returns parsed JSON or throws with readable message
async function safeFetch(url: string, opts?: RequestInit): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, opts);
  } catch (e: any) {
    throw new Error(`Сеть недоступна: ${e.message}`);
  }

  const text = await res.text();

  // If empty body
  if (!text.trim()) {
    if (res.ok) return {};
    throw new Error(`Сервер вернул HTTP ${res.status} без тела ответа`);
  }

  // If HTML — server not running Express
  if (text.trim().startsWith("<")) {
    throw new Error(
      `Сервер вернул HTML вместо JSON (HTTP ${res.status}). ` +
      `Вероятно, запрос не достиг Express. Проверь деплой.`
    );
  }

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Невалидный JSON от сервера: ${text.slice(0, 100)}`);
  }

  if (!res.ok) {
    throw new Error(data.error || data.message || `HTTP ${res.status}`);
  }

  return data;
}

interface YClientsViewProps {
  onSyncDone?: (contacts: any[]) => void;
}

export function YClientsView({ onSyncDone }: YClientsViewProps = {}) {
  const [cfg, setCfg] = useState<YClientsConfig>(DEFAULT_CFG);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPartnerToken, setShowPartnerToken] = useState(false);
  const [showUserToken, setShowUserToken] = useState(false);

  const [authStatus, setAuthStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [authError, setAuthError] = useState("");
  const [syncStatus, setSyncStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [syncPeriod, setSyncPeriod] = useState(365);
  const [syncResult, setSyncResult] = useState<{ total: number; added: number; skipped: number } | null>(null);
  const [syncError, setSyncError] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");
  const [showInstructions, setShowInstructions] = useState(false);
  const [serverStatus, setServerStatus] = useState<"unknown" | "ok" | "error">("unknown");

  // Check server health + load config on mount
  useEffect(() => {
    safeFetch("/api/health")
      .then(() => setServerStatus("ok"))
      .catch(() => setServerStatus("error"));

    safeFetch("/api/yclients/config")
      .then(data => setCfg({ ...DEFAULT_CFG, ...data }))
      .catch(() => {});
  }, []);

  const saveConfig = async (updated: YClientsConfig) => {
    setCfg(updated);
    try {
      await safeFetch("/api/yclients/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {}
  };

  const handleAuth = async () => {
    if (!cfg.partnerToken || !login || !password) return;
    setAuthStatus("loading");
    setAuthError("");
    try {
      const data = await safeFetch("/api/yclients/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerToken: cfg.partnerToken, login, password }),
      });
      if (data.ok && data.userToken) {
        const updated = { ...cfg, userToken: data.userToken };
        await saveConfig(updated);
        setAuthStatus("ok");
      } else {
        setAuthError(data.error || "Ошибка авторизации");
        setAuthStatus("error");
      }
    } catch (e: any) {
      setAuthError(e.message || "Ошибка сети");
      setAuthStatus("error");
    }
  };

  const handleSync = async () => {
    if (!cfg.partnerToken || !cfg.userToken || !cfg.companyId) return;
    setSyncStatus("loading");
    setSyncError("");
    setSyncResult(null);
    try {
      const data = await safeFetch("/api/yclients/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerToken: cfg.partnerToken,
          userToken: cfg.userToken,
          companyId: cfg.companyId,
          periodDays: syncPeriod,
        }),
      });
      if (data.ok) {
        setSyncResult({ total: data.total, added: data.added, skipped: data.skipped });
        setSyncStatus("ok");
        const cfgData = await safeFetch("/api/yclients/config");
        setCfg({ ...DEFAULT_CFG, ...cfgData });
        // Reload fresh data from server and push contacts to parent
        if (onSyncDone) {
          try {
            const fresh = await safeFetch("/api/data");
            if (fresh?.contacts) onSyncDone(fresh.contacts);
          } catch {}
        }
      } else {
        setSyncError(data.error || "Ошибка синхронизации");
        setSyncStatus("error");
      }
    } catch (e: any) {
      setSyncError(e.message || "Ошибка сети");
      setSyncStatus("error");
    }
  };

  const testSync = async () => {
    // Debug: call sync and show raw response in alert
    try {
      const res = await fetch("/api/yclients/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerToken: cfg.partnerToken, userToken: cfg.userToken, companyId: cfg.companyId }),
      });
      const text = await res.text();
      alert(`HTTP ${res.status}:
${text.slice(0, 500)}`);
    } catch(e: any) {
      alert("Network error: " + e.message);
    }
  };

  const isReadyToSync = cfg.partnerToken && cfg.userToken && cfg.companyId;
  const isReadyToAuth = cfg.partnerToken && login && password;

  return (
    <div className="flex-1 overflow-auto bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-5 py-4 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500 flex items-center justify-center shadow-sm">
              <span className="text-white font-bold text-sm">YC</span>
            </div>
            <div>
              <h2 className="text-gray-900 font-bold text-lg">YClients → CRM</h2>
              <p className="text-xs text-gray-400">Синхронизация клиентов из YClients</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Server status indicator */}
            <span className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg ${
              serverStatus === "ok" ? "bg-green-50 text-green-600" :
              serverStatus === "error" ? "bg-red-50 text-red-600" :
              "bg-gray-100 text-gray-400"
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${
                serverStatus === "ok" ? "bg-green-500" :
                serverStatus === "error" ? "bg-red-500" : "bg-gray-300"
              }`} />
              {serverStatus === "ok" ? "Сервер OK" : serverStatus === "error" ? "Сервер недоступен" : "..."}
            </span>
            {saveStatus === "saved" && (
              <span className="flex items-center gap-1.5 text-xs text-green-600 font-medium bg-green-50 px-3 py-1.5 rounded-xl">
                <Check className="w-3.5 h-3.5" />Сохранено
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Server error banner */}
      {serverStatus === "error" && (
        <div className="mx-5 mt-4 flex items-start gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-2xl">
          <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-800">
            <p className="font-semibold">Express-сервер не отвечает</p>
            <p className="text-xs mt-0.5 text-red-600">
              Запросы к /api/* возвращают HTML вместо JSON. 
              Убедитесь что в Timeweb запускается <code className="bg-red-100 px-1 rounded">node server/index.js</code>, а не Vite.
              Проверь: <a href="/api/health" target="_blank" className="underline">/api/health</a>
            </p>
          </div>
        </div>
      )}

      <div className="p-5 max-w-2xl mx-auto space-y-4">

        {/* How it works */}
        <div className="bg-violet-50 border border-violet-200 rounded-2xl overflow-hidden">
          <button
            onClick={() => setShowInstructions(p => !p)}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-violet-100/50 transition-colors"
          >
            <Info className="w-4 h-4 text-violet-500 flex-shrink-0" />
            <span className="text-sm font-semibold text-violet-800 flex-1 text-left">Как подключить YClients?</span>
            {showInstructions ? <ChevronUp className="w-4 h-4 text-violet-400" /> : <ChevronDown className="w-4 h-4 text-violet-400" />}
          </button>
          {showInstructions && (
            <div className="px-5 pb-5 space-y-3 text-sm text-violet-900">
              <ol className="list-decimal list-inside space-y-2 leading-relaxed">
                <li>Зайдите в YClients → <strong>Настройки → Интеграция → API</strong> и получите <strong>Partner token</strong>.</li>
                <li>Введите Partner token в поле ниже.</li>
                <li>Введите логин (телефон) и пароль от аккаунта YClients → нажмите <strong>«Получить User token»</strong>.</li>
                <li>Укажите <strong>Company ID</strong> — числовой ID из URL: <code className="bg-violet-100 px-1 rounded">yclients.com/company/<strong>123456</strong></code>.</li>
                <li>Нажмите <strong>«Синхронизировать»</strong>.</li>
              </ol>
              <p className="text-xs text-violet-600 bg-violet-100 rounded-xl px-3 py-2 flex gap-2">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                Существующие контакты по номеру телефона не дублируются.
              </p>
            </div>
          )}
        </div>

        {/* Step 1 */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Шаг 1 — Partner Token</p>
          </div>
          <div className="p-5">
            <label className="block text-sm text-gray-600 mb-1.5 font-medium">
              Partner Token <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                type={showPartnerToken ? "text" : "password"}
                value={cfg.partnerToken}
                onChange={e => setCfg(p => ({ ...p, partnerToken: e.target.value }))}
                onBlur={() => saveConfig(cfg)}
                placeholder="Токен из настроек YClients → API"
                className="w-full px-3 py-2.5 pr-10 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-violet-400 focus:bg-white transition-all font-mono"
              />
              <button onClick={() => setShowPartnerToken(p => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                {showPartnerToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Шаг 2 — User Token</p>
            {cfg.userToken && (
              <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
                <Check className="w-3 h-3" />Получен
              </span>
            )}
          </div>
          <div className="p-5 space-y-3">
            {cfg.userToken ? (
              <div>
                <label className="block text-sm text-gray-600 mb-1.5 font-medium">User Token (сохранён)</label>
                <div className="relative">
                  <input
                    type={showUserToken ? "text" : "password"}
                    value={cfg.userToken}
                    onChange={e => setCfg(p => ({ ...p, userToken: e.target.value }))}
                    onBlur={() => saveConfig(cfg)}
                    className="w-full px-3 py-2.5 pr-10 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-violet-400 focus:bg-white transition-all font-mono"
                  />
                  <button onClick={() => setShowUserToken(p => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {showUserToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button onClick={() => setCfg(p => ({ ...p, userToken: "" }))}
                  className="mt-2 text-xs text-gray-400 hover:text-red-500 transition-colors">
                  Сбросить и ввести заново
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm text-gray-600 mb-1.5 font-medium">Логин (телефон)</label>
                    <input type="text" value={login} onChange={e => setLogin(e.target.value)}
                      placeholder="+79001234567"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-violet-400 focus:bg-white transition-all" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1.5 font-medium">Пароль</label>
                    <div className="relative">
                      <input type={showPassword ? "text" : "password"} value={password}
                        onChange={e => setPassword(e.target.value)} placeholder="••••••••"
                        className="w-full px-3 py-2.5 pr-9 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-violet-400 focus:bg-white transition-all" />
                      <button onClick={() => setShowPassword(p => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
                <button onClick={handleAuth} disabled={!isReadyToAuth || authStatus === "loading"}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500 text-white text-sm font-semibold hover:bg-violet-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                  {authStatus === "loading"
                    ? <><Loader2 className="w-4 h-4 animate-spin" />Авторизация...</>
                    : authStatus === "ok"
                    ? <><Check className="w-4 h-4" />Готово</>
                    : <><Link2 className="w-4 h-4" />Получить User Token</>}
                </button>
                {authStatus === "error" && (
                  <div className="flex items-start gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                    <X className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Шаг 3 — Company ID</p>
          </div>
          <div className="p-5">
            <label className="block text-sm text-gray-600 mb-1.5 font-medium">
              ID компании в YClients <span className="text-red-400">*</span>
            </label>
            <input type="text" value={cfg.companyId}
              onChange={e => setCfg(p => ({ ...p, companyId: e.target.value }))}
              onBlur={() => saveConfig(cfg)} placeholder="Например: 123456"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm outline-none focus:border-violet-400 focus:bg-white transition-all" />
            <p className="text-xs text-gray-400 mt-1.5">
              Виден в URL при открытии компании: yclients.com/company/<strong>123456</strong>
            </p>
          </div>
        </div>

        {/* Step 4: Sync */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Шаг 4 — Синхронизация</p>
          </div>
          <div className="p-5 space-y-4">
            {cfg.lastSync && (
              <div className="flex items-center gap-3 px-4 py-3 bg-green-50 border border-green-200 rounded-xl text-sm">
                <Clock className="w-4 h-4 text-green-500 flex-shrink-0" />
                <div>
                  <p className="text-green-800 font-medium">
                    Последняя синхронизация: {new Date(cfg.lastSync).toLocaleString("ru-RU")}
                  </p>
                  {cfg.lastSyncAdded !== undefined && (
                    <p className="text-green-600 text-xs mt-0.5">
                      Загружено: {cfg.lastSyncTotal} · Добавлено новых: {cfg.lastSyncAdded}
                    </p>
                  )}
                </div>
              </div>
            )}
            {syncStatus === "ok" && syncResult && (
              <div className="flex items-start gap-3 px-4 py-3 bg-green-50 border border-green-200 rounded-xl">
                <Check className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-green-800">
                  <p className="font-semibold">Синхронизация выполнена!</p>
                  <p className="text-xs mt-0.5 text-green-600">
                    Всего: <strong>{syncResult.total}</strong> · Добавлено: <strong className="text-green-700">{syncResult.added}</strong> · Пропущено: <strong>{syncResult.skipped}</strong>
                  </p>
                </div>
              </div>
            )}
            {syncStatus === "error" && (
              <div className="flex flex-col gap-1 px-3 py-2.5 bg-red-50 border border-red-200 rounded-xl">
                <div className="flex items-start gap-2 text-xs text-red-700">
                  <X className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  <span className="break-all">{syncError}</span>
                </div>
                <button onClick={testSync} className="text-xs text-red-500 underline text-left mt-1">
                  Показать полный ответ сервера (диагностика)
                </button>
              </div>
            )}
            {!isReadyToSync && (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                Заполните Partner Token, User Token и Company ID
              </div>
            )}
            {/* Sync period */}
            <div className="px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl">
              <p className="text-sm font-medium text-gray-700 mb-2">Период выгрузки</p>
              <div className="flex gap-2 flex-wrap">
                {[
                  { label: "1 мес", days: 30 },
                  { label: "3 мес", days: 90 },
                  { label: "6 мес", days: 180 },
                  { label: "1 год", days: 365 },
                  { label: "3 года", days: 1095 },
                ].map(opt => (
                  <button key={opt.days} onClick={() => setSyncPeriod(opt.days)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${syncPeriod === opt.days ? "bg-violet-500 text-white" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-xs text-gray-500">Или вручную:</span>
                <input
                  type="number" min="1" max="3650"
                  value={syncPeriod}
                  onChange={e => setSyncPeriod(Math.max(1, Math.min(3650, Number(e.target.value))))}
                  className="w-20 px-2 py-1 rounded-lg border border-gray-200 text-sm text-center outline-none focus:border-violet-400"
                />
                <span className="text-xs text-gray-500">дней</span>
              </div>
              <p className="text-xs text-gray-400 mt-1.5">Брони и контакты за выбранный период</p>
            </div>

            {/* Auto-sync toggle */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl">
              <div>
                <p className="text-sm font-medium text-gray-700">Авто-синхронизация</p>
                <p className="text-xs text-gray-400 mt-0.5">Каждый день в 22:05 (МСК)</p>
              </div>
              <div
                onClick={() => saveConfig({ ...cfg, autoSync: !cfg.autoSync })}
                className={`relative w-11 h-6 rounded-full cursor-pointer flex-shrink-0 transition-colors duration-200 ${cfg.autoSync ? "bg-violet-500" : "bg-gray-300"}`}
                role="switch"
              >
                <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${cfg.autoSync ? "translate-x-5" : "translate-x-0"}`} />
              </div>
            </div>

            <button onClick={handleSync} disabled={!isReadyToSync || syncStatus === "loading"}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-violet-500 text-white text-sm font-bold hover:bg-violet-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm">
              {syncStatus === "loading"
                ? <><Loader2 className="w-4 h-4 animate-spin" />Синхронизация...</>
                : <><RefreshCw className="w-4 h-4" /><Users className="w-4 h-4" />Синхронизировать клиентов</>}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

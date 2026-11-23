import { createDemoDocument, parseDemoDocument, type DemoDocument } from "@/lib/demo-document";
import { createDemoEngine } from "@/lib/demo-engine";
import type { AnalysisPeriod } from "@/lib/analysis-period";
import type { AppRole } from "@/lib/auth/types";
import type { AcademicFilters } from "@/lib/academic-filters";
import { createHistoricalDemoSeed, type DemoScenario } from "@/lib/demo-seed";
import type {
  AttendanceSaveResult,
  DemoAcademicOperations,
  DemoAccessOperations,
  DemoMutations,
  MutationResult,
} from "@/lib/demo-operations";

// Keep the original storage and lock name so existing tabs and scenarios stay compatible.
export const demoStorageKey = "hfr-demo:scenario";

type StorageAccess = Pick<Storage, "getItem" | "setItem">;
type ExclusiveLocks = {
  request<T>(name: string, work: () => Promise<T>): Promise<T>;
};

type BrowserDemoOptions = {
  getStorage?: () => StorageAccess;
  getLocks?: () => ExclusiveLocks | undefined;
};

const errorMessages = {
  "storage-unavailable": "O armazenamento local está indisponível neste navegador.",
  "scenario-missing": "O cenário local foi removido. Reabra a demonstração para iniciar um novo cenário.",
  "scenario-replaced": "O cenário foi substituído em outra aba. Confira os dados atuais e inicie uma nova edição.",
  "lock-unavailable": "O navegador não conseguiu coordenar a gravação entre abas. Nenhuma gravação foi iniciada.",
  "corrupt-document": "O cenário salvo está corrompido. Confirme a restauração da demonstração completa para continuar.",
  "unsupported-version": "A versão do cenário salvo não é compatível. A restauração substitui esses dados.",
  "write-failed": "Não foi possível gravar as alterações neste navegador.",
  "write-unconfirmed": "Não foi possível confirmar a gravação. Consulte os dados atuais antes de repetir.",
  "operation-failed": "Não foi possível concluir a operação no cenário local.",
} as const;

export type DemoStorageError = {
  status: "error";
  code: keyof typeof errorMessages;
  message: string;
};

function storageError(code: DemoStorageError["code"]): DemoStorageError {
  return { status: "error", code, message: errorMessages[code] };
}

function success(message: string) {
  return { status: "success" as const, message };
}

type Snapshot = {
  status: "ok";
  storage: StorageAccess;
  document: DemoDocument | null;
};

type LoadedDocument = { status: "ok"; document: DemoDocument };

export function createBrowserDemo({
  getStorage = () => window.localStorage,
  getLocks = () => navigator.locks,
}: BrowserDemoOptions = {}) {
  let selectedProfile: string | null = null;
  let selectedRole: AppRole | null = null;
  let cachedRaw: string | null = null;
  let cachedDocument: DemoDocument | null = null;

  function snapshot(): Snapshot | DemoStorageError {
    let storage: StorageAccess;
    let raw: string | null;
    try {
      storage = getStorage();
      raw = storage.getItem(demoStorageKey);
    } catch {
      return storageError("storage-unavailable");
    }
    if (raw === null) return { status: "ok", storage, document: null };
    if (cachedDocument && raw === cachedRaw) return { status: "ok", storage, document: cachedDocument };
    const parsed = parseDemoDocument(raw);
    if (parsed.status === "error") return storageError(parsed.code);
    cachedRaw = raw;
    cachedDocument = parsed.document;
    return { ...parsed, storage };
  }

  function persist(storage: StorageAccess, document: DemoDocument) {
    let encoded: string;
    try {
      encoded = JSON.stringify(document);
      if (parseDemoDocument(encoded).status !== "ok") return storageError("write-failed");
      storage.setItem(demoStorageKey, encoded);
    } catch {
      return storageError("write-failed");
    }
    try {
      if (storage.getItem(demoStorageKey) === encoded) {
        return success("Alterações salvas neste navegador.");
      }
    } catch {
      return storageError("write-unconfirmed");
    }
    return storageError("write-unconfirmed");
  }

  async function withLock<T>(work: () => T | Promise<T>): Promise<T | DemoStorageError> {
    try {
      const locks = getLocks();
      if (!locks) return storageError("lock-unavailable");
      // A named Web Lock is exclusive by default and stays held until this promise settles.
      return await locks.request(demoStorageKey, async () => {
        try {
          return await work();
        } catch {
          return storageError("operation-failed");
        }
      });
    } catch {
      return storageError("lock-unavailable");
    }
  }

  async function load(): Promise<LoadedDocument | DemoStorageError> {
    const current = snapshot();
    if (current.status === "error") return current;
    if (current.document) return { status: "ok", document: current.document };

    return withLock<LoadedDocument | DemoStorageError>(() => {
      const latest = snapshot();
      if (latest.status === "error") return latest;
      if (latest.document) return { status: "ok", document: latest.document };
      const document = createDemoDocument();
      const saved = persist(latest.storage, document);
      return saved.status === "success" ? { status: "ok", document } : saved;
    });
  }

  type Engine = ReturnType<typeof createDemoEngine>;

  async function engineFor(document: DemoDocument, profileId: string | null, role: AppRole | null) {
    const engine = createDemoEngine(document.state, document.today, `${document.generation}/`);
    if (role !== null) await engine.selectRole(role);
    else if (profileId !== null) await engine.selectProfile(profileId);
    return engine;
  }

  async function read<T>(
    operation: (engine: Engine) => Promise<T>,
    { initializeIfMissing = true } = {},
  ) {
    const profileId = selectedProfile;
    const role = selectedRole;
    const loaded = initializeIfMissing ? await load() : snapshot();
    if (loaded.status === "error") return loaded;
    if (!loaded.document) return storageError("scenario-missing");
    return operation(await engineFor(loaded.document, profileId, role));
  }

  function mutate<T extends MutationResult | AttendanceSaveResult>(
    operation: (engine: Engine) => Promise<T>,
    expectedGeneration?: string | null,
  ) {
    const profileId = selectedProfile;
    const role = selectedRole;
    return withLock(async () => {
      const current = snapshot();
      if (current.status === "error") return current;
      if (expectedGeneration !== undefined &&
        (!current.document || current.document.generation !== expectedGeneration)) {
        return storageError("scenario-replaced");
      }
      const document = current.document ? structuredClone(current.document) : createDemoDocument();
      const result = await operation(await engineFor(document, profileId, role));
      if (result.status !== "success") return result;
      const saved = persist(current.storage, document);
      return saved.status === "success" ? { ...result, message: saved.message } : saved;
    });
  }

  function commandsFor(generation?: string | null): DemoMutations {
    return {
      saveAttendance: (input) => mutate((engine) => engine.saveAttendance(input), generation),
      saveCalendarException: (input) => mutate((engine) => engine.saveCalendarException(input), generation),
      deactivateCalendarException: (id, reason) => mutate((engine) => engine.deactivateCalendarException(id, reason), generation),
      createClass: (input) => mutate((engine) => engine.createClass(input), generation),
      renameClass: (input) => mutate((engine) => engine.renameClass(input), generation),
      setClassEnrollment: (input) => mutate((engine) => engine.setClassEnrollment(input), generation),
      setClassStatus: (input) => mutate((engine) => engine.setClassStatus(input), generation),
      createUser: (input) => mutate((engine) => engine.createUser(input), generation),
      updateUser: (input) => mutate((engine) => engine.updateUser(input), generation),
    };
  }

  function restoreDemo(matches?: (raw: string | null) => boolean, scenario: DemoScenario = "historical") {
    return withLock(() => {
      let storage: StorageAccess;
      try {
        storage = getStorage();
        if (matches && !matches(storage.getItem(demoStorageKey))) return storageError("scenario-replaced");
      } catch {
        return storageError("storage-unavailable");
      }
      const seed = createHistoricalDemoSeed();
      if (scenario === "empty") seed.attendance = [];
      const saved = persist(storage, createDemoDocument(seed));
      return saved.status === "success" ? success(scenario === "empty"
        ? "Cenário sem lançamentos iniciado. Abra Registrar presença para fazer o primeiro lançamento."
        : "Demonstração completa restaurada neste navegador.") : saved;
    });
  }

  const operations = {
    async getCurrentProfile() {
      const result = await read((engine) => engine.getCurrentProfile());
      return result && "code" in result ? null : result;
    },
    async selectProfile(profileId) {
      const result = await read((engine) => engine.selectProfile(profileId));
      if (result.status === "success") {
        selectedProfile = profileId;
        selectedRole = null;
      }
      return result;
    },
    async selectRole(role) {
      const result = await read((engine) => engine.selectRole(role));
      if (result.status === "success") {
        selectedRole = role;
        selectedProfile = null;
      }
      return result;
    },
    listUsers: () => read((engine) => engine.listUsers(), { initializeIfMissing: false }),
    getAttendanceRecord: (classId, date) => read((engine) => engine.getAttendanceRecord(classId, date)),
    getDashboard: (weekStart) => read((engine) => engine.getDashboard(weekStart)),
    getReport: (date) => read((engine) => engine.getReport(date), { initializeIfMissing: false }),
    getRegister: (date) => read((engine) => engine.getRegister(date)),
    getClasses: () => read((engine) => engine.getClasses()),
    ...commandsFor(),
  } satisfies DemoAcademicOperations & DemoAccessOperations;

  return {
    ...operations,
    getAttendanceAnalysis: (period: AnalysisPeriod) =>
      read((engine) => engine.getAttendanceAnalysis(period), { initializeIfMissing: false }),
    getAttendanceAnalysisView: (period: AnalysisPeriod, filters?: AcademicFilters) => read(async (engine) => {
      const result = await engine.getAttendanceAnalysis(period, filters);
      return { status: result.status, result, years: engine.getAnalysisYears(), options: engine.getAnalysisClasses(period) };
    }, { initializeIfMissing: false }),
    commandsFor: (generation: string | null) => commandsFor(generation),
    getGeneration() {
      const current = snapshot();
      return current.status === "ok" ? current.document?.generation ?? null : null;
    },
    async initialize() {
      const result = await load();
      return result.status === "ok" ? success("Cenário local pronto.") : result;
    },
    restoreDemo: () => restoreDemo(),
    prepareRestore(expectedGeneration?: string, scenario: DemoScenario = "historical") {
      // Bind confirmation to this scenario, even when an invalid document needs recovery.
      let before: string | null;
      try {
        before = getStorage().getItem(demoStorageKey);
      } catch {
        return () => Promise.resolve(storageError("storage-unavailable"));
      }
      const parsed = before === null ? null : parseDemoDocument(before);
      const generation = parsed?.status === "ok" ? parsed.document.generation : null;
      if (expectedGeneration !== undefined && generation !== expectedGeneration) {
        return () => Promise.resolve(storageError("scenario-replaced"));
      }
      return () => restoreDemo((latest) => {
        if (generation === null) return before === latest;
        if (latest === null) return false;
        const current = parseDemoDocument(latest);
        return current.status === "ok" && current.document.generation === generation;
      }, scenario);
    },
  };
}

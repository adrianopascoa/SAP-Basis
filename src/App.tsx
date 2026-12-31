import { ComponentType, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  Briefcase,
  ChevronDown,
  Clock,
  File,
  FileMinus,
  Layers,
  LayoutGrid,
  Link2,
  LogOut,
  Mail,
  Puzzle,
  Search,
  Shield,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import {
  AppRoute,
  ArmFormState,
  AuthRoute,
  BrmFormState,
  CustomGeneralLogTemplate,
  GeneralLogId,
  GeneralLogValues,
  ImportantLinkItem,
  LogHistoryEntry,
  LogHistoryFormSnapshot,
} from './types/sapLogs';
import type { MonitoringTestId } from './types/monitoramentoGrc';
import type { GreetingShift } from './utils/generalLogs';
import { buildHistoryRestoreTarget } from './utils/historyRestore';
import { DEFAULT_SIGNATURE } from './utils/logGenerators';
import {
  ALLOWED_EMAIL_DOMAIN_ERROR,
  isAllowedCorporateEmail,
} from './utils/authValidation';
import {
  MAX_HISTORY_ENTRIES,
  mergeHistoryEntries,
  parseStoredCustomTemplates,
  parseStoredHistory,
  parseStoredImportantLinks,
  parseStoredStringArray,
  sanitizeHttpUrl,
} from './utils/storageValidation';
import { clearAllDrafts } from './utils/draftStorage';
import { copyTextToClipboard } from './utils/clipboard';
import { prefetchRoute } from './utils/routePrefetch';
import {
  getRouteOrder,
  getUserInitials,
  isAuthRoute,
  parseRouteFromLocation,
} from './utils/appRouting';
import {
  extractArmImportFromLocation,
  extractBrmImportFromLocation,
  stripArmImportQueryFromHash,
  type ArmExtensionImportPayload,
  type BrmExtensionImportPayload,
} from './utils/armExtensionImport';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { ExtensionInstallModal } from './components/ExtensionInstallModal';
import { prefetchNotebookWorkspaceLocal } from './utils/notebookCloudSync';
import { THEME_STORAGE_KEY, getThemeLabel, useTheme } from './hooks/useTheme';
import { useDisableBrowserAutocomplete } from './hooks/useDisableBrowserAutocomplete';
import {
  getLocalPreferencesUpdatedAt,
  isValidThemeMode,
  loadUserPreferencesFromCloud,
  mergePreferencesWithCloud,
  saveUserPreferencesToCloud,
  setLocalPreferencesUpdatedAt,
} from './utils/userPreferencesCloudSync';
import {
  GlobalReminderWatcher,
  type ReminderNavigationRequest,
} from './components/notebook/GlobalReminderWatcher';
import { HeaderRemindersMenu } from './components/notebook/HeaderRemindersMenu';
import type { FullBackupPayload } from './utils/fullBackup';
import type { Su53ToBrmPayload } from './components/extratorSu53/ResultWorkspace';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  PWAInstallButton,
  PWAInstallGuideModal,
  type PWAInstallGuideMode,
} from './components/PWAInstallButton';
import { ThemeToggle } from './components/ThemeToggle';
import { ToastAction, ToastHost, ToastMessage, publishToast } from './components/Toast';

function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstError) {
      await new Promise((resolve) => window.setTimeout(resolve, 300));
      try {
        return await importer();
      } catch {
        throw firstError;
      }
    }
  });
}

const HubView = lazyWithRetry(() =>
  import('./components/HubView').then((m) => ({ default: m.HubView }))
);
const ArmGrcView = lazyWithRetry(() =>
  import('./components/ArmGrcView').then((m) => ({ default: m.ArmGrcView }))
);
const BrmView = lazyWithRetry(() =>
  import('./components/BrmView').then((m) => ({ default: m.BrmView }))
);
const LogsGeraisView = lazyWithRetry(() =>
  import('./components/LogsGeraisView').then((m) => ({ default: m.LogsGeraisView }))
);
const HistoryView = lazyWithRetry(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const SignatureModal = lazyWithRetry(() =>
  import('./components/SignatureModal').then((m) => ({ default: m.SignatureModal }))
);
const AuthFlow = lazyWithRetry(() =>
  import('./components/auth/AuthFlow').then((m) => ({ default: m.AuthFlow }))
);
const LinksView = lazyWithRetry(() =>
  import('./components/LinksView').then((m) => ({ default: m.LinksView }))
);
const ExtratorSu53View = lazyWithRetry(() =>
  import('./components/ExtratorSu53View').then((m) => ({ default: m.ExtratorSu53View }))
);
const MonitoramentoGrcView = lazyWithRetry(() =>
  import('./components/MonitoramentoGrcView').then((m) => ({ default: m.MonitoramentoGrcView }))
);
const GlobalSearchModal = lazyWithRetry(() =>
  import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const FullBackupModal = lazyWithRetry(() =>
  import('./components/FullBackupModal').then((m) => ({ default: m.FullBackupModal }))
);

const SIGNATURE_STORAGE_KEY = 'sap_basis_signature_v1';
const HISTORY_STORAGE_KEY = 'sap_basis_log_history_v1';
const FAVORITE_GENERAL_LOGS_KEY = 'sap_basis_general_favorites_v1';
const CUSTOM_GENERAL_LOGS_KEY = 'sap_basis_custom_general_logs_v1';
const CUSTOM_IMPORTANT_LINKS_KEY = 'sap_basis_custom_important_links_v1';

const PREVIOUS_DEFAULT_SIGNATURE = `Você receberá uma Pesquisa de Satisfação em seu e-mail quando este chamado for encerrado. Sua avaliação é fundamental para que possamos aprimorar nosso atendimento.
Adriano Pascoa| Application Management Services SAP Basis

Atenciosamente,`;

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      return parseRouteFromLocation(window.location, false);
    }
    return 'login';
  });
  const [selectedGeneralLogId, setSelectedGeneralLogId] =
    useState<GeneralLogId>('envio-brm-grc');
  const [pendingReminderNav, setPendingReminderNav] =
    useState<ReminderNavigationRequest | null>(null);
  const [pendingMonitoringTestId, setPendingMonitoringTestId] =
    useState<MonitoringTestId | null>(null);
  const [signature, setSignature] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(SIGNATURE_STORAGE_KEY);
      if (!saved || saved === PREVIOUS_DEFAULT_SIGNATURE) {
        return DEFAULT_SIGNATURE;
      }
      return saved;
    } catch {
      return DEFAULT_SIGNATURE;
    }
  });

  const [history, setHistory] = useState<LogHistoryEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      return parseStoredHistory(raw);
    } catch {
      return [];
    }
  });

  const [favoriteGeneralIds, setFavoriteGeneralIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITE_GENERAL_LOGS_KEY);
      return parseStoredStringArray(raw);
    } catch {
      return [];
    }
  });

  const [customGeneralTemplates, setCustomGeneralTemplates] = useState<CustomGeneralLogTemplate[]>(
    () => {
      try {
        const raw = window.localStorage.getItem(CUSTOM_GENERAL_LOGS_KEY);
        return parseStoredCustomTemplates(raw);
      } catch {
        return [];
      }
    }
  );

  const [customImportantLinks, setCustomImportantLinks] = useState<ImportantLinkItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(CUSTOM_IMPORTANT_LINKS_KEY);
      return parseStoredImportantLinks(raw);
    } catch {
      return [];
    }
  });

  const [pendingOpenCreateCustom, setPendingOpenCreateCustom] = useState(false);
  const [pendingBrmImport, setPendingBrmImport] = useState<Su53ToBrmPayload | null>(null);
  const [pendingArmRestore, setPendingArmRestore] = useState<{
    form: ArmFormState;
    fromSnapshot: boolean;
  } | null>(null);
  const [pendingArmExtensionImport, setPendingArmExtensionImport] =
    useState<ArmExtensionImportPayload | null>(() => {
      if (typeof window === 'undefined') return null;
      return extractArmImportFromLocation(window.location);
    });
  const [pendingBrmExtensionImport, setPendingBrmExtensionImport] =
    useState<BrmExtensionImportPayload | null>(() => {
      if (typeof window === 'undefined') return null;
      return extractBrmImportFromLocation(window.location);
    });
  const [pendingBrmRestore, setPendingBrmRestore] = useState<{
    form: BrmFormState;
    fromSnapshot: boolean;
  } | null>(null);
  const [pendingLogsGeraisRestore, setPendingLogsGeraisRestore] = useState<{
    templateId: GeneralLogId;
    greetingMode: 'auto' | GreetingShift;
    values?: GeneralLogValues;
    customFieldValues?: Record<string, string>;
    fromSnapshot: boolean;
  } | null>(null);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);
  const [isFullBackupModalOpen, setIsFullBackupModalOpen] = useState(false);
  const [hubRefreshNonce, setHubRefreshNonce] = useState(0);
  const [installGuideMode, setInstallGuideMode] = useState<PWAInstallGuideMode | null>(null);
  const [isAppMenuOpen, setIsAppMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [hasVisitedHub, setHasVisitedHub] = useState<boolean>(() => route === 'hub');
  const [hasVisitedExtrator, setHasVisitedExtrator] = useState<boolean>(
    () => route === 'extrator-su53'
  );
  const [hasVisitedMonitoramento, setHasVisitedMonitoramento] = useState<boolean>(
    () => route === 'monitoramento-grc'
  );
  const { theme, isDark, setTheme, toggleTheme } = useTheme();
  const appMenuRef = useRef<HTMLElement>(null);
  const appMenuCloseTimerRef = useRef<number | null>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<LogHistoryEntry[]>(history);
  historyRef.current = history;
  const customImportantLinksRef = useRef<ImportantLinkItem[]>(customImportantLinks);
  customImportantLinksRef.current = customImportantLinks;
  const prefsSnapshotRef = useRef({
    signature,
    favoriteGeneralIds,
    customGeneralTemplates,
    customImportantLinks,
    theme,
  });
  prefsSnapshotRef.current = {
    signature,
    favoriteGeneralIds,
    customGeneralTemplates,
    customImportantLinks,
    theme,
  };
  const cloudPrefsReadyForUserRef = useRef<string | null>(null);
  const skipNextCloudPrefsPushRef = useRef(false);

  useEffect(() => {
    if (!isProfileMenuOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileMenuOpen]);

  const clearAppMenuCloseTimer = useCallback(() => {
    if (appMenuCloseTimerRef.current !== null) {
      window.clearTimeout(appMenuCloseTimerRef.current);
      appMenuCloseTimerRef.current = null;
    }
  }, []);

  const openAppMenu = useCallback(() => {
    clearAppMenuCloseTimer();
    setIsProfileMenuOpen(false);
    setIsAppMenuOpen(true);
  }, [clearAppMenuCloseTimer]);

  const scheduleCloseAppMenu = useCallback(() => {
    clearAppMenuCloseTimer();
    appMenuCloseTimerRef.current = window.setTimeout(() => {
      setIsAppMenuOpen(false);
      appMenuCloseTimerRef.current = null;
    }, 160);
  }, [clearAppMenuCloseTimer]);

  useEffect(() => {
    return () => clearAppMenuCloseTimer();
  }, [clearAppMenuCloseTimer]);

  useEffect(() => {
    if (!isAppMenuOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (appMenuRef.current && !appMenuRef.current.contains(event.target as Node)) {
        clearAppMenuCloseTimer();
        setIsAppMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearAppMenuCloseTimer();
        setIsAppMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAppMenuOpen, clearAppMenuCloseTimer]);

  useEffect(() => {
    let isMounted = true;

    const searchParams = new URLSearchParams(window.location.search);
    const rawHash = window.location.hash.replace(/^#/, '');
    const hashParams =
      rawHash && !rawHash.startsWith('/') ? new URLSearchParams(rawHash) : null;
    const authCallbackType = hashParams?.get('type') || searchParams.get('type');
    const authCallbackError =
      hashParams?.get('error_description') ||
      searchParams.get('error_description') ||
      hashParams?.get('error') ||
      searchParams.get('error');

    // Prefetch do chunk do BasisNote em paralelo à verificação de sessão para eliminar waterfall
    prefetchRoute('hub');

    // 1. Obter sessão inicial do Supabase
    supabase.auth.getSession().then(({ data: { session: initialSession }, error }) => {
      if (!isMounted) return;
      if (error) {
        console.error('Erro ao verificar sessão inicial:', error);
      }

      const initialEmail = initialSession?.user?.email;
      if (initialSession && (!initialEmail || !isAllowedCorporateEmail(initialEmail))) {
        void supabase.auth.signOut();
        setSession(null);
        setAuthLoading(false);
        setRoute('login');
        publishToast('warning', 'Acesso restrito', ALLOWED_EMAIL_DOMAIN_ERROR);
        return;
      }

      if (initialSession) {
        const initialUserKey =
          initialSession.user?.email?.toLowerCase() || initialSession.user?.id || 'local-default';
        void prefetchNotebookWorkspaceLocal(initialUserKey);
      }

      setSession(initialSession);
      setAuthLoading(false);

      const hasSession = !!initialSession;
      const target = parseRouteFromLocation(window.location, hasSession);
      setRoute(target);

      if (authCallbackError) {
        publishToast(
          'warning',
          'Link inválido ou expirado',
          'Caso já tenha confirmado seu cadastro, tente entrar com seu e-mail e senha.'
        );
      } else if (hasSession && authCallbackType === 'signup') {
        publishToast(
          'success',
          'Cadastro confirmado!',
          'Seu e-mail foi validado com sucesso.'
        );
      }
    });

    // 2. Ouvir alterações de sessão em tempo real
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (!isMounted) return;

      const sessionEmail = currentSession?.user?.email;
      if (currentSession && (!sessionEmail || !isAllowedCorporateEmail(sessionEmail))) {
        void supabase.auth.signOut();
        setSession(null);
        setRoute('login');
        publishToast('warning', 'Acesso restrito', ALLOWED_EMAIL_DOMAIN_ERROR);
        return;
      }

      setSession(currentSession);

      // Tratamento do evento PASSWORD_RECOVERY enviado por e-mail
      if (event === 'PASSWORD_RECOVERY') {
        setRoute('redefinir-senha');
        return;
      }

      if (event === 'SIGNED_IN') {
        setRoute((prev) => {
          if (prev === 'login' || prev === 'cadastro') {
            return 'hub';
          }
          if (prev === 'redefinir-senha') {
            return 'redefinir-senha';
          }
          return isAuthRoute(prev) ? 'hub' : prev;
        });
        return;
      }

      if (event === 'SIGNED_OUT') {
        setRoute('login');
        return;
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const activeTransitionRef = useRef<{ route: AppRoute; className: string }>({
    route,
    className: 'page-transition-enter',
  });
  if (activeTransitionRef.current.route !== route) {
    const prevOrder = getRouteOrder(activeTransitionRef.current.route);
    const nextOrder = getRouteOrder(route);
    const nextClass =
      prevOrder >= 0 && nextOrder >= 0 && prevOrder !== nextOrder
        ? nextOrder > prevOrder
          ? 'page-transition-forward'
          : 'page-transition-backward'
        : 'page-transition-enter';
    activeTransitionRef.current = { route, className: nextClass };
  }
  const transitionClass = activeTransitionRef.current.className;

  const prevRouteRef = useRef<AppRoute>(route);
  const [progressKey, setProgressKey] = useState(0);
  const [showRouteProgress, setShowRouteProgress] = useState(false);

  useEffect(() => {
    if (!session) {
      setHasVisitedHub(false);
      setHasVisitedExtrator(false);
      setHasVisitedMonitoramento(false);
      return;
    }
    if (route === 'hub') {
      setHasVisitedHub(true);
    }
    if (route === 'extrator-su53') {
      setHasVisitedExtrator(true);
    }
    if (route === 'monitoramento-grc') {
      setHasVisitedMonitoramento(true);
    }
  }, [route, session]);

  useEffect(() => {
    if (prevRouteRef.current !== route) {
      prevRouteRef.current = route;
      window.scrollTo({ top: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      setProgressKey((k) => k + 1);
      setShowRouteProgress(true);
    }
  }, [route]);

  useEffect(() => {
    if (!showRouteProgress) return;
    const timer = window.setTimeout(() => setShowRouteProgress(false), 380);
    return () => window.clearTimeout(timer);
  }, [showRouteProgress, progressKey]);

  useEffect(() => {
    if (authLoading) return;

    const isAuth = isAuthRoute(route);
    const targetHash = isAuth ? `#/${route}` : route === 'hub' ? '' : `#/${route}`;
    const targetUrl = targetHash ? `/${targetHash}` : '/';
    const currentUrl = `${window.location.pathname}${window.location.hash}`;
    if (currentUrl !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
  }, [route, authLoading]);

  useEffect(() => {
    const handleLocationChange = () => {
      const incomingArmImport = extractArmImportFromLocation(window.location);
      const incomingBrmImport = extractBrmImportFromLocation(window.location);
      if (incomingArmImport || incomingBrmImport) {
        if (incomingArmImport) setPendingArmExtensionImport(incomingArmImport);
        if (incomingBrmImport) setPendingBrmExtensionImport(incomingBrmImport);
        const cleanedHash = stripArmImportQueryFromHash(window.location.hash);
        const nextUrl = `${window.location.pathname}${cleanedHash}`;
        window.history.replaceState(null, '', nextUrl);
      }
      const hasSession = !!session;
      const matched = parseRouteFromLocation(window.location, hasSession);
      setRoute(matched);
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, [session]);

  useEffect(() => {
    if (authLoading || !session) return;
    if (pendingArmExtensionImport && route !== 'arm-grc') {
      setRoute('arm-grc');
    } else if (pendingBrmExtensionImport && route !== 'brm-manutencao') {
      setRoute('brm-manutencao');
    }
  }, [authLoading, session, pendingArmExtensionImport, pendingBrmExtensionImport, route]);

  useEffect(() => {
    if (authLoading) return;

    if (!session) {
      if (!isAuthRoute(route)) {
        setRoute('login');
      }
    } else {
      if (route === 'login' || route === 'cadastro') {
        setRoute('hub');
      }
    }
  }, [session, route, authLoading]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIGNATURE_STORAGE_KEY, signature);
    } catch {
      // Ignore storage quota errors
    }
  }, [signature]);

  const didMountHistoryRef = useRef(false);

  useEffect(() => {
    if (!didMountHistoryRef.current) {
      didMountHistoryRef.current = true;
      return;
    }

    const persistHistory = () => {
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyRef.current));
      } catch {
        // Ignore storage quota errors
      }
    };

    const timer = window.setTimeout(persistHistory, 250);
    const handleVisibilityOrPageHide = () => {
      if (document.visibilityState === 'hidden') {
        window.clearTimeout(timer);
        persistHistory();
      }
    };

    window.addEventListener('pagehide', persistHistory);
    document.addEventListener('visibilitychange', handleVisibilityOrPageHide);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', persistHistory);
      document.removeEventListener('visibilitychange', handleVisibilityOrPageHide);
    };
  }, [history]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITE_GENERAL_LOGS_KEY, JSON.stringify(favoriteGeneralIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteGeneralIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CUSTOM_GENERAL_LOGS_KEY,
        JSON.stringify(customGeneralTemplates)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customGeneralTemplates]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CUSTOM_IMPORTANT_LINKS_KEY,
        JSON.stringify(customImportantLinks)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customImportantLinks]);

  // Real-time cross-tab sync for theme, history, and personal preferences (zero Supabase cost)
  useEffect(() => {
    const handleCrossTabStorage = (event: StorageEvent) => {
      if (!event.key || event.newValue === null) return;

      if (event.key === THEME_STORAGE_KEY) {
        if (isValidThemeMode(event.newValue)) {
          skipNextCloudPrefsPushRef.current = true;
          setTheme(event.newValue);
        }
        return;
      }

      if (event.key === SIGNATURE_STORAGE_KEY) {
        skipNextCloudPrefsPushRef.current = true;
        setSignature(event.newValue || DEFAULT_SIGNATURE);
        return;
      }

      if (event.key === HISTORY_STORAGE_KEY) {
        setHistory(parseStoredHistory(event.newValue));
        return;
      }

      if (event.key === FAVORITE_GENERAL_LOGS_KEY) {
        skipNextCloudPrefsPushRef.current = true;
        setFavoriteGeneralIds(parseStoredStringArray(event.newValue));
        return;
      }

      if (event.key === CUSTOM_GENERAL_LOGS_KEY) {
        skipNextCloudPrefsPushRef.current = true;
        setCustomGeneralTemplates(parseStoredCustomTemplates(event.newValue));
        return;
      }

      if (event.key === CUSTOM_IMPORTANT_LINKS_KEY) {
        skipNextCloudPrefsPushRef.current = true;
        setCustomImportantLinks(parseStoredImportantLinks(event.newValue));
      }
    };

    window.addEventListener('storage', handleCrossTabStorage);
    return () => window.removeEventListener('storage', handleCrossTabStorage);
  }, [setTheme]);

  // Load and merge user preferences from Supabase Cloud on sign-in
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) {
      cloudPrefsReadyForUserRef.current = null;
      return;
    }

    let cancelled = false;
    void loadUserPreferencesFromCloud(session.user.user_metadata).then((cloudPrefs) => {
      if (cancelled) return;
      const current = prefsSnapshotRef.current;
      const localUpdatedAt = getLocalPreferencesUpdatedAt();

      if (cloudPrefs) {
        const { merged, shouldPushToCloud, changedLocal } = mergePreferencesWithCloud(
          {
            ...current,
            updatedAt: localUpdatedAt,
          },
          cloudPrefs,
          DEFAULT_SIGNATURE
        );

        if (changedLocal) {
          skipNextCloudPrefsPushRef.current = true;
          setSignature(merged.signature);
          setFavoriteGeneralIds(merged.favoriteGeneralIds);
          setCustomGeneralTemplates(merged.customGeneralTemplates);
          setCustomImportantLinks(merged.customImportantLinks);
          if (merged.theme) {
            setTheme(merged.theme);
          }
          setLocalPreferencesUpdatedAt(merged.updatedAt);
        } else if (shouldPushToCloud) {
          void saveUserPreferencesToCloud({
            ...current,
            updatedAt: localUpdatedAt || new Date().toISOString(),
          });
        }
      } else {
        const hasLocalCustomData =
          current.signature !== DEFAULT_SIGNATURE ||
          current.favoriteGeneralIds.length > 0 ||
          current.customGeneralTemplates.length > 0 ||
          current.customImportantLinks.length > 0 ||
          current.theme !== 'light';
        if (hasLocalCustomData) {
          const ts = localUpdatedAt || new Date().toISOString();
          setLocalPreferencesUpdatedAt(ts);
          void saveUserPreferencesToCloud({ ...current, updatedAt: ts });
        }
      }

      cloudPrefsReadyForUserRef.current = uid;
    });

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, setTheme]);

  // Debounced cloud sync whenever personal preferences change
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid || cloudPrefsReadyForUserRef.current !== uid) return;

    if (skipNextCloudPrefsPushRef.current) {
      skipNextCloudPrefsPushRef.current = false;
      return;
    }

    const updatedAt = new Date().toISOString();
    setLocalPreferencesUpdatedAt(updatedAt);

    const timer = window.setTimeout(() => {
      void saveUserPreferencesToCloud({
        signature,
        favoriteGeneralIds,
        customGeneralTemplates,
        customImportantLinks,
        theme,
        updatedAt,
      });
    }, 800);

    return () => window.clearTimeout(timer);
  }, [
    session?.user?.id,
    signature,
    favoriteGeneralIds,
    customGeneralTemplates,
    customImportantLinks,
    theme,
  ]);

  const notify = useCallback(
    (
      type: ToastMessage['type'],
      title: string,
      description?: string,
      action?: ToastAction
    ) => {
      publishToast(type, title, description, action);
    },
    []
  );

  const activeUserKey =
    session?.user?.email?.toLowerCase() || session?.user?.id || 'local-default';

  const handleRestoreFullBackup = useCallback(
    async (payload: FullBackupPayload) => {
      if (payload.data.notebookWorkspace) {
        const { saveNotebookWorkspaceForUser } = await import('./utils/notebookStorage');
        await saveNotebookWorkspaceForUser(activeUserKey, payload.data.notebookWorkspace);
        setHubRefreshNonce((n) => n + 1);
      }
      setHistory(payload.data.history);
      setCustomImportantLinks(payload.data.customImportantLinks);
      setCustomGeneralTemplates(payload.data.customGeneralTemplates);
      setFavoriteGeneralIds(payload.data.favoriteGeneralIds);
      setSignature(payload.data.signature || DEFAULT_SIGNATURE);
      setTheme(payload.data.theme);
      notify(
        'success',
        'Backup completo restaurado',
        'Todos os dados foram aplicados e serão sincronizados automaticamente.'
      );
    },
    [activeUserKey, notify, setTheme]
  );

  const handleSaveSignature = useCallback(
    (next: string) => {
      setSignature(next);
      notify('success', 'Assinatura salva', 'Atualizada para todos os próximos logs e e-mails.');
    },
    [notify]
  );

  const handleToggleFavoriteGeneralLog = useCallback((id: GeneralLogId) => {
    setFavoriteGeneralIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleSaveCustomGeneralLog = useCallback(
    (draft: {
      id?: string;
      title: string;
      description: string;
      hasGreeting: boolean;
      bodyTemplate: string;
    }): CustomGeneralLogTemplate => {
      const saved: CustomGeneralLogTemplate = {
        id: draft.id || `custom-${Date.now()}`,
        title: draft.title,
        description: draft.description,
        hasGreeting: draft.hasGreeting,
        bodyTemplate: draft.bodyTemplate,
        updatedAt: new Date().toISOString(),
      };

      setCustomGeneralTemplates((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [...prev, saved];
      });
      setSelectedGeneralLogId(saved.id);
      notify(
        'success',
        draft.id ? 'Modelo atualizado' : 'Modelo personalizado criado',
        saved.title
      );
      return saved;
    },
    [notify]
  );

  const handleDeleteCustomGeneralLog = useCallback(
    (id: string) => {
      setCustomGeneralTemplates((prev) => prev.filter((item) => item.id !== id));
      setFavoriteGeneralIds((prev) => prev.filter((item) => item !== id));
      setSelectedGeneralLogId((prev) => (prev === id ? 'envio-brm-grc' : prev));
      notify('info', 'Modelo removido', 'O modelo personalizado foi excluído.');
    },
    [notify]
  );

  const handleAddImportantLink = useCallback(
    (draft: { label: string; url: string }) => {
      const safeUrl = sanitizeHttpUrl(draft.url);
      const cleanLabel = draft.label.trim();
      if (!safeUrl || !cleanLabel) return;

      const created: ImportantLinkItem = {
        id: `custom-link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: cleanLabel,
        url: safeUrl,
        isCustom: true,
      };
      setCustomImportantLinks((prev) => [...prev, created]);
      notify('success', 'Link adicionado', created.label);
    },
    [notify]
  );

  const handleUpdateImportantLink = useCallback(
    (id: string, draft: { label: string; url: string }) => {
      const safeUrl = sanitizeHttpUrl(draft.url);
      const cleanLabel = draft.label.trim();
      if (!safeUrl || !cleanLabel) return;

      setCustomImportantLinks((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, label: cleanLabel, url: safeUrl } : item
        )
      );
      notify('success', 'Link atualizado', cleanLabel);
    },
    [notify]
  );

  const handleDeleteImportantLink = useCallback(
    (id: string) => {
      const removed = customImportantLinksRef.current.find((item) => item.id === id);
      if (!removed) return;
      setCustomImportantLinks((prev) => prev.filter((item) => item.id !== id));
      notify('info', 'Link removido', removed.label, {
        label: 'Desfazer',
        onClick: () => {
          setCustomImportantLinks((prev) =>
            prev.some((item) => item.id === removed.id) ? prev : [...prev, removed]
          );
        },
      });
    },
    [notify]
  );

  const handleLogGenerated = useCallback(
    (payload: {
      area: 'ARM' | 'BRM' | 'GERAIS';
      moduleLabel: string;
      actionLabel: string;
      chamado: string;
      solicitante: string;
      content: string;
      formSnapshot?: LogHistoryFormSnapshot;
    }) => {
      const entry: LogHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        ...payload,
      };
      setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
    },
    []
  );

  const handleCopyEntry = useCallback(
    async (entry: LogHistoryEntry) => {
      await copyTextToClipboard(entry.content);
      notify('success', 'Log copiado', `${entry.actionLabel} (${entry.chamado || 'Registro'})`);
    },
    [notify]
  );

  const handleReopenHistoryEntry = useCallback(
    (entry: LogHistoryEntry) => {
      const target = buildHistoryRestoreTarget(entry, customGeneralTemplates);
      if (target.route === 'arm-grc') {
        setPendingArmRestore({ form: target.form, fromSnapshot: target.fromSnapshot });
        setRoute('arm-grc');
        return;
      }
      if (target.route === 'brm-manutencao') {
        setPendingBrmRestore({ form: target.form, fromSnapshot: target.fromSnapshot });
        setRoute('brm-manutencao');
        return;
      }
      setSelectedGeneralLogId(target.templateId);
      setPendingLogsGeraisRestore({
        templateId: target.templateId,
        greetingMode: target.greetingMode,
        values: target.values,
        customFieldValues: target.customFieldValues,
        fromSnapshot: target.fromSnapshot,
      });
      setRoute('logs-gerais');
    },
    [customGeneralTemplates]
  );

  const handleDeleteHistoryEntry = useCallback(
    (id: string) => {
      const removed = historyRef.current.find((item) => item.id === id);
      if (!removed) return;
      setHistory((prev) => prev.filter((item) => item.id !== id));
      notify('info', 'Registro removido do histórico', removed.chamado || removed.actionLabel, {
        label: 'Desfazer',
        onClick: () => {
          setHistory((prev) =>
            prev.some((item) => item.id === removed.id)
              ? prev
              : [removed, ...prev].slice(0, MAX_HISTORY_ENTRIES)
          );
        },
      });
    },
    [notify]
  );

  const handleImportHistory = useCallback(
    (importedEntries: LogHistoryEntry[], skippedCount: number) => {
      const result = mergeHistoryEntries(historyRef.current, importedEntries);
      setHistory(result.merged);

      if (result.addedCount === 0) {
        notify(
          'info',
          'Nenhum registro novo importado',
          `${result.duplicateCount} registro(s) já estavam presentes no histórico.`
        );
        return;
      }

      const notes: string[] = [];
      if (result.duplicateCount > 0) {
        notes.push(`${result.duplicateCount} duplicado(s) ignorado(s)`);
      }
      if (skippedCount > 0) {
        notes.push(`${skippedCount} inválido(s) descartado(s)`);
      }
      if (result.truncatedCount > 0) {
        notes.push(`mantidos os ${MAX_HISTORY_ENTRIES} mais recentes`);
      }

      notify(
        'success',
        `Backup importado (${result.addedCount} ${result.addedCount === 1 ? 'novo' : 'novos'})`,
        notes.length > 0
          ? notes.join(' · ')
          : `Total atual no histórico: ${result.merged.length} registros.`
      );
    },
    [notify]
  );

  const handleClearAllHistory = useCallback(() => {
    const currentHistory = historyRef.current;
    if (currentHistory.length === 0) return;
    const backup = [...currentHistory];
    setHistory([]);
    notify('info', 'Histórico limpo', `${backup.length} registros removidos.`, {
      label: 'Desfazer',
      onClick: () => {
        setHistory(backup);
      },
    });
  }, [notify]);

  const handleLoginSuccess = useCallback(
    (email: string) => {
      setRoute('hub');
      notify('success', 'Login realizado!', `Bem-vindo de volta, ${email}`);
    },
    [notify]
  );

  const handleLogout = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Erro ao encerrar sessão:', err);
    }
    clearAllDrafts();
    setHasVisitedExtrator(false);
    setHasVisitedMonitoramento(false);
    setIsGlobalSearchOpen(false);
    setIsSignatureModalOpen(false);
    setIsExtensionModalOpen(false);
    setIsProfileMenuOpen(false);
    setPendingBrmImport(null);
    setPendingArmRestore(null);
    setPendingArmExtensionImport(null);
    setPendingBrmExtensionImport(null);
    setPendingBrmRestore(null);
    setPendingLogsGeraisRestore(null);
    setPendingReminderNav(null);
    setPendingMonitoringTestId(null);
    void import('./utils/su53SessionStorage').then((m) => m.clearActiveWorkspaceAsync());
    setSession(null);
    setRoute('login');
    notify('info', 'Sessão encerrada', 'Você saiu da sua conta.');
  }, [notify]);

  const isArmActive = route === 'arm-grc';
  const isBrmActive = route === 'brm-manutencao';
  const shouldRenderAuth = !session || (isAuthRoute(route) && route === 'redefinir-senha');

  useDisableBrowserAutocomplete(!authLoading && !shouldRenderAuth);

  // Global Ctrl+K / Cmd+K quick search shortcut
  useEffect(() => {
    if (authLoading || shouldRenderAuth) return;
    const handleGlobalSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalSearchShortcut);
    return () => window.removeEventListener('keydown', handleGlobalSearchShortcut);
  }, [authLoading, shouldRenderAuth]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#090E17] text-slate-500 dark:text-slate-400 text-sm">
        <div className="w-8 h-8 border-3 border-[#2563EB] border-t-transparent rounded-full animate-spin mb-3" />
        <span className="font-medium text-slate-600 dark:text-slate-300">Verificando sessão...</span>
      </div>
    );
  }

  if (shouldRenderAuth) {
    const currentAuthRoute = isAuthRoute(route) ? (route as AuthRoute) : 'login';
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#090E17] text-slate-500 dark:text-slate-400 text-sm">
              Carregando autenticação...
            </div>
          }
        >
          <AuthFlow
            currentRoute={currentAuthRoute}
            onNavigate={(nextRoute) => setRoute(nextRoute)}
            onLoginSuccess={handleLoginSuccess}
            onNotify={notify}
            theme={theme}
            onToggleTheme={toggleTheme}
            onSelectTheme={setTheme}
          />
        </Suspense>
        <ToastHost />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div
      className={
        route === 'hub' || route === 'extrator-su53'
          ? 'fixed inset-0 flex flex-col bg-[#F4F6F9] dark:bg-[#090E17] text-[#1E293B] dark:text-[#F1F5F9] overflow-hidden'
          : route === 'arm-grc' ||
              route === 'brm-manutencao' ||
              route === 'logs-gerais' ||
              route === 'monitoramento-grc'
            ? 'min-h-screen xl:h-screen xl:supports-[height:100dvh]:h-dvh flex flex-col bg-[#F4F6F9] dark:bg-[#090E17] text-[#1E293B] dark:text-[#F1F5F9] overflow-x-clip xl:overflow-hidden'
            : route === 'links' || route === 'historico'
              ? 'min-h-screen lg:h-screen lg:supports-[height:100dvh]:h-dvh flex flex-col bg-[#F4F6F9] dark:bg-[#090E17] text-[#1E293B] dark:text-[#F1F5F9] overflow-x-clip lg:overflow-hidden'
              : 'min-h-screen flex flex-col bg-[#F4F6F9] dark:bg-[#090E17] text-[#1E293B] dark:text-[#F1F5F9] overflow-x-clip'
      }
    >
      {showRouteProgress && (
        <div
          key={`progress-${progressKey}`}
          className="route-progress-bar"
          aria-hidden="true"
          onAnimationEnd={() => setShowRouteProgress(false)}
        />
      )}
      {/* Top Bar Contract: 1 row, 3 zones with segmented pill nav & profile menu */}
      <header className="shrink-0 md:sticky md:top-0 z-40 bg-white/95 dark:bg-[#111927]/95 border-b border-[#E0E4EC] dark:border-[#233046] shadow-[0_2px_12px_-2px_rgba(15,23,42,0.06)] dark:shadow-none">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 md:gap-4 lg:gap-6">
          {/* Zone 1: Brand logo (kept untouched on the left) */}
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setRoute('hub')}
            aria-label="BASIS - BasisNote"
            className="inline-flex items-center shrink-0 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F62FE] !opacity-100"
          >
            <img
              src="/basis-logo.png"
              alt="BASIS"
              className="h-13 w-13 object-contain transition-[filter,transform] duration-300 ease-out hover:scale-105 hover:brightness-110 hover:drop-shadow-[0_0_12px_rgba(15,98,254,0.6)] dark:hover:drop-shadow-[0_0_14px_rgba(96,165,250,0.75)] motion-reduce:transition-none motion-reduce:hover:scale-100"
            />
          </button>

          {/* Zone 2: Compact Menu pill with hover-activated 4x2 grid popover */}
          {(() => {
            const navModules = [
              { id: 'hub' as AppRoute, label: 'BasisNote', active: route === 'hub', Icon: File, prefetch: false },
              { id: 'arm-grc' as AppRoute, label: 'ARM', active: isArmActive, Icon: Layers, prefetch: true },
              { id: 'brm-manutencao' as AppRoute, label: 'BRM', active: isBrmActive, Icon: Briefcase, prefetch: true },
              { id: 'logs-gerais' as AppRoute, label: 'Logs Gerais', active: route === 'logs-gerais', Icon: FileMinus, prefetch: true },
              { id: 'extrator-su53' as AppRoute, label: 'Extrator SU53', active: route === 'extrator-su53', Icon: Search, prefetch: true },
              { id: 'monitoramento-grc' as AppRoute, label: 'Monitoramento', active: route === 'monitoramento-grc', Icon: Shield, prefetch: true },
              { id: 'links' as AppRoute, label: 'Links', active: route === 'links', Icon: Link2, prefetch: true },
              { id: 'historico' as AppRoute, label: 'Histórico', active: route === 'historico', Icon: Clock, prefetch: true },
            ];
            const activeModuleLabel = navModules.find((item) => item.active)?.label ?? 'BasisNote';

            return (
              <nav
                ref={appMenuRef}
                aria-label="Navegação principal"
                onMouseEnter={openAppMenu}
                onMouseLeave={scheduleCloseAppMenu}
                className="flex relative items-center justify-center"
              >
                <button
                  type="button"
                  data-list-row-btn="true"
                  aria-haspopup="menu"
                  aria-expanded={isAppMenuOpen}
                  aria-controls="header-app-menu-panel"
                  onClick={() => {
                    clearAppMenuCloseTimer();
                    setIsProfileMenuOpen(false);
                    setIsAppMenuOpen((prev) => !prev);
                  }}
                  className={`inline-flex items-center gap-2 sm:gap-2.5 px-3.5 sm:pl-4 sm:pr-3.5 py-2 rounded-full border text-sm font-bold tracking-tight transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F62FE] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111927] active:scale-[0.98] !opacity-100 ${
                    isAppMenuOpen
                      ? 'bg-[#EFF6FF] border-[#60A5FA] text-[#003865] shadow-[0_6px_16px_-4px_rgba(15,98,254,0.18)] dark:bg-[#162945] dark:border-[#3B82F6] dark:text-white dark:shadow-[0_6px_16px_-4px_rgba(15,98,254,0.35)]'
                      : 'bg-white border-[#E0E4EC] text-[#003865] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.08)] dark:bg-[#1C273A] dark:border-[#334155] dark:text-[#F1F5F9] dark:shadow-none hover:bg-[#F8FAFC] hover:border-[#CBD5E1] dark:hover:bg-[#233046] dark:hover:border-[#3B4F70]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 shrink-0">
                    <LayoutGrid
                      className={`w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA] shrink-0 transition-transform duration-200 ease-out ${
                        isAppMenuOpen ? 'scale-110' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>Menu</span>
                  </span>
                  <span className="hidden sm:block w-px h-3.5 bg-[#CBD5E1] dark:bg-[#2E3F5B] shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-[#0F62FE] dark:bg-[#0F172A]/70 dark:text-[#7CC4FF] dark:border-[#334155] text-[12px] font-semibold leading-none whitespace-nowrap">
                    {activeModuleLabel}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-300 shrink-0 transition-transform duration-200 ease-out ${
                      isAppMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  id="header-app-menu-panel"
                  role="menu"
                  aria-label="Menu de módulos"
                  aria-hidden={!isAppMenuOpen}
                  className={`fixed left-1/2 -translate-x-1/2 top-16 pt-2 sm:absolute sm:top-full sm:pt-3 z-50 transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] origin-top ${
                    isAppMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 visible pointer-events-auto'
                      : 'opacity-0 -translate-y-2 scale-[0.97] invisible pointer-events-none'
                  }`}
                >
                  <div className="w-[min(calc(100vw-1.5rem),560px)] rounded-2xl bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#334155] ring-1 ring-slate-900/5 dark:ring-white/5 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.30),0_8px_20px_-6px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_64px_-12px_rgba(0,0,0,0.75),0_8px_24px_-6px_rgba(0,0,0,0.5)] p-3 sm:p-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                      {navModules.map(({ id, label, active, Icon, prefetch }) => (
                        <button
                          key={id}
                          type="button"
                          role="menuitem"
                          tabIndex={isAppMenuOpen ? 0 : -1}
                          data-list-row-btn="true"
                          onClick={() => {
                            clearAppMenuCloseTimer();
                            setRoute(id);
                            setIsAppMenuOpen(false);
                          }}
                          onMouseEnter={prefetch ? () => prefetchRoute(id) : undefined}
                          onFocus={prefetch ? () => prefetchRoute(id) : undefined}
                          aria-current={active ? 'page' : undefined}
                          className={`group flex flex-col items-center justify-center gap-2.5 px-2.5 py-4 rounded-xl border transition-[color,background-color,border-color,box-shadow] duration-150 cursor-pointer !opacity-100 ${
                            active
                              ? 'bg-[#EFF6FF] dark:bg-[#162945] border-[#60A5FA] dark:border-[#3B82F6] shadow-[0_2px_8px_-2px_rgba(15,98,254,0.18)]'
                              : 'bg-[#F8FAFC] dark:bg-[#161F30] border-[#E2E8F0] dark:border-[#233046] hover:bg-[#EFF6FF]/70 dark:hover:bg-[#1E2E4A] hover:border-[#93C5FD] dark:hover:border-[#3B82F6]'
                          }`}
                        >
                      <span
                        className={`w-10 h-10 rounded-xl inline-flex items-center justify-center transition-colors duration-150 ${
                          active
                            ? 'bg-[#0F62FE] text-white shadow-[0_6px_14px_-4px_rgba(15,98,254,0.55)]'
                            : 'bg-white dark:bg-[#0F172A] text-[#334155] dark:text-slate-200 shadow-[0_2px_6px_-1px_rgba(15,23,42,0.08)] dark:shadow-none group-hover:text-[#0F62FE] dark:group-hover:text-[#60A5FA]'
                        }`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span
                        className={`text-[13px] font-bold leading-tight text-center whitespace-nowrap ${
                          active
                            ? 'text-[#0F62FE] dark:text-[#60A5FA]'
                            : 'text-[#1E293B] dark:text-slate-100'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </nav>
            );
          })()}

          {/* Zone 3: Actions (Quick Search + Reminders + Instalar App + Profile Dropdown) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              id="header-global-search-btn"
              type="button"
              data-list-row-btn="true"
              onClick={() => setIsGlobalSearchOpen(true)}
              aria-label="Busca rápida (Ctrl+K)"
              title="Busca rápida (Ctrl+K)"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full text-xs font-medium text-slate-600 dark:text-slate-300 bg-[#F1F5F9] dark:bg-[#1C273A] border border-slate-200/90 dark:border-[#233046] hover:text-[#003865] dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#233046] transition-colors cursor-pointer !opacity-100 whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Ctrl+K
              </span>
            </button>

            <HeaderRemindersMenu
              userKey={session?.user?.email?.toLowerCase() || session?.user?.id || 'local-default'}
              userId={session?.user?.id}
              userEmail={session?.user?.email || undefined}
              onNotify={notify}
              onNavigateToHubTarget={(request) => {
                setPendingReminderNav(request);
                setRoute('hub');
              }}
            />

            <div ref={profileMenuRef} className="relative">
              <button
                id="header-profile-menu-btn"
                type="button"
                data-list-row-btn="true"
                aria-haspopup="menu"
                aria-expanded={isProfileMenuOpen}
                aria-label="Menu da conta"
                onClick={() => setIsProfileMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 p-0.5 pr-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#1E2E4A] transition-colors cursor-pointer !opacity-100"
              >
                <span className="w-8 h-8 rounded-full bg-[#003865] dark:bg-[#0F62FE] text-white text-xs font-bold inline-flex items-center justify-center shadow-xs">
                  {getUserInitials(session)}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-300 transition-transform ${
                    isProfileMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isProfileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu do usuário"
                  className="menu-panel-enter absolute right-0 mt-2 w-60 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#111927] shadow-surface-menu py-1.5 z-50"
                >
                  <div className="px-3.5 py-2 border-b border-[#E0E4EC] dark:border-[#233046]">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Conta conectada
                    </p>
                    <p className="text-xs font-medium text-[#1E293B] dark:text-slate-100 truncate mt-0.5">
                      {session?.user?.email || 'Sessão ativa'}
                    </p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsSignatureModalOpen(true);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-medium text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] hover:text-[#003865] dark:hover:bg-[#1E2E4A] dark:hover:text-[#60A5FA] inline-flex items-center gap-2.5 transition-colors !opacity-100"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                      <span>Assinatura E-mail</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsExtensionModalOpen(true);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-medium text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] hover:text-[#003865] dark:hover:bg-[#1E2E4A] dark:hover:text-[#60A5FA] inline-flex items-center gap-2.5 transition-colors !opacity-100"
                    >
                      <Puzzle className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                      <span>Basis Capture</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setIsFullBackupModalOpen(true);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs font-medium text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] hover:text-[#003865] dark:hover:bg-[#1E2E4A] dark:hover:text-[#60A5FA] inline-flex items-center gap-2.5 transition-colors !opacity-100"
                    >
                      <Archive className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                      <span>Backup Completo</span>
                    </button>

                    <PWAInstallButton
                      variant="menuItem"
                      onAction={() => setIsProfileMenuOpen(false)}
                      onOpenInstallGuide={(mode) => {
                        setIsProfileMenuOpen(false);
                        setInstallGuideMode(mode);
                      }}
                    />

                    <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#1E293B] dark:text-slate-100">
                        {getThemeLabel(theme)}
                      </span>
                      <ThemeToggle
                        theme={theme}
                        onToggle={toggleTheme}
                        onSelectTheme={setTheme}
                      />
                    </div>

                    <div className="mt-1 pt-1 border-t border-[#E0E4EC] dark:border-[#233046]">
                      <button
                        type="button"
                        role="menuitem"
                        data-list-row-btn="true"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          void handleLogout();
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-2.5 transition-colors !opacity-100"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Sair</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 ${
          route === 'extrator-su53'
            ? 'pt-4 pb-0 min-h-0 flex flex-col overflow-hidden'
            : route === 'hub'
              ? 'py-4 min-h-0 flex flex-col overflow-hidden'
              : route === 'arm-grc' ||
                  route === 'brm-manutencao' ||
                  route === 'logs-gerais' ||
                  route === 'monitoramento-grc'
                ? 'py-6 xl:py-4 xl:min-h-0 xl:flex xl:flex-col'
                : route === 'links' || route === 'historico'
                  ? 'py-6 lg:py-4 lg:min-h-0 lg:flex lg:flex-col'
                  : 'py-6'
        }`}
      >
        <RouteErrorBoundary resetKey={route}>
          <Suspense
            fallback={
              <div className="bg-white dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] rounded-lg p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Carregando módulo...
              </div>
            }
          >
          {(hasVisitedHub || route === 'hub') && (
            <div
              className={route === 'hub' ? `${transitionClass} flex-1 min-h-0 flex flex-col` : 'hidden'}
              aria-hidden={route !== 'hub'}
            >
              <HubView
                key={hubRefreshNonce}
                userKey={activeUserKey}
                userId={session?.user?.id}
                userEmail={session?.user?.email || undefined}
                isActive={route === 'hub'}
                isDark={isDark}
                onNotify={notify}
                pendingReminderNav={pendingReminderNav}
                onConsumePendingReminderNav={() => setPendingReminderNav(null)}
              />
            </div>
          )}

          {(hasVisitedExtrator || route === 'extrator-su53') && (
            <div
              className={
                route === 'extrator-su53'
                  ? `${transitionClass} flex-1 min-h-0 h-full flex flex-col`
                  : 'hidden'
              }
              aria-hidden={route !== 'extrator-su53'}
            >
              <ExtratorSu53View
                isActive={route === 'extrator-su53'}
                onNotify={notify}
                onCloseToHub={() => setRoute('hub')}
                onSendToBrm={(payload) => {
                  setPendingBrmImport(payload);
                  setRoute('brm-manutencao');
                }}
              />
            </div>
          )}

          {(hasVisitedMonitoramento || route === 'monitoramento-grc') && (
            <div
              className={
                route === 'monitoramento-grc'
                  ? `${transitionClass} xl:flex-1 xl:min-h-0 xl:flex xl:flex-col`
                  : 'hidden'
              }
              aria-hidden={route !== 'monitoramento-grc'}
            >
              <MonitoramentoGrcView
                pendingTestSelection={pendingMonitoringTestId}
                onConsumePendingTestSelection={() => setPendingMonitoringTestId(null)}
                onNotify={notify}
                onCloseToHub={() => setRoute('hub')}
              />
            </div>
          )}

          {route !== 'extrator-su53' && route !== 'hub' && route !== 'monitoramento-grc' && (
          <div
            key={route}
            className={
              route === 'arm-grc' || route === 'brm-manutencao' || route === 'logs-gerais'
                ? `${transitionClass} xl:flex-1 xl:min-h-0 xl:flex xl:flex-col`
                : route === 'links' || route === 'historico'
                  ? `${transitionClass} lg:flex-1 lg:min-h-0 lg:flex lg:flex-col`
                  : transitionClass
            }
          >

            {route === 'arm-grc' && (
              <ArmGrcView
                signature={signature}
                pendingHistoryRestore={pendingArmRestore}
                onConsumePendingHistoryRestore={() => setPendingArmRestore(null)}
                pendingExtensionImport={pendingArmExtensionImport}
                onConsumePendingExtensionImport={() => setPendingArmExtensionImport(null)}
                onLogGenerated={handleLogGenerated}
                onNotify={notify}
                onCloseToHub={() => setRoute('hub')}
              />
            )}

            {route === 'brm-manutencao' && (
              <BrmView
                mode="manutencao"
                signature={signature}
                pendingSu53Import={pendingBrmImport}
                onConsumePendingSu53Import={() => setPendingBrmImport(null)}
                pendingHistoryRestore={pendingBrmRestore}
                onConsumePendingHistoryRestore={() => setPendingBrmRestore(null)}
                pendingExtensionImport={pendingBrmExtensionImport}
                onConsumePendingExtensionImport={() => setPendingBrmExtensionImport(null)}
                onLogGenerated={handleLogGenerated}
                onNotify={notify}
                onCloseToHub={() => setRoute('hub')}
              />
            )}

            {route === 'logs-gerais' && (
              <LogsGeraisView
                initialTemplateId={selectedGeneralLogId}
                signature={signature}
                customGeneralTemplates={customGeneralTemplates}
                favoriteGeneralIds={favoriteGeneralIds}
                pendingOpenCreateCustom={pendingOpenCreateCustom}
                onConsumePendingOpenCreateCustom={() => setPendingOpenCreateCustom(false)}
                pendingHistoryRestore={pendingLogsGeraisRestore}
                onConsumePendingHistoryRestore={() => setPendingLogsGeraisRestore(null)}
                onToggleFavoriteGeneralLog={handleToggleFavoriteGeneralLog}
                onSaveCustomGeneralLog={handleSaveCustomGeneralLog}
                onDeleteCustomGeneralLog={handleDeleteCustomGeneralLog}
                onLogGenerated={handleLogGenerated}
                onNotify={notify}
                onCloseToHub={() => setRoute('hub')}
              />
            )}

            {route === 'historico' && (
              <HistoryView
                entries={history}
                onCopyEntry={handleCopyEntry}
                onReopenEntry={handleReopenHistoryEntry}
                onDeleteEntry={handleDeleteHistoryEntry}
                onImportHistory={handleImportHistory}
                onClearAll={handleClearAllHistory}
                onBackToHub={() => setRoute('hub')}
                onNotify={notify}
              />
            )}

            {route === 'links' && (
              <LinksView
                customImportantLinks={customImportantLinks}
                onAddImportantLink={handleAddImportantLink}
                onUpdateImportantLink={handleUpdateImportantLink}
                onDeleteImportantLink={handleDeleteImportantLink}
                onBackToHub={() => setRoute('hub')}
              />
            )}
          </div>
          )}
        </Suspense>
        </RouteErrorBoundary>
      </main>

      {isSignatureModalOpen && (
        <Suspense fallback={null}>
          <SignatureModal
            isOpen={isSignatureModalOpen}
            signature={signature}
            onSave={handleSaveSignature}
            onClose={() => setIsSignatureModalOpen(false)}
          />
        </Suspense>
      )}

      <PWAInstallGuideModal
        isOpen={installGuideMode !== null}
        mode={installGuideMode || 'browser'}
        onClose={() => setInstallGuideMode(null)}
      />

      <ExtensionInstallModal
        isOpen={isExtensionModalOpen}
        onClose={() => setIsExtensionModalOpen(false)}
        onNotify={notify}
      />

      {isFullBackupModalOpen && (
        <Suspense fallback={null}>
          <FullBackupModal
            isOpen={isFullBackupModalOpen}
            onClose={() => setIsFullBackupModalOpen(false)}
            userKey={activeUserKey}
            history={history}
            customImportantLinks={customImportantLinks}
            customGeneralTemplates={customGeneralTemplates}
            favoriteGeneralIds={favoriteGeneralIds}
            signature={signature}
            theme={theme}
            onRestoreBackup={handleRestoreFullBackup}
            onNotify={notify}
          />
        </Suspense>
      )}

      {isGlobalSearchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            isOpen={isGlobalSearchOpen}
            onClose={() => setIsGlobalSearchOpen(false)}
            userKey={activeUserKey}
            customGeneralTemplates={customGeneralTemplates}
            customImportantLinks={customImportantLinks}
            history={history}
            onNavigateRoute={(targetRoute) => setRoute(targetRoute)}
            onSelectGeneralLog={(templateId) => {
              setSelectedGeneralLogId(templateId);
              setRoute('logs-gerais');
            }}
            onSelectMonitoringTest={(testId) => {
              setPendingMonitoringTestId(testId);
              setRoute('monitoramento-grc');
            }}
            onNavigateNotebookPage={(request) => {
              setPendingReminderNav(request);
              setRoute('hub');
            }}
            onCopyHistoryEntry={handleCopyEntry}
          />
        </Suspense>
      )}

      <GlobalReminderWatcher
        userKey={session?.user?.email?.toLowerCase() || session?.user?.id || 'local-default'}
        userId={session?.user?.id}
        userEmail={session?.user?.email || undefined}
        onNotify={notify}
        onNavigateToHubTarget={(request) => {
          setPendingReminderNav(request);
          setRoute('hub');
        }}
      />
      <ToastHost />
      <OfflineIndicator />
    </div>
  );
}

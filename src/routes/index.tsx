import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  Dumbbell,
  Flag,
  Footprints,
  Heart,
  ListChecks,
  LoaderCircle,
  LogOut,
  MessageCircle,
  Mountain,
  Pencil,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Undo2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFirebaseAuth } from "@/components/firebase-provider";
import { TrainingCharts } from "@/components/training-charts";
import { ActivityInboxReview } from "@/components/activity-inbox";
import { CrossTrainingSection } from "@/components/cross-training";
import { ActivityCalendar } from "@/components/activity-calendar";
import { ActivityDetailDialog, type DetailTarget } from "@/components/activity-detail-dialog";
import { HrZonesDialog } from "@/components/hr-zones-dialog";
import { MilestonesDialog } from "@/components/milestones-dialog";
import { AccumulatedKmDialog } from "@/components/km-accumulated-dialog";
import { CurrentWeekDialog } from "@/components/current-week-dialog";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { PlannedSessionDialog } from "@/components/planned-session-dialog";
import { PreparationWrappedDialog } from "@/components/preparation-wrapped-dialog";
import { RaceDayDialog } from "@/components/race-day-dialog";
import { WeeklyShareDialog } from "@/components/weekly-share-dialog";
import { CoachAnalysisCard } from "@/components/coach-analysis-card";
import { CoachChat } from "@/components/coach-chat";
import { CoachPlanAdjustmentsPanel } from "@/components/coach-plan-adjustments";
import { InstallAppButton, PwaPanel } from "@/components/pwa-panel";
import {
  SeasonalAmbientOverlay,
  SeasonalBannerPhoto,
  SeasonalDetailsItem,
} from "@/components/seasonal-banner";
import {
  COACH_AI_DISABLED_MESSAGE,
  COACH_AI_ENABLED,
  COACH_ANALYSES_STORAGE_KEY,
  buildCoachChatPrompt,
  buildGlobalPlanCoachPrompt,
  buildWeeklyCoachPrompt,
  coachChatStorageKey,
  createSavedCoachAnalysis,
  formatSavedCoachSubtitle,
  parseStoredCoachAnalyses,
  pruneExpiredCoachAnalyses,
  requestGeminiCoachAnalysis,
  sessionCoachCacheKey,
  weeklyCoachCacheKey,
  type CoachAnalysesMap,
  type SavedCoachAnalysis,
} from "@/lib/gemini-coach";
import {
  applyCoachAdjustmentProposals,
  buildCoachPlanAdjustmentPrompt,
  requestCoachPlanAdjustments,
  type CoachPlanAdjustmentProposal,
} from "@/lib/coach-adjustments";
import { dispatchSessionReminders, loadReminderSettings } from "@/lib/session-reminders";
import { buildSessionShoeInfo, computeCoachShoeWear } from "@/lib/coach-shoes";
import { isLegacyDefaultShoes, resolveShoeForSession, type Shoe } from "@/lib/shoes";
import { buildBackupPayload, parseBackupPayload } from "@/lib/backup";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  clearSessionMovesInCloud,
  clearUserProgressInCloud,
  deleteSessionMoveFromCloud,
  deleteSessionPlanOverrideFromCloud,
  deleteSessionTypeFromCloud,
  ensureUserProfile,
  loadCloudState,
  saveActivityAssignmentToCloud,
  saveActivityDetailToCloud,
  saveCoachAnalysisToCloud,
  saveCrossTrainingToCloud,
  saveExtraSessionToCloud,
  savePrivateSettingsToCloud,
  saveRaceDayStrategyToCloud,
  saveRunnerProfileToCloud,
  saveSessionGarminTypeToCloud,
  saveSessionMoveToCloud,
  saveSessionPlanOverrideToCloud,
  saveSessionResultToCloud,
  saveSessionTypeToCloud,
  saveSyncedBatchToCloud,
  saveShoesToCloud,
  saveShoeAssignmentToCloud,
  seedMissingLocalStateToCloud,
  subscribeCloudState,
} from "@/lib/cloud-sync";
import {
  CARBS_PER_GEL_OPTIONS,
  CARBS_PER_HOUR_OPTIONS,
  DEFAULT_CARBS_PER_GEL,
  DEFAULT_CARBS_PER_HOUR,
  DEFAULT_SUB4_PROFILE,
  SESSION_TYPES,
  GARMIN_RUN_TYPES,
  MAX_SESSION_NOTES_LENGTH,
  MAX_THRESHOLD_HR,
  MIN_THRESHOLD_HR,
  START,
  THRESHOLD,
  WEEKDAY_NAMES_ES,
  addDays,
  currentWeek,
  daysToRace,
  currentMilestone,
  formatShortDuration,
  generateTrainingPlan,
  isDefaultExampleProfile,
  mergeSynced,
  mergeCrossTraining,
  sortCrossTraining,
  mergeActivityDetails,
  extractActivityDetail,
  computeKmSplits,
  extractRoutePoints,
  crossCategory,
  isRunningType,
  detectGarminRunType,
  getWeekStrengthTransferRecommendation,
  normalizeCarbsPerGel,
  normalizeCarbsPerHour,
  normalizeThresholdHr,
  resolveSeasonalTheme,
  roundTo2Decimals,
  runTypeHeadline,
  sanitizeSessionNotes,
  sessionBreakdown,
  weekdayOfDate,
  type CrossTraining,
  type ActivityDetail,
  type ActivityDetails,
  type MilestoneSpec,
  type RaceDayStrategy,
  type RunnerProfile,
  type TargetModality,
  zone,
  duration,
  distanceStatus,
  pace,
  parseDuration,
  reconcileActivities,
  activityKey,
  acceptActivity,
  type ActivityInbox,
  applyMoves,
  applyPlanOverrides,
  applyTypeOverrides,
  migrateResults,
  isDate,
  weekDays,
  type Results,
  type Moves,
  type SessionPlanOverrides,
  type TypeOverrides,
  type GarminRunType,
  type GarminRunTypeOverrides,
  type Session,
  type SessionType,
  type Result,
  type Activity as GarminActivity,
} from "@/lib/training";
const COVER_IMAGE_URL = `${import.meta.env.BASE_URL}images/marathon-road.jpg`;
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Planificador Carreras · Mi entrenamiento" },
      {
        name: "description",
        content:
          "Planificador de carreras: tu camino al maratón en menos de cuatro horas. Plan de 21 semanas, sesiones, zonas cardíacas y sincronización con Garmin a través de Intervals.icu.",
      },
      { property: "og:title", content: "Planificador Carreras" },
      {
        property: "og:description",
        content: "21 semanas. Un objetivo. Tu preparación para el 25 de abril de 2027.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: COVER_IMAGE_URL },
      { name: "twitter:image", content: COVER_IMAGE_URL },
    ],
  }),
  component: Index,
});
const num = (n: number) => n.toLocaleString("es", { maximumFractionDigits: 1 });
const dayLabel = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("es", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
const shortPlanDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const longPlanDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("es", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const blank: Result = {
  km: 0,
  seconds: 0,
  hr: 0,
  cadence: 0,
  zones: [],
  completed: false,
  source: "manual",
};
function Progress({ value, max }: { value: number; max: number }) {
  return <progress className="metric-progress" max={max || 1} value={Math.min(value, max || 1)} />;
}
function getTodayString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
const JOSE_ACCOUNT_EMAIL = "josegose2021@gmail.com";
const USER_STORAGE_KEYS = [
  "sub4-profile",
  "sub4-generated-plan",
  "sub4-results",
  "sub4-moves",
  "sub4-types",
  "sub4-plan-overrides",
  "sub4-garmin-types",
  "sub4-cross-training",
  "sub4-inbox",
  "sub4-details",
  "sub4-athlete",
  "sub4-key",
  "sub4-sync",
  "sub4-shoes",
  "sub4-shoe-assignments",
  "sub4-race-day-strategy",
  COACH_ANALYSES_STORAGE_KEY,
  "sub4-jose-plan",
  "sub4-cloud-uid",
] as const;

function clearLocalTrainingStorage() {
  try {
    for (const storageKey of USER_STORAGE_KEYS) {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // ignore storage errors
  }
}

function Index() {
  const { user, authReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError } =
    useFirebaseAuth();
  const [today, setToday] = useState(getTodayString());
  const [selected, setSelected] = useState<number | "all">(1);
  const [filter, setFilter] = useState("Todas");
  const [results, setResults] = useState<Results>({});
  const [crossTraining, setCrossTraining] = useState<CrossTraining[]>([]);
  const [moves, setMoves] = useState<Moves>({});
  const [typeOverrides, setTypeOverrides] = useState<TypeOverrides>({});
  const [planOverrides, setPlanOverrides] = useState<SessionPlanOverrides>({});
  const [garminRunTypes, setGarminRunTypes] = useState<GarminRunTypeOverrides>({});
  const [inbox, setInbox] = useState<ActivityInbox>({ extras: [], assignments: {}, pending: [] });
  const [reviewing, setReviewing] = useState(false);
  const syncLock = useRef(false);
  const syncRef = useRef<(manual?: boolean) => Promise<void>>(async () => {});
  const [rescheduling, setRescheduling] = useState<Session | null>(null);
  const [inspectingPlan, setInspectingPlan] = useState<Session | null>(null);
  const [profile, setProfile] = useState<RunnerProfile | null>(null);
  const [profileNameDraft, setProfileNameDraft] = useState("");
  const [carbsPerGelDraft, setCarbsPerGelDraft] = useState<number>(DEFAULT_CARBS_PER_GEL);
  const [carbsPerHourDraft, setCarbsPerHourDraft] = useState<number>(DEFAULT_CARBS_PER_HOUR);
  const [thresholdHrDraft, setThresholdHrDraft] = useState<string>(String(THRESHOLD));
  const [reconfiguring, setReconfiguring] = useState(false);
  const [ready, setReady] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [fatalCloudError, setFatalCloudError] = useState<Error | null>(null);
  const [config, setConfig] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [athlete, setAthlete] = useState("");
  const [key, setKey] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const [lastSync, setLastSync] = useState("");
  const [editing, setEditing] = useState<Session | null>(null);
  const [tab, setTab] = useState("Resumen");
  const [shoes, setShoes] = useState<Shoe[]>([]);
  const [shoeAssignments, setShoeAssignments] = useState<Record<string, string>>({});
  const [raceDayStrategy, setRaceDayStrategy] = useState<RaceDayStrategy | null>(null);
  const [raceDayOpen, setRaceDayOpen] = useState(false);
  const [cachedJosePlan, setCachedJosePlan] = useState(false);
  const [coachAnalyses, setCoachAnalyses] = useState<CoachAnalysesMap>({});
  const [dismissedWeekCoach, setDismissedWeekCoach] = useState<Record<number, boolean>>({});
  const [weekCoachState, setWeekCoachState] = useState({
    open: false,
    week: 1,
    loading: false,
    text: "",
    error: "",
  });
  const [globalCoachState, setGlobalCoachState] = useState({
    open: false,
    loading: false,
    text: "",
    error: "",
  });
  const [chatOpen, setChatOpen] = useState(false);
  const [adjustmentsOpen, setAdjustmentsOpen] = useState(false);
  const [adjustmentsState, setAdjustmentsState] = useState<{
    loading: boolean;
    error: string;
    summary: string;
    proposals: CoachPlanAdjustmentProposal[];
    rejectedCount: number;
  }>({
    loading: false,
    error: "",
    summary: "",
    proposals: [],
    rejectedCount: 0,
  });
  const weekCoachAbortRef = useRef<AbortController | null>(null);
  const globalCoachAbortRef = useRef<AbortController | null>(null);
  const adjustmentsAbortRef = useRef<AbortController | null>(null);

  const resetLocalTrainingState = useCallback(() => {
    setProfile(null);
    setProfileNameDraft("");
    setResults({});
    setMoves({});
    setTypeOverrides({});
    setPlanOverrides({});
    setGarminRunTypes({});
    setCrossTraining([]);
    setInbox({ extras: [], assignments: {}, pending: [] });
    setActivityDetails({});
    setAthlete("");
    setKey("");
    setLastSync("");
    setShoes([]);
    setShoeAssignments({});
    setRaceDayStrategy(null);
    setCoachAnalyses({});
    setDismissedWeekCoach({});
    setWeekCoachState({ open: false, week: 1, loading: false, text: "", error: "" });
    setChatOpen(false);
    adjustmentsAbortRef.current?.abort();
    setAdjustmentsOpen(false);
    setAdjustmentsState({
      loading: false,
      error: "",
      summary: "",
      proposals: [],
      rejectedCount: 0,
    });
    setCachedJosePlan(false);
    setSelected(currentWeek(getTodayString()));
    setFilter("Todas");
    setReconfiguring(false);
    setConfig(false);
  }, []);

  const handleSignOut = async () => {
    clearLocalTrainingStorage();
    resetLocalTrainingState();
    setCloudSynced(false);
    await signOutUser();
  };

  useEffect(() => {
    if (!authReady) return;
    const email = user?.email?.toLowerCase() ?? "";
    if (email === JOSE_ACCOUNT_EMAIL) {
      setCachedJosePlan(true);
      try {
        localStorage.setItem("sub4-jose-plan", "1");
      } catch {
        // ignore
      }
    } else {
      setCachedJosePlan(false);
      try {
        localStorage.removeItem("sub4-jose-plan");
      } catch {
        // ignore
      }
    }
  }, [authReady, user?.email]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("sub4-shoes", JSON.stringify(shoes));
    } catch {
      // ignore
    }
  }, [shoes, ready]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("sub4-shoe-assignments", JSON.stringify(shoeAssignments));
    } catch {
      // ignore
    }
  }, [shoeAssignments, ready]);

  useEffect(() => {
    if (!ready || !raceDayStrategy) return;
    try {
      localStorage.setItem("sub4-race-day-strategy", JSON.stringify(raceDayStrategy));
    } catch {
      // ignore
    }
  }, [raceDayStrategy, ready]);

  const handleSaveShoes = (nextShoes: Shoe[]) => {
    setShoes(nextShoes);
    try {
      localStorage.setItem("sub4-shoes", JSON.stringify(nextShoes));
    } catch {
      // ignore
    }
    if (user?.uid && user.emailVerified) {
      void saveShoesToCloud(user.uid, nextShoes).catch((err) => {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  };

  const handleAssignShoe = (sessionId: string, shoeId: string) => {
    setShoeAssignments((prev) => {
      const next = { ...prev };
      if (shoeId) {
        next[sessionId] = shoeId;
      } else {
        delete next[sessionId];
      }
      return next;
    });
    if (user?.uid && user.emailVerified) {
      void saveShoeAssignmentToCloud(user.uid, sessionId, shoeId).catch((err) => {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  };

  const handleSaveRaceDayStrategy = (nextStrategy: RaceDayStrategy) => {
    setRaceDayStrategy(nextStrategy);
    try {
      localStorage.setItem("sub4-race-day-strategy", JSON.stringify(nextStrategy));
    } catch {
      // ignore
    }
    if (
      profile &&
      (nextStrategy.carbsPerGel !== undefined || nextStrategy.carbsPerHourTarget !== undefined)
    ) {
      const nextCarbsGel = normalizeCarbsPerGel(nextStrategy.carbsPerGel ?? profile.carbsPerGel);
      const nextCarbsHour = normalizeCarbsPerHour(
        nextStrategy.carbsPerHourTarget ?? profile.carbsPerHourTarget,
      );
      if (profile.carbsPerGel !== nextCarbsGel || profile.carbsPerHourTarget !== nextCarbsHour) {
        const updatedProfile: RunnerProfile = {
          ...profile,
          carbsPerGel: nextCarbsGel,
          carbsPerHourTarget: nextCarbsHour,
        };
        setProfile(updatedProfile);
        setCarbsPerGelDraft(nextCarbsGel);
        setCarbsPerHourDraft(nextCarbsHour);
        try {
          localStorage.setItem("sub4-profile", JSON.stringify(updatedProfile));
        } catch {
          // ignore
        }
        if (user?.uid && user.emailVerified) {
          void saveRunnerProfileToCloud(user.uid, updatedProfile).catch((err) => {
            setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
          });
        }
      }
    }
    if (user?.uid && user.emailVerified) {
      void saveRaceDayStrategyToCloud(user.uid, nextStrategy).catch((err) => {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      });
    }
  };

  const [activityDetails, setActivityDetails] = useState<ActivityDetails>({});
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [kmDialogOpen, setKmDialogOpen] = useState(false);
  const [weekDialogOpen, setWeekDialogOpen] = useState(false);
  const [hrZonesOpen, setHrZonesOpen] = useState(false);
  const [milestonesOpen, setMilestonesOpen] = useState(false);
  const [weeklyShareOpen, setWeeklyShareOpen] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const activeDetailKeyRef = useRef<string | null>(null);
  const localSnapshotRef = useRef({
    today,
    profile,
    results,
    moves,
    typeOverrides,
    planOverrides,
    garminRunTypes,
    crossTraining,
    inbox,
    activityDetails,
    athlete,
    key,
    lastSync,
    shoes,
    shoeAssignments,
    raceDayStrategy,
    coachAnalyses,
  });
  localSnapshotRef.current = {
    today,
    profile,
    results,
    moves,
    typeOverrides,
    planOverrides,
    garminRunTypes,
    crossTraining,
    inbox,
    activityDetails,
    athlete,
    key,
    lastSync,
    shoes,
    shoeAssignments,
    raceDayStrategy,
    coachAnalyses,
  };
  if (fatalCloudError) throw fatalCloudError;
  useEffect(() => {
    if (authError) {
      setNotice(authError);
      clearAuthError();
    }
  }, [authError, clearAuthError]);
  useEffect(() => {
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    setToday(day);
    try {
      let loadedProfile: RunnerProfile | null = null;
      const savedProfileRaw = localStorage.getItem("sub4-profile");
      if (savedProfileRaw) {
        const parsed = JSON.parse(savedProfileRaw) as Partial<RunnerProfile> | null;
        if (
          parsed &&
          typeof parsed === "object" &&
          typeof parsed.raceDate === "string" &&
          isDate(parsed.raceDate)
        ) {
          const parsedModality =
            parsed.modality === "half-marathon" ||
            parsed.modality === "marathon" ||
            parsed.modality === "long-trail"
              ? parsed.modality
              : undefined;
          const parsedMilestones = Array.isArray(parsed.customMilestones)
            ? parsed.customMilestones.filter(
                (m) =>
                  m &&
                  typeof m.id === "string" &&
                  typeof m.name === "string" &&
                  typeof m.date === "string" &&
                  isDate(m.date) &&
                  typeof m.distanceKm === "number" &&
                  Number.isFinite(m.distanceKm) &&
                  (m.priority === "B" || m.priority === "C"),
              )
            : undefined;
          loadedProfile = {
            name: typeof parsed.name === "string" ? parsed.name.trim() : "",
            ...(typeof parsed.raceName === "string" && parsed.raceName.trim()
              ? { raceName: parsed.raceName }
              : {}),
            raceDate: parsed.raceDate,
            ...(parsedModality ? { modality: parsedModality } : {}),
            ...(typeof parsed.elevationGain === "number" && Number.isFinite(parsed.elevationGain)
              ? { elevationGain: Math.max(0, Math.min(20000, Math.round(parsed.elevationGain))) }
              : {}),
            ...(typeof parsed.age === "number" && Number.isFinite(parsed.age)
              ? { age: Math.max(15, Math.min(90, Math.round(parsed.age))) }
              : {}),
            experience:
              parsed.experience === "beginner" || parsed.experience === "experienced"
                ? parsed.experience
                : "intermediate",
            ...(parsed.recentDistance === "10k" || parsed.recentDistance === "hm"
              ? { recentDistance: parsed.recentDistance }
              : {}),
            ...(typeof parsed.recentTime === "string" && parsed.recentTime.trim()
              ? { recentTime: parsed.recentTime }
              : {}),
            targetTime:
              typeof parsed.targetTime === "string" && parsed.targetTime.trim()
                ? parsed.targetTime
                : parsedModality === "half-marathon"
                  ? "01:45:00"
                  : parsedModality === "long-trail"
                    ? "05:00:00"
                    : "04:00:00",
            thresholdHr:
              typeof parsed.thresholdHr === "number" && Number.isFinite(parsed.thresholdHr)
                ? normalizeThresholdHr(parsed.thresholdHr)
                : THRESHOLD,
            totalWeeks:
              typeof parsed.totalWeeks === "number" && Number.isFinite(parsed.totalWeeks)
                ? Math.max(8, Math.min(24, Math.round(parsed.totalWeeks)))
                : 21,
            sessionsPerWeek:
              parsed.sessionsPerWeek === 3 || parsed.sessionsPerWeek === 5
                ? parsed.sessionsPerWeek
                : 4,
            trainingDays:
              Array.isArray(parsed.trainingDays) && parsed.trainingDays.length > 0
                ? parsed.trainingDays
                : DEFAULT_SUB4_PROFILE.trainingDays,
            ...(parsedMilestones && parsedMilestones.length > 0
              ? { customMilestones: parsedMilestones }
              : {}),
            ...(typeof parsed.carbsPerGel === "number" && Number.isFinite(parsed.carbsPerGel)
              ? { carbsPerGel: normalizeCarbsPerGel(parsed.carbsPerGel) }
              : {}),
            ...(typeof parsed.carbsPerHourTarget === "number" &&
            Number.isFinite(parsed.carbsPerHourTarget)
              ? { carbsPerHourTarget: normalizeCarbsPerHour(parsed.carbsPerHourTarget) }
              : {}),
            ...(typeof parsed.isExamplePlan === "boolean"
              ? { isExamplePlan: parsed.isExamplePlan }
              : {}),
            ...(typeof parsed.createdAt === "string" ? { createdAt: parsed.createdAt } : {}),
          };
        }
      }
      setProfile(loadedProfile);
      setProfileNameDraft(loadedProfile?.name ?? "");
      setCarbsPerGelDraft(normalizeCarbsPerGel(loadedProfile?.carbsPerGel));
      setCarbsPerHourDraft(normalizeCarbsPerHour(loadedProfile?.carbsPerHourTarget));
      setThresholdHrDraft(String(normalizeThresholdHr(loadedProfile?.thresholdHr)));
      const gen = loadedProfile ? generateTrainingPlan(loadedProfile) : null;
      setSelected(gen ? currentWeek(day, gen.startDate, gen.totalWeeks) : currentWeek(day));
      setResults(
        migrateResults(
          JSON.parse(localStorage.getItem("sub4-results") ?? "{}") as Results,
          gen?.plan,
        ),
      );
      setMoves(JSON.parse(localStorage.getItem("sub4-moves") ?? "{}") as Moves);
      setTypeOverrides(JSON.parse(localStorage.getItem("sub4-types") ?? "{}") as TypeOverrides);
      setPlanOverrides(
        JSON.parse(localStorage.getItem("sub4-plan-overrides") ?? "{}") as SessionPlanOverrides,
      );
      setGarminRunTypes(
        JSON.parse(localStorage.getItem("sub4-garmin-types") ?? "{}") as GarminRunTypeOverrides,
      );
      setCrossTraining(
        (JSON.parse(localStorage.getItem("sub4-cross-training") ?? "[]") as CrossTraining[]).map(
          (entry) => ({
            ...entry,
            km: roundTo2Decimals(entry.km),
            seconds: Math.round(entry.seconds || 0),
            hr: Math.round(entry.hr || 0),
            calories: Math.round(entry.calories || 0),
          }),
        ),
      );
      const savedInbox = localStorage.getItem("sub4-inbox");
      if (savedInbox) setInbox(JSON.parse(savedInbox) as ActivityInbox);
      const savedDetails = localStorage.getItem("sub4-details");
      if (savedDetails) setActivityDetails(JSON.parse(savedDetails) as ActivityDetails);
      setAthlete(localStorage.getItem("sub4-athlete") ?? "");
      setKey(localStorage.getItem("sub4-key") ?? "");
      setLastSync(localStorage.getItem("sub4-sync") ?? "");
      setCachedJosePlan(localStorage.getItem("sub4-jose-plan") === "1");
      const savedShoes = localStorage.getItem("sub4-shoes");
      if (savedShoes) {
        try {
          const parsed = JSON.parse(savedShoes);
          if (Array.isArray(parsed)) {
            if (!loadedProfile && isLegacyDefaultShoes(parsed)) {
              localStorage.removeItem("sub4-shoes");
            } else {
              setShoes(parsed);
            }
          }
        } catch {
          // ignore
        }
      }
      const savedAssignments = localStorage.getItem("sub4-shoe-assignments");
      if (savedAssignments) {
        try {
          const parsed = JSON.parse(savedAssignments);
          if (parsed && typeof parsed === "object") {
            setShoeAssignments(parsed);
          }
        } catch {
          // ignore
        }
      }
      const savedRaceDay = localStorage.getItem("sub4-race-day-strategy");
      if (savedRaceDay) {
        try {
          const parsed = JSON.parse(savedRaceDay) as Partial<RaceDayStrategy> | null;
          if (
            parsed &&
            typeof parsed === "object" &&
            typeof parsed.targetTime === "string" &&
            parsed.targetTime.trim() &&
            typeof parsed.gels === "number" &&
            Number.isFinite(parsed.gels)
          ) {
            setRaceDayStrategy({
              targetTime: parsed.targetTime.trim().slice(0, 16),
              strategy: parsed.strategy === "negative" ? "negative" : "constant",
              gels: Math.max(1, Math.min(20, Math.round(parsed.gels))),
              ...(typeof parsed.carbsPerGel === "number" && Number.isFinite(parsed.carbsPerGel)
                ? { carbsPerGel: normalizeCarbsPerGel(parsed.carbsPerGel) }
                : {}),
              ...(typeof parsed.carbsPerHourTarget === "number" &&
              Number.isFinite(parsed.carbsPerHourTarget)
                ? { carbsPerHourTarget: normalizeCarbsPerHour(parsed.carbsPerHourTarget) }
                : {}),
            });
          }
        } catch {
          // ignore
        }
      }
      const savedCoachAnalyses = localStorage.getItem(COACH_ANALYSES_STORAGE_KEY);
      if (savedCoachAnalyses) {
        try {
          const parsed = JSON.parse(savedCoachAnalyses);
          const active = parseStoredCoachAnalyses(parsed, day);
          setCoachAnalyses(active);
          if (Object.keys(active).length === 0) {
            localStorage.removeItem(COACH_ANALYSES_STORAGE_KEY);
          } else {
            localStorage.setItem(COACH_ANALYSES_STORAGE_KEY, JSON.stringify(active));
          }
        } catch {
          // ignore
        }
      }
    } catch {
      setNotice("No se pudieron recuperar los datos guardados.");
    }
    setReady(true);
  }, []);
  useEffect(() => {
    const uid = user?.uid;
    if (!ready || !authReady || !uid || !user.emailVerified) {
      setCloudSynced(false);
      return;
    }
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const onCloudErr = (err: unknown) => {
      if (!cancelled) {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      }
    };
    void (async () => {
      try {
        let prevCloudUid: string | null = null;
        let hadJoseFlag = false;
        try {
          prevCloudUid = localStorage.getItem("sub4-cloud-uid");
          hadJoseFlag = localStorage.getItem("sub4-jose-plan") === "1";
        } catch {
          // ignore
        }
        const switchedAccount = Boolean(
          (prevCloudUid && prevCloudUid !== uid) ||
          (hadJoseFlag && user.email?.toLowerCase() !== JOSE_ACCOUNT_EMAIL),
        );
        if (switchedAccount) {
          clearLocalTrainingStorage();
          resetLocalTrainingState();
        }
        await ensureUserProfile(user);
        const cloud = await loadCloudState(uid);
        if (cancelled) return;
        const snap = localSnapshotRef.current;
        const emptyLocalForSeed = {
          profile: null,
          results: {},
          moves: {},
          typeOverrides: {},
          planOverrides: {},
          garminRunTypes: {},
          crossTrainings: [],
          extras: [],
          assignments: {},
          activityDetails: {},
          settings: { athleteId: "", intervalsKey: "", lastSync: "" },
          shoes: [],
          shoeAssignments: {},
          raceDayStrategy: null,
          coachAnalyses: {},
        };
        const uploaded = await seedMissingLocalStateToCloud(
          uid,
          cloud,
          switchedAccount
            ? emptyLocalForSeed
            : {
                profile: snap.profile,
                results: snap.results,
                moves: snap.moves,
                typeOverrides: snap.typeOverrides,
                planOverrides: snap.planOverrides,
                garminRunTypes: snap.garminRunTypes,
                crossTrainings: snap.crossTraining,
                extras: snap.inbox.extras,
                assignments: snap.inbox.assignments,
                activityDetails: snap.activityDetails,
                settings: {
                  athleteId: snap.athlete,
                  intervalsKey: snap.key,
                  lastSync: snap.lastSync,
                },
                shoes: snap.profile ? snap.shoes : [],
                shoeAssignments: snap.profile ? snap.shoeAssignments : {},
                raceDayStrategy: snap.raceDayStrategy,
                coachAnalyses: snap.coachAnalyses,
              },
        );
        if (cancelled) return;
        try {
          localStorage.setItem("sub4-cloud-uid", uid);
        } catch {
          // ignore
        }
        if (cloud.runnerProfile) {
          setProfile(cloud.runnerProfile);
          setProfileNameDraft(cloud.runnerProfile.name);
          setCarbsPerGelDraft(normalizeCarbsPerGel(cloud.runnerProfile.carbsPerGel));
          setCarbsPerHourDraft(normalizeCarbsPerHour(cloud.runnerProfile.carbsPerHourTarget));
          setThresholdHrDraft(String(normalizeThresholdHr(cloud.runnerProfile.thresholdHr)));
          try {
            const cloudVariant =
              user?.email?.toLowerCase() === JOSE_ACCOUNT_EMAIL
                ? ("jose-2027" as const)
                : undefined;
            const cloudGen = generateTrainingPlan(cloud.runnerProfile, {
              planVariant: cloudVariant,
            });
            localStorage.setItem("sub4-profile", JSON.stringify(cloud.runnerProfile));
            localStorage.setItem("sub4-generated-plan", JSON.stringify(cloudGen.plan));
            if (switchedAccount || !snap.profile) {
              setSelected(currentWeek(snap.today, cloudGen.startDate, cloudGen.totalWeeks));
            }
          } catch {
            // ignore storage errors on cloud hydration
          }
        }
        setResults((old) => (switchedAccount ? cloud.results : { ...old, ...cloud.results }));
        setMoves((old) => (switchedAccount ? cloud.moves : { ...old, ...cloud.moves }));
        setTypeOverrides((old) =>
          switchedAccount ? cloud.typeOverrides : { ...old, ...cloud.typeOverrides },
        );
        setPlanOverrides((old) =>
          switchedAccount ? cloud.planOverrides : { ...old, ...cloud.planOverrides },
        );
        setGarminRunTypes((old) =>
          switchedAccount ? cloud.garminRunTypes : { ...old, ...cloud.garminRunTypes },
        );
        if (Object.keys(cloud.activityDetails).length > 0) {
          setActivityDetails((old) =>
            switchedAccount
              ? cloud.activityDetails
              : mergeActivityDetails(old, cloud.activityDetails),
          );
        }
        if (cloud.runnerProfile || switchedAccount || cloud.shoes.length > 0) {
          setShoes(cloud.shoes);
          try {
            localStorage.setItem("sub4-shoes", JSON.stringify(cloud.shoes));
          } catch {
            // ignore
          }
        }
        if (
          cloud.runnerProfile ||
          switchedAccount ||
          Object.keys(cloud.shoeAssignments).length > 0
        ) {
          setShoeAssignments(cloud.shoeAssignments);
          try {
            localStorage.setItem("sub4-shoe-assignments", JSON.stringify(cloud.shoeAssignments));
          } catch {
            // ignore
          }
        }
        if (cloud.raceDayStrategy) {
          setRaceDayStrategy(cloud.raceDayStrategy);
          try {
            localStorage.setItem("sub4-race-day-strategy", JSON.stringify(cloud.raceDayStrategy));
          } catch {
            // ignore
          }
        } else if (switchedAccount) {
          setRaceDayStrategy(null);
          try {
            localStorage.removeItem("sub4-race-day-strategy");
          } catch {
            // ignore
          }
        }
        if (cloud.crossTrainings.length > 0) {
          setCrossTraining((old) => {
            const byId = new Map(old.map((c) => [c.id, c]));
            for (const c of cloud.crossTrainings) byId.set(c.id, c);
            return [...byId.values()];
          });
        }
        if (
          cloud.extras.length > 0 ||
          Object.keys(cloud.assignments).length > 0 ||
          switchedAccount
        ) {
          setInbox((old) => {
            const baseExtras = switchedAccount ? [] : old.extras;
            const extrasById = new Map(baseExtras.map((e) => [e.id, e]));
            for (const e of cloud.extras) extrasById.set(e.id, e);
            const nextAssignments = switchedAccount
              ? { ...cloud.assignments }
              : { ...old.assignments, ...cloud.assignments };
            const assignedKeys = new Set(Object.keys(nextAssignments));
            const nextPending = switchedAccount
              ? []
              : old.pending.filter((act) => !assignedKeys.has(activityKey(act)));
            const nextInbox = {
              extras: [...extrasById.values()],
              assignments: nextAssignments,
              pending: nextPending,
            };
            localSnapshotRef.current = { ...localSnapshotRef.current, inbox: nextInbox };
            return nextInbox;
          });
        }
        if (Object.keys(cloud.coachAnalyses ?? {}).length > 0 || switchedAccount) {
          setCoachAnalyses((old) => {
            const merged = switchedAccount
              ? { ...(cloud.coachAnalyses ?? {}) }
              : { ...old, ...(cloud.coachAnalyses ?? {}) };
            const pruned = pruneExpiredCoachAnalyses(merged, localSnapshotRef.current.today);
            localSnapshotRef.current = { ...localSnapshotRef.current, coachAnalyses: pruned };
            try {
              localStorage.setItem(COACH_ANALYSES_STORAGE_KEY, JSON.stringify(pruned));
            } catch {
              // ignore
            }
            return pruned;
          });
        }
        if (cloud.settings) {
          if (cloud.settings.athleteId) {
            setAthlete(cloud.settings.athleteId);
            localStorage.setItem("sub4-athlete", cloud.settings.athleteId);
          }
          if (cloud.settings.intervalsKey) {
            setKey(cloud.settings.intervalsKey);
            localStorage.setItem("sub4-key", cloud.settings.intervalsKey);
          }
          if (cloud.settings.lastSync) {
            setLastSync(cloud.settings.lastSync);
            localStorage.setItem("sub4-sync", cloud.settings.lastSync);
          }
        }
        setCloudSynced(true);
        if (uploaded > 0) {
          setNotice("Tus cambios locales se han sincronizado con tu cuenta en la nube.");
        }
        unsubscribe = subscribeCloudState(
          uid,
          {
            onRunnerProfile: (nextProfile) => {
              setProfile(nextProfile);
              setProfileNameDraft(nextProfile.name);
              try {
                localStorage.setItem("sub4-profile", JSON.stringify(nextProfile));
              } catch {
                // ignore storage errors on live sync
              }
            },
            onResults: (nextResults) => setResults(nextResults),
            onMoves: (nextMoves) => setMoves(nextMoves),
            onTypeOverrides: (nextTypes) => setTypeOverrides(nextTypes),
            onPlanOverrides: (nextPlanOverrides) => setPlanOverrides(nextPlanOverrides),
            onGarminRunTypes: (nextGarminTypes) => setGarminRunTypes(nextGarminTypes),
            onCrossTrainings: (nextCross) => setCrossTraining(nextCross),
            onExtras: (nextExtras) =>
              setInbox((old) => {
                const extrasById = new Map(old.extras.map((e) => [e.id, e]));
                for (const e of nextExtras) extrasById.set(e.id, e);
                const nextInbox = { ...old, extras: [...extrasById.values()] };
                localSnapshotRef.current = { ...localSnapshotRef.current, inbox: nextInbox };
                return nextInbox;
              }),
            onAssignments: (nextAssignments) =>
              setInbox((old) => {
                const mergedAssignments = { ...old.assignments, ...nextAssignments };
                const assignedKeys = new Set(Object.keys(mergedAssignments));
                const nextInbox = {
                  ...old,
                  assignments: mergedAssignments,
                  pending: old.pending.filter((act) => !assignedKeys.has(activityKey(act))),
                };
                localSnapshotRef.current = { ...localSnapshotRef.current, inbox: nextInbox };
                return nextInbox;
              }),
            onActivityDetails: (nextDetails) =>
              setActivityDetails((old) => mergeActivityDetails(old, nextDetails)),
            onShoes: (nextShoes) => {
              setShoes(nextShoes);
              try {
                localStorage.setItem("sub4-shoes", JSON.stringify(nextShoes));
              } catch {
                // ignore
              }
            },
            onShoeAssignments: (nextAssignments) => {
              setShoeAssignments(nextAssignments);
              try {
                localStorage.setItem("sub4-shoe-assignments", JSON.stringify(nextAssignments));
              } catch {
                // ignore
              }
            },
            onRaceDayStrategy: (nextStrategy) => {
              setRaceDayStrategy(nextStrategy);
              try {
                localStorage.setItem("sub4-race-day-strategy", JSON.stringify(nextStrategy));
              } catch {
                // ignore
              }
            },
            onCoachAnalyses: (nextAnalyses) =>
              setCoachAnalyses((old) => {
                const pruned = pruneExpiredCoachAnalyses(
                  { ...old, ...nextAnalyses },
                  localSnapshotRef.current.today,
                );
                localSnapshotRef.current = { ...localSnapshotRef.current, coachAnalyses: pruned };
                return pruned;
              }),
            onSettings: (settings) => {
              if (settings.athleteId) {
                setAthlete(settings.athleteId);
                localStorage.setItem("sub4-athlete", settings.athleteId);
              }
              setKey(settings.intervalsKey);
              if (settings.intervalsKey) {
                localStorage.setItem("sub4-key", settings.intervalsKey);
              } else {
                localStorage.removeItem("sub4-key");
              }
              setLastSync(settings.lastSync);
              if (settings.lastSync) {
                localStorage.setItem("sub4-sync", settings.lastSync);
              }
            },
          },
          onCloudErr,
        );
      } catch (err) {
        onCloudErr(err);
      }
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [ready, authReady, user, resetLocalTrainingState]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("sub4-results", JSON.stringify(results));
      } catch {
        setNotice("El navegador no permite guardar los cambios.");
      }
    }
  }, [results, ready]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("sub4-moves", JSON.stringify(moves));
      } catch {
        setNotice("El navegador no permite guardar los cambios.");
      }
    }
  }, [moves, ready]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("sub4-types", JSON.stringify(typeOverrides));
      } catch {
        setNotice("El navegador no permite guardar los tipos de sesión.");
      }
    }
  }, [typeOverrides, ready]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("sub4-plan-overrides", JSON.stringify(planOverrides));
      } catch {
        setNotice("El navegador no permite guardar los ajustes de sesiones.");
      }
    }
  }, [planOverrides, ready]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("sub4-garmin-types", JSON.stringify(garminRunTypes));
      } catch {
        setNotice("El navegador no permite guardar los tipos de carrera de Garmin.");
      }
    }
  }, [garminRunTypes, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("sub4-inbox", JSON.stringify(inbox));
    } catch {
      setNotice("El navegador no permite guardar las carreras pendientes.");
    }
  }, [inbox, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("sub4-cross-training", JSON.stringify(crossTraining));
    } catch {
      setNotice("El navegador no permite guardar los entrenamientos extra.");
    }
  }, [crossTraining, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("sub4-details", JSON.stringify(activityDetails));
    } catch {
      setNotice("El navegador no permite guardar los detalles de actividades.");
    }
  }, [activityDetails, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(COACH_ANALYSES_STORAGE_KEY, JSON.stringify(coachAnalyses));
    } catch {
      // ignore storage errors for cached AI responses
    }
  }, [coachAnalyses, ready]);
  const persistCoachAnalysis = useCallback(
    (entry: SavedCoachAnalysis) => {
      setCoachAnalyses((old) => {
        const next = pruneExpiredCoachAnalyses(
          { ...old, [entry.cacheKey]: entry },
          localSnapshotRef.current.today,
        );
        localSnapshotRef.current = { ...localSnapshotRef.current, coachAnalyses: next };
        try {
          localStorage.setItem(COACH_ANALYSES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (user?.uid && user.emailVerified) {
        void saveCoachAnalysisToCloud(user.uid, entry).catch((err) => {
          setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
        });
      }
    },
    [user?.uid, user?.emailVerified],
  );
  const activeProfile = profile ?? DEFAULT_SUB4_PROFILE;
  const isJosePlan = user?.email ? user.email.toLowerCase() === JOSE_ACCOUNT_EMAIL : cachedJosePlan;
  const planVariant = isJosePlan ? ("jose-2027" as const) : undefined;
  const generated = useMemo(
    () => generateTrainingPlan(activeProfile, { planVariant }),
    [activeProfile, planVariant],
  );
  const {
    plan: activePlan,
    weekLabels: activeWeekLabels,
    milestones: activeMilestones,
    startDate,
    raceDate,
    totalWeeks,
    thresholdHr,
    paces,
  } = generated;
  const targetSeconds = useMemo(() => {
    try {
      return parseDuration(activeProfile.targetTime);
    } catch {
      return 14400;
    }
  }, [activeProfile.targetTime]);
  const targetShort = formatShortDuration(targetSeconds);
  const isExample = isDefaultExampleProfile(activeProfile);
  const runnerDisplayName = activeProfile.name.trim() || "Corredor";
  const raceDisplayTitle = isExample
    ? "Maratón Rock´n´Roll Madrid"
    : activeProfile.raceName?.trim() ||
      (activeProfile.modality === "half-marathon"
        ? "Media Maratón"
        : activeProfile.modality === "long-trail"
          ? "Trail Largo"
          : "Maratón");
  const effectiveCarbsPerGel = normalizeCarbsPerGel(
    raceDayStrategy?.carbsPerGel ?? activeProfile.carbsPerGel,
  );
  const effectiveCarbsPerHour = normalizeCarbsPerHour(
    raceDayStrategy?.carbsPerHourTarget ?? activeProfile.carbsPerHourTarget,
  );

  useEffect(() => {
    if (!ready || !profile) return;
    try {
      localStorage.setItem("sub4-profile", JSON.stringify(profile));
      localStorage.setItem("sub4-generated-plan", JSON.stringify(activePlan));
    } catch {
      setNotice("El navegador no permite guardar el perfil o el plan.");
    }
  }, [profile, activePlan, ready]);

  const sessions = useMemo(
    () =>
      applyTypeOverrides(
        applyPlanOverrides([...applyMoves(activePlan, moves), ...inbox.extras], planOverrides).sort(
          (a, b) => a.date.localeCompare(b.date),
        ),
        typeOverrides,
      ),
    [activePlan, moves, planOverrides, inbox.extras, typeOverrides],
  );
  const shoeWear = useMemo(
    () =>
      computeCoachShoeWear(shoes, sessions, results, shoeAssignments, {
        ...(isJosePlan ? { joseMode: true } : {}),
        activityDetails,
        garminRunTypes,
      }),
    [shoes, sessions, results, shoeAssignments, isJosePlan, activityDetails, garminRunTypes],
  );
  useEffect(() => {
    setRemindersEnabled(loadReminderSettings().enabled);
  }, []);

  useEffect(() => {
    if (!remindersEnabled || typeof window === "undefined") return;
    const run = () => {
      void dispatchSessionReminders(sessions, results);
    };
    run();
    const intervalId = window.setInterval(run, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", run);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", run);
    };
  }, [remindersEnabled, sessions, results]);

  const plannedById = useMemo(() => new Map(activePlan.map((s) => [s.id, s])), [activePlan]);
  const actualWeek = currentWeek(today, startDate, totalWeeks);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const dateBoundsRef = useRef({ startDate, raceDate, totalWeeks, thresholdHr });
  dateBoundsRef.current = { startDate, raceDate, totalWeeks, thresholdHr };
  const completed = sessions.filter((s) => results[s.id]?.completed);
  const total = completed.reduce((a, s) => a + (results[s.id]?.km ?? 0), 0);
  const totalPlanned = sessions.reduce((a, s) => a + s.km, 0);
  const current = sessions.filter((s) => s.week === actualWeek);
  const weekKm = current.reduce(
    (a, s) => a + (results[s.id]?.completed ? (results[s.id]?.km ?? 0) : 0),
    0,
  );
  const weekGoal = current.reduce((a, s) => a + s.km, 0);
  const milestone = currentMilestone(today, activeMilestones);
  const milestoneDays = milestone
    ? Math.round((Date.parse(milestone.date) - Date.parse(today)) / 86400000)
    : 0;
  const hrs = completed.map((s) => results[s.id]?.hr ?? 0).filter(Boolean);
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, n) => a + n, 0) / hrs.length) : 0;
  const zones = completed.reduce(
    (a, s) => a.map((v, i) => v + (results[s.id]?.zones[i] ?? 0)),
    [0, 0, 0, 0, 0],
  );
  const zoneTotal = zones.reduce((a, n) => a + n, 0);
  const z2 = zoneTotal ? Math.round(((zones[1] ?? 0) / zoneTotal) * 100) : 0;
  const visible = sessions.filter(
    (s) => (selected === "all" || s.week === selected) && (filter === "Todas" || s.type === filter),
  );
  async function sync(manual = false) {
    if (syncLock.current || reviewing) return;
    const initSnap = localSnapshotRef.current;
    const initBounds = dateBoundsRef.current;
    let athleteId = initSnap.athlete.trim();
    let intervalsKey = initSnap.key.trim();
    if (!athleteId || !intervalsKey) {
      try {
        athleteId = athleteId || (localStorage.getItem("sub4-athlete") ?? "").trim();
        intervalsKey = intervalsKey || (localStorage.getItem("sub4-key") ?? "").trim();
      } catch {
        // Sin acceso al almacenamiento: usamos lo que haya en el estado.
      }
    }
    if (!athleteId || !intervalsKey) {
      if (manual) {
        setNotice(
          "Para sincronizar con Garmin necesitas tu Athlete ID y tu API Key de Intervals.icu. Añádelos en Configuración.",
        );
      }
      return;
    }
    if (athleteId !== initSnap.athlete || intervalsKey !== initSnap.key) {
      setAthlete(athleteId);
      setKey(intervalsKey);
    }
    setSyncing(true);
    syncLock.current = true;
    setNotice("");
    try {
      const response = await fetch(
        `https://intervals.icu/api/v1/athlete/${encodeURIComponent(athleteId)}/activities?oldest=${initBounds.startDate}`,
        { headers: { Authorization: `Basic ${btoa(`API_KEY:${intervalsKey}`)}` } },
      );
      if (!response.ok)
        throw new Error(
          response.status === 401 || response.status === 403
            ? "Revisa tu Athlete ID y tu API Key."
            : `Intervals.icu no está disponible (${response.status}).`,
        );
      const activities: unknown = await response.json();
      if (!Array.isArray(activities))
        throw new Error("Intervals.icu devolvió una respuesta inesperada.");
      const validActivities = activities.filter(
        (a): a is GarminActivity =>
          typeof a === "object" && a !== null && typeof a.start_date_local === "string",
      );
      const snap = localSnapshotRef.current;
      const latestSessions = sessionsRef.current;
      const bounds = dateBoundsRef.current;
      const { matched, pending, assignments } = reconcileActivities(
        validActivities,
        latestSessions,
        snap.inbox.assignments,
        bounds.startDate,
        bounds.raceDate,
        bounds.thresholdHr,
      );
      const existingAssignmentKeys = new Set(Object.keys(snap.inbox.assignments));
      const unresolvedPending = pending.filter((a) => !existingAssignmentKeys.has(activityKey(a)));
      const syncedCrossTraining = mergeCrossTraining(snap.crossTraining, validActivities);
      const nextResults = mergeSynced(snap.results, matched);
      const extractedDetails: ActivityDetails = {};
      for (const act of validActivities) {
        const aKey = activityKey(act);
        if (isRunningType(act.type)) {
          const sessionId = assignments[aKey];
          const frozenHistorical =
            sessionId &&
            snap.results[sessionId]?.completed &&
            snap.results[sessionId]?.thresholdHr !== undefined &&
            snap.results[sessionId]?.thresholdHr !== bounds.thresholdHr;
          if (sessionId && !frozenHistorical && nextResults[sessionId]?.source === "Garmin") {
            const detail = extractActivityDetail(act, snap.activityDetails[sessionId]);
            const prev = extractedDetails[sessionId];
            if (!prev) {
              extractedDetails[sessionId] = detail;
            } else {
              const totalSec = prev.movingSeconds + detail.movingSeconds;
              extractedDetails[sessionId] = {
                ...prev,
                elapsedSeconds: prev.elapsedSeconds + detail.elapsedSeconds,
                movingSeconds: totalSec,
                distanceKm: Number((prev.distanceKm + detail.distanceKm).toFixed(2)),
                elevationGain: prev.elevationGain + detail.elevationGain,
                elevationLoss: prev.elevationLoss + detail.elevationLoss,
                avgHr: totalSec
                  ? Math.round(
                      (prev.avgHr * prev.movingSeconds + detail.avgHr * detail.movingSeconds) /
                        totalSec,
                    )
                  : prev.avgHr,
                maxHr: Math.max(prev.maxHr, detail.maxHr),
                avgCadence: totalSec
                  ? Math.round(
                      (prev.avgCadence * prev.movingSeconds +
                        detail.avgCadence * detail.movingSeconds) /
                        totalSec,
                    )
                  : prev.avgCadence,
                maxCadence: Math.max(prev.maxCadence, detail.maxCadence),
                calories: prev.calories + detail.calories,
                trainingLoad: prev.trainingLoad + detail.trainingLoad,
                trimp: prev.trimp + detail.trimp,
                zones: Array.from(
                  { length: 5 },
                  (_, idx) => (prev.zones[idx] ?? 0) + (detail.zones[idx] ?? 0),
                ),
              };
            }
          }
        } else if (crossCategory(act.type)) {
          const crossId = `cross-${aKey}`;
          if (syncedCrossTraining.some((c) => c.id === crossId && c.source === "Garmin")) {
            extractedDetails[crossId] = extractActivityDetail(act, snap.activityDetails[crossId]);
          }
        }
      }
      const nextDetails = mergeActivityDetails(snap.activityDetails, extractedDetails);
      setCrossTraining(syncedCrossTraining);
      setResults(nextResults);
      setActivityDetails(nextDetails);
      setInbox((old) => {
        const mergedAssignments = { ...old.assignments, ...assignments };
        const mergedKeys = new Set(Object.keys(mergedAssignments));
        const filteredPending = pending.filter((a) => !mergedKeys.has(activityKey(a)));
        const nextInbox = { ...old, pending: filteredPending, assignments: mergedAssignments };
        localSnapshotRef.current = { ...localSnapshotRef.current, inbox: nextInbox };
        return nextInbox;
      });
      if (
        unresolvedPending.length > 0 &&
        (manual ||
          unresolvedPending.some(
            (a) => !snap.inbox.pending.some((old) => activityKey(old) === activityKey(a)),
          ))
      ) {
        setReviewing(true);
      }
      const stamp = new Date().toLocaleString("es", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
      setLastSync(stamp);
      localStorage.setItem("sub4-sync", stamp);
      if (user?.uid && user.emailVerified) {
        const changedResults: Results = {};
        for (const [id, r] of Object.entries(nextResults)) {
          if (matched[id] && nextResults[id] === matched[id]) changedResults[id] = r;
        }
        const changedAssignments: Record<string, string> = {};
        for (const [k, v] of Object.entries(assignments)) {
          if (snap.inbox.assignments[k] !== v) changedAssignments[k] = v;
        }
        const oldCrossMap = new Map(snap.crossTraining.map((c) => [c.id, JSON.stringify(c)]));
        const changedCross = syncedCrossTraining.filter(
          (c) => oldCrossMap.get(c.id) !== JSON.stringify(c),
        );
        const changedDetails: ActivityDetails = {};
        for (const [k, v] of Object.entries(nextDetails)) {
          if (
            extractedDetails[k] &&
            JSON.stringify(snap.activityDetails[k]) !== JSON.stringify(v)
          ) {
            changedDetails[k] = v;
          }
        }
        void saveSyncedBatchToCloud(user.uid, {
          results: changedResults,
          crossTrainings: changedCross,
          assignments: changedAssignments,
          activityDetails: changedDetails,
          settings: {
            athleteId,
            intervalsKey,
            lastSync: stamp,
          },
        }).catch((err) => setFatalCloudError(err instanceof Error ? err : new Error(String(err))));
      }
      setNotice(
        `${Object.keys(matched).length} sesiones de carrera sincronizadas con Garmin. ${syncedCrossTraining.length} entrenamientos extra guardados.${unresolvedPending.length ? ` ${unresolvedPending.length} carreras pendientes de decidir.` : ""}`,
      );
    } catch (error) {
      setNotice(
        error instanceof TypeError
          ? "No se pudo conectar con Intervals.icu. Revisa tu conexión y los permisos de acceso del navegador."
          : error instanceof Error
            ? error.message
            : "No se pudo sincronizar.",
      );
    } finally {
      syncLock.current = false;
      setSyncing(false);
    }
  }
  useEffect(() => {
    syncRef.current = sync;
  });
  useEffect(() => {
    if (!ready || !authReady || !key.trim() || config) return;
    if (user?.uid && user.emailVerified && !cloudSynced) return;
    let lastCheck = 0;
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      void syncRef.current(false);
    };
    const initial = window.setTimeout(check, 500);
    const timer = window.setInterval(check, 5 * 60_000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [ready, authReady, key, athlete, config, user, cloudSynced]);
  function resolveActivity(target: Session | null, rawNotes?: string) {
    const snap = localSnapshotRef.current;
    const currentInbox = snap.inbox;
    const activity = currentInbox.pending[0];
    if (!activity) return;
    const bounds = dateBoundsRef.current;
    const accepted = acceptActivity(
      currentInbox,
      activity,
      target,
      bounds.startDate,
      bounds.totalWeeks,
      bounds.thresholdHr,
    );
    const session = accepted.session;
    const cleanNotes = sanitizeSessionNotes(rawNotes);
    const acceptedResults: Results = {};
    for (const [id, r] of Object.entries(accepted.results)) {
      acceptedResults[id] = cleanNotes ? { ...r, notes: cleanNotes } : r;
    }
    const date = activity.start_date_local.slice(0, 10);
    const detail = extractActivityDetail(activity, snap.activityDetails[session.id]);
    const nextResults = { ...snap.results, ...acceptedResults };
    const nextDetails = mergeActivityDetails(snap.activityDetails, { [session.id]: detail });
    const nextMoves = target ? { ...snap.moves, [target.id]: date } : snap.moves;
    localSnapshotRef.current = {
      ...snap,
      results: nextResults,
      activityDetails: nextDetails,
      moves: nextMoves,
      inbox: accepted.inbox,
    };
    try {
      localStorage.setItem("sub4-inbox", JSON.stringify(accepted.inbox));
      if (target) {
        localStorage.setItem("sub4-moves", JSON.stringify(nextMoves));
      }
    } catch {
      // ignore storage errors
    }
    setResults((old) => ({ ...old, ...acceptedResults }));
    setActivityDetails((old) => mergeActivityDetails(old, { [session.id]: detail }));
    if (target) setMoves((old) => ({ ...old, [target.id]: date }));
    setInbox(accepted.inbox);
    setSelected(session.week);
    setFilter("Todas");
    if (accepted.inbox.pending.length === 0) setReviewing(false);
    if (user?.uid && user.emailVerified) {
      const uid = user.uid;
      const reportErr = (err: unknown) =>
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      for (const [id, r] of Object.entries(acceptedResults)) {
        void saveSessionResultToCloud(uid, id, r).catch(reportErr);
      }
      void saveActivityDetailToCloud(uid, session.id, detail).catch(reportErr);
      if (target) {
        void saveSessionMoveToCloud(uid, target.id, date).catch(reportErr);
      } else {
        void saveExtraSessionToCloud(uid, session).catch(reportErr);
      }
      for (const [k, v] of Object.entries(accepted.inbox.assignments)) {
        if (currentInbox.assignments[k] !== v) {
          void saveActivityAssignmentToCloud(uid, k, v).catch(reportErr);
        }
      }
    }
    setNotice(
      target
        ? "Carrera vinculada: la sesión conserva su objetivo y pasa al día en que corriste."
        : "Carrera adicional incluida en tu progreso, sin cambiar los kilómetros objetivo del plan.",
    );
  }
  async function fetchActivityDetailFromIntervals(target: DetailTarget, forceRefresh = false) {
    if (target.source !== "Garmin" || !key.trim()) return;
    const existing = activityDetails[target.key];
    if (
      !forceRefresh &&
      existing &&
      existing.splits.length > 0 &&
      existing.intervals.length > 0 &&
      Array.isArray(existing.route)
    ) {
      return;
    }
    activeDetailKeyRef.current = target.key;
    setDetailLoading(true);
    setDetailError("");
    const headers = { Authorization: `Basic ${btoa(`API_KEY:${key.trim()}`)}` };
    try {
      let activityId = existing?.activityId ?? "";
      let fallbackActivity: GarminActivity | undefined;
      const assignedEntry = Object.entries(inbox.assignments).find(([, sid]) => sid === target.key);
      if (!activityId) {
        if (target.key.startsWith("cross-") || target.key.startsWith("extra-")) {
          const raw = target.key.slice(6);
          if (raw && !raw.includes(":")) activityId = raw;
        } else if (assignedEntry && !assignedEntry[0].includes(":")) {
          activityId = assignedEntry[0];
        }
      }
      if (!activityId) {
        const lookupDate =
          assignedEntry && isDate(assignedEntry[0].slice(0, 10))
            ? assignedEntry[0].slice(0, 10)
            : target.date;
        const listRes = await fetch(
          `https://intervals.icu/api/v1/athlete/${encodeURIComponent(athlete.trim())}/activities?oldest=${lookupDate}&newest=${lookupDate}`,
          { headers },
        );
        if (!listRes.ok) {
          throw new Error(
            listRes.status === 401 || listRes.status === 403
              ? "Revisa tu Athlete ID y tu API Key."
              : `Intervals.icu devolvió ${listRes.status}.`,
          );
        }
        const listJson: unknown = await listRes.json();
        if (Array.isArray(listJson)) {
          const candidates = listJson.filter(
            (a): a is GarminActivity =>
              typeof a === "object" &&
              a !== null &&
              typeof a.start_date_local === "string" &&
              isRunningType(a.type) === target.isRun,
          );
          fallbackActivity =
            candidates.sort(
              (a, b) =>
                Math.abs((a.moving_time ?? 0) - target.fallbackSeconds) -
                Math.abs((b.moving_time ?? 0) - target.fallbackSeconds),
            )[0] ?? candidates[0];
          if (fallbackActivity?.id) activityId = String(fallbackActivity.id);
        }
      }
      if (!activityId) {
        if (fallbackActivity) {
          const detail = extractActivityDetail(fallbackActivity, existing);
          if (activeDetailKeyRef.current === target.key) {
            setActivityDetails((old) => mergeActivityDetails(old, { [target.key]: detail }));
          }
          if (user?.uid && user.emailVerified) {
            void saveActivityDetailToCloud(user.uid, target.key, detail).catch((err) =>
              setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
            );
          }
        }
        return;
      }

      const [actRes, streamsRes] = await Promise.all([
        fetch(
          `https://intervals.icu/api/v1/activity/${encodeURIComponent(activityId)}?intervals=true`,
          { headers },
        ),
        fetch(
          `https://intervals.icu/api/v1/activity/${encodeURIComponent(activityId)}/streams.json?types=time,distance,altitude,heartrate,cadence,latlng`,
          { headers },
        ).catch(() => null),
      ]);

      if (!actRes.ok) {
        throw new Error(
          actRes.status === 401 || actRes.status === 403
            ? "Revisa tu Athlete ID y tu API Key."
            : `No se pudo cargar el detalle (${actRes.status}).`,
        );
      }
      const actJson = (await actRes.json()) as GarminActivity;
      let nextDetail = extractActivityDetail({ ...actJson, id: activityId }, existing);
      if (streamsRes && streamsRes.ok) {
        const streamsJson: unknown = await streamsRes.json();
        const splits = computeKmSplits(streamsJson, target.isRun);
        const route = extractRoutePoints(streamsJson);
        nextDetail = {
          ...nextDetail,
          ...(splits.length > 0 ? { splits } : {}),
          route,
        };
      }
      if (activeDetailKeyRef.current === target.key) {
        setActivityDetails((old) => mergeActivityDetails(old, { [target.key]: nextDetail }));
      }
      if (user?.uid && user.emailVerified) {
        void saveActivityDetailToCloud(user.uid, target.key, nextDetail).catch((err) =>
          setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    } catch (error) {
      if (activeDetailKeyRef.current === target.key) {
        setDetailError(
          error instanceof TypeError
            ? "No se pudo conectar con Intervals.icu para descargar los parciales."
            : error instanceof Error
              ? error.message
              : "No se pudo cargar el detalle de Intervals.icu.",
        );
      }
    } finally {
      if (activeDetailKeyRef.current === target.key) {
        setDetailLoading(false);
      }
    }
  }
  function openActivityDetail(target: DetailTarget) {
    setDetailTarget(target);
    setDetailError("");
    const existing = activityDetails[target.key];
    if (
      target.source === "Garmin" &&
      key.trim() &&
      (!existing || existing.splits.length === 0 || !Array.isArray(existing.route))
    ) {
      void fetchActivityDetailFromIntervals(target, false);
    }
  }
  function freezeExistingResultsThreshold(prevThresholdHr: number) {
    const currentResults = localSnapshotRef.current.results;
    let changed = false;
    const nextResults: Results = {};
    const cloudUpdates: Array<[string, Result]> = [];
    for (const [id, entry] of Object.entries(currentResults)) {
      if (entry?.completed && entry.thresholdHr === undefined) {
        const stamped: Result = { ...entry, thresholdHr: prevThresholdHr };
        nextResults[id] = stamped;
        cloudUpdates.push([id, stamped]);
        changed = true;
      } else {
        nextResults[id] = entry;
      }
    }
    if (!changed) return;
    localSnapshotRef.current = { ...localSnapshotRef.current, results: nextResults };
    setResults(nextResults);
    try {
      localStorage.setItem("sub4-results", JSON.stringify(nextResults));
    } catch {
      // ignore storage errors
    }
    if (user?.uid && user.emailVerified) {
      const uid = user.uid;
      for (const [id, stamped] of cloudUpdates) {
        void saveSessionResultToCloud(uid, id, stamped).catch((err) =>
          setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    }
  }
  function parseDraftThresholdHr(fallbackThresholdHr: number): number {
    const trimmed = thresholdHrDraft.trim();
    if (!trimmed) return fallbackThresholdHr;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0
      ? normalizeThresholdHr(parsed)
      : fallbackThresholdHr;
  }
  function saveProfileName(e: FormEvent) {
    e.preventDefault();
    const trimmed = profileNameDraft.trim();
    const nextCarbsGel = normalizeCarbsPerGel(carbsPerGelDraft);
    const nextCarbsHour = normalizeCarbsPerHour(carbsPerHourDraft);
    const prevThresholdHr = normalizeThresholdHr(activeProfile.thresholdHr);
    const nextThresholdHr = parseDraftThresholdHr(prevThresholdHr);
    if (nextThresholdHr !== prevThresholdHr) {
      freezeExistingResultsThreshold(prevThresholdHr);
    }
    const nextProfile: RunnerProfile = {
      ...activeProfile,
      name: trimmed,
      carbsPerGel: nextCarbsGel,
      carbsPerHourTarget: nextCarbsHour,
      thresholdHr: nextThresholdHr,
    };
    try {
      localStorage.setItem("sub4-profile", JSON.stringify(nextProfile));
    } catch {
      setNotice("No se pudo guardar el perfil en el navegador.");
      return;
    }
    setProfile(nextProfile);
    setProfileNameDraft(trimmed);
    setCarbsPerGelDraft(nextCarbsGel);
    setCarbsPerHourDraft(nextCarbsHour);
    setThresholdHrDraft(String(nextThresholdHr));
    if (raceDayStrategy) {
      const updatedStrat: RaceDayStrategy = {
        ...raceDayStrategy,
        carbsPerGel: nextCarbsGel,
        carbsPerHourTarget: nextCarbsHour,
      };
      setRaceDayStrategy(updatedStrat);
      try {
        localStorage.setItem("sub4-race-day-strategy", JSON.stringify(updatedStrat));
      } catch {
        // ignore
      }
      if (user?.uid && user.emailVerified) {
        void saveRaceDayStrategyToCloud(user.uid, updatedStrat).catch((err) =>
          setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    }
    if (user?.uid && user.emailVerified) {
      void saveRunnerProfileToCloud(user.uid, nextProfile).catch((err) =>
        setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
      );
    }
    setNotice(
      user
        ? "Perfil, nutrición y umbral guardados en este navegador y en la nube."
        : "Perfil, nutrición y umbral guardados en este navegador.",
    );
  }
  function saveConfig(e: FormEvent) {
    e.preventDefault();
    try {
      const trimmedName = profileNameDraft.trim();
      const nextCarbsGel = normalizeCarbsPerGel(carbsPerGelDraft);
      const nextCarbsHour = normalizeCarbsPerHour(carbsPerHourDraft);
      const prevThresholdHr = normalizeThresholdHr(activeProfile.thresholdHr);
      const nextThresholdHr = parseDraftThresholdHr(prevThresholdHr);
      let updatedProfile: RunnerProfile | null = null;
      if (
        trimmedName !== activeProfile.name.trim() ||
        nextCarbsGel !== normalizeCarbsPerGel(activeProfile.carbsPerGel) ||
        nextCarbsHour !== normalizeCarbsPerHour(activeProfile.carbsPerHourTarget) ||
        nextThresholdHr !== prevThresholdHr
      ) {
        if (nextThresholdHr !== prevThresholdHr) {
          freezeExistingResultsThreshold(prevThresholdHr);
        }
        updatedProfile = {
          ...activeProfile,
          name: trimmedName,
          carbsPerGel: nextCarbsGel,
          carbsPerHourTarget: nextCarbsHour,
          thresholdHr: nextThresholdHr,
        };
        localStorage.setItem("sub4-profile", JSON.stringify(updatedProfile));
        setProfile(updatedProfile);
      }
      const nextAthlete = athlete.trim();
      const nextKey = key.trim();
      localStorage.setItem("sub4-athlete", nextAthlete);
      localStorage.setItem("sub4-key", nextKey);
      if (updatedProfile) {
        setCarbsPerGelDraft(nextCarbsGel);
        setCarbsPerHourDraft(nextCarbsHour);
        setThresholdHrDraft(String(nextThresholdHr));
        if (raceDayStrategy) {
          const updatedStrat: RaceDayStrategy = {
            ...raceDayStrategy,
            carbsPerGel: nextCarbsGel,
            carbsPerHourTarget: nextCarbsHour,
          };
          setRaceDayStrategy(updatedStrat);
          localStorage.setItem("sub4-race-day-strategy", JSON.stringify(updatedStrat));
          if (user?.uid && user.emailVerified) {
            void saveRaceDayStrategyToCloud(user.uid, updatedStrat).catch((err) =>
              setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
            );
          }
        }
      }
      if (user?.uid && user.emailVerified) {
        if (updatedProfile) {
          void saveRunnerProfileToCloud(user.uid, updatedProfile).catch((err) =>
            setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
          );
        }
        void savePrivateSettingsToCloud(user.uid, {
          athleteId: nextAthlete,
          intervalsKey: nextKey,
          lastSync,
        }).catch((err) => setFatalCloudError(err instanceof Error ? err : new Error(String(err))));
      }
      setConfig(false);
      setNotice(
        user
          ? "Configuración guardada en este navegador y en tu cuenta en la nube."
          : "Configuración guardada en este navegador.",
      );
    } catch {
      setNotice("No se pudo guardar la configuración.");
    }
  }
  async function handleAnalyzeWeekWithAi(targetWeek: number) {
    if (!COACH_AI_ENABLED) return;
    weekCoachAbortRef.current?.abort();
    const controller = new AbortController();
    weekCoachAbortRef.current = controller;
    setDismissedWeekCoach((prev) => ({ ...prev, [targetWeek]: false }));
    setWeekCoachState({
      open: true,
      week: targetWeek,
      loading: true,
      text: "",
      error: "",
    });
    try {
      const prompt = buildWeeklyCoachPrompt({
        week: targetWeek,
        totalWeeks,
        phaseLabel: activeWeekLabels[targetWeek] ?? "Base",
        startDate,
        today,
        sessions,
        results,
        crossTraining,
        activityDetails,
        thresholdHr,
        shoes,
        shoeAssignments,
        garminRunTypes,
        joseMode: isJosePlan,
      });
      const reply = await requestGeminiCoachAnalysis({
        prompt,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        const weekMonday = addDays(startDate, (targetWeek - 1) * 7);
        const entry = createSavedCoachAnalysis({
          scope: "week",
          targetId: String(targetWeek),
          weekNumber: targetWeek,
          referenceDate: weekDays(weekMonday)[0] ?? weekMonday,
          text: reply,
          today,
        });
        persistCoachAnalysis(entry);
        setWeekCoachState({
          open: true,
          week: targetWeek,
          loading: false,
          text: entry.text,
          error: "",
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setWeekCoachState({
        open: true,
        week: targetWeek,
        loading: false,
        text: "",
        error: err instanceof Error ? err.message : "No se pudo analizar la semana.",
      });
    }
  }
  async function handleAnalyzeGlobalPlanWithAi() {
    if (!COACH_AI_ENABLED) return;
    globalCoachAbortRef.current?.abort();
    const controller = new AbortController();
    globalCoachAbortRef.current = controller;
    setGlobalCoachState({
      open: true,
      loading: true,
      text: "",
      error: "",
    });
    try {
      const prompt = buildGlobalPlanCoachPrompt({
        profile: activeProfile,
        raceTitle: raceDisplayTitle,
        today,
        startDate,
        totalWeeks,
        sessions,
        results,
        crossTraining,
        activityDetails,
        milestones: activeMilestones,
        planOverrides,
        shoes,
        shoeAssignments,
        garminRunTypes,
        joseMode: isJosePlan,
      });
      const reply = await requestGeminiCoachAnalysis({
        prompt,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setGlobalCoachState({
          open: true,
          loading: false,
          text: reply,
          error: "",
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setGlobalCoachState({
        open: true,
        loading: false,
        text: "",
        error: err instanceof Error ? err.message : "No se pudo analizar el progreso global.",
      });
    }
  }
  async function handleProposeAdjustments() {
    if (!COACH_AI_ENABLED) return;
    adjustmentsAbortRef.current?.abort();
    const controller = new AbortController();
    adjustmentsAbortRef.current = controller;
    setAdjustmentsOpen(true);
    setAdjustmentsState({
      loading: true,
      error: "",
      summary: "",
      proposals: [],
      rejectedCount: 0,
    });
    try {
      const prompt = buildCoachPlanAdjustmentPrompt({
        profile: activeProfile,
        raceTitle: raceDisplayTitle,
        today,
        startDate,
        totalWeeks,
        sessions,
        results,
        crossTraining,
        activityDetails,
        milestones: activeMilestones,
        planOverrides,
        shoes,
        shoeAssignments,
        garminRunTypes,
        joseMode: isJosePlan,
      });
      const parsed = await requestCoachPlanAdjustments({
        prompt,
        context: { today, raceDate, sessions, results },
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setAdjustmentsState({
          loading: false,
          error: "",
          summary: parsed.summary,
          proposals: parsed.proposals,
          rejectedCount: parsed.rejectedCount,
        });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setAdjustmentsState({
        loading: false,
        error: err instanceof Error ? err.message : "No se pudieron proponer ajustes para el plan.",
        summary: "",
        proposals: [],
        rejectedCount: 0,
      });
    }
  }
  function closeAdjustmentsPanel() {
    adjustmentsAbortRef.current?.abort();
    setAdjustmentsOpen(false);
    setAdjustmentsState((prev) => ({ ...prev, loading: false }));
  }
  function handleApplyCoachAdjustments(selected: readonly CoachPlanAdjustmentProposal[]) {
    if (selected.length === 0) return;
    const result = applyCoachAdjustmentProposals({
      activePlan,
      sessions,
      moves,
      typeOverrides,
      planOverrides,
      proposals: selected,
      gelsForSession: (session) => {
        const breakdown = sessionBreakdown(session, {
          totalWeeks,
          weekLabels: activeWeekLabels,
          thresholdHr,
          targetSeconds,
          milestones: activeMilestones,
          ...(activeProfile.modality !== undefined ? { modality: activeProfile.modality } : {}),
          ...(activeProfile.elevationGain !== undefined
            ? { elevationGain: activeProfile.elevationGain }
            : {}),
          carbsPerGel: effectiveCarbsPerGel,
          carbsPerHourTarget: effectiveCarbsPerHour,
        });
        return breakdown.nutrition.gels;
      },
    });
    if (result.appliedCount === 0) return;

    setMoves(result.moves);
    setTypeOverrides(result.typeOverrides);
    setPlanOverrides(result.planOverrides);

    const cloudUid = user?.uid && user.emailVerified ? user.uid : null;
    if (cloudUid) {
      const uid = cloudUid;
      const reportErr = (err: unknown) =>
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      for (const change of result.cloudChanges) {
        if (change.moveDate !== undefined) {
          if (change.moveDate === null) {
            void deleteSessionMoveFromCloud(uid, change.sessionId).catch(reportErr);
          } else {
            void saveSessionMoveToCloud(uid, change.sessionId, change.moveDate).catch(reportErr);
          }
        }
        if (change.type !== undefined) {
          if (change.type === null) {
            void deleteSessionTypeFromCloud(uid, change.sessionId).catch(reportErr);
          } else {
            void saveSessionTypeToCloud(uid, change.sessionId, change.type).catch(reportErr);
          }
        }
        if (change.planOverride !== undefined) {
          if (change.planOverride === null) {
            void deleteSessionPlanOverrideFromCloud(uid, change.sessionId).catch(reportErr);
          } else {
            void saveSessionPlanOverrideToCloud(uid, change.sessionId, change.planOverride).catch(
              reportErr,
            );
          }
        }
      }
    }

    const appliedIds = new Set(selected.map((proposal) => proposal.sessionId));
    setAdjustmentsState((prev) => ({
      ...prev,
      proposals: prev.proposals.filter((proposal) => !appliedIds.has(proposal.sessionId)),
    }));
    const count = result.appliedCount;
    setNotice(
      `${count === 1 ? "Ajuste aplicado" : `${count} ajustes aplicados`} al plan${
        cloudUid ? " y guardado en la nube" : " en este navegador"
      }.`,
    );
  }
  function handleDismissCoachAdjustments(dismissed: readonly CoachPlanAdjustmentProposal[]) {
    if (dismissed.length === 0) return;
    const dismissedIds = new Set(dismissed.map((proposal) => proposal.sessionId));
    setAdjustmentsState((prev) => ({
      ...prev,
      proposals: prev.proposals.filter((proposal) => !dismissedIds.has(proposal.sessionId)),
    }));
    setNotice(dismissed.length === 1 ? "Propuesta descartada." : "Propuestas descartadas.");
  }
  function handleOnboardingComplete(payload: {
    profile: RunnerProfile;
    athleteId: string;
    intervalsKey: string;
    resetResults?: boolean;
  }) {
    const isBrandNewProfile = profile === null;
    const nextGen = generateTrainingPlan(payload.profile);
    const nextAthlete = payload.athleteId.trim();
    const nextKey = payload.intervalsKey.trim();
    try {
      localStorage.setItem("sub4-profile", JSON.stringify(payload.profile));
      localStorage.setItem("sub4-generated-plan", JSON.stringify(nextGen.plan));
      if (nextAthlete || reconfiguring) {
        setAthlete(nextAthlete);
        if (nextAthlete) localStorage.setItem("sub4-athlete", nextAthlete);
        else localStorage.removeItem("sub4-athlete");
      }
      if (nextKey || reconfiguring) {
        setKey(nextKey);
        if (nextKey) localStorage.setItem("sub4-key", nextKey);
        else localStorage.removeItem("sub4-key");
      }
      if (isBrandNewProfile || payload.resetResults) {
        setShoes([]);
        setShoeAssignments({});
        setRaceDayStrategy(null);
        localStorage.removeItem("sub4-shoes");
        localStorage.removeItem("sub4-shoe-assignments");
        localStorage.removeItem("sub4-race-day-strategy");
      } else if (raceDayStrategy) {
        const syncedStrat: RaceDayStrategy = {
          ...raceDayStrategy,
          ...(payload.profile.carbsPerGel !== undefined
            ? { carbsPerGel: payload.profile.carbsPerGel }
            : {}),
          ...(payload.profile.carbsPerHourTarget !== undefined
            ? { carbsPerHourTarget: payload.profile.carbsPerHourTarget }
            : {}),
        };
        setRaceDayStrategy(syncedStrat);
        localStorage.setItem("sub4-race-day-strategy", JSON.stringify(syncedStrat));
        if (user?.uid && user.emailVerified) {
          void saveRaceDayStrategyToCloud(user.uid, syncedStrat).catch((err) =>
            setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
          );
        }
      }
      if (payload.resetResults) {
        setResults({});
        setMoves({});
        setTypeOverrides({});
        setPlanOverrides({});
        setGarminRunTypes({});
        setCrossTraining([]);
        setInbox({ extras: [], assignments: {}, pending: [] });
        setActivityDetails({});
        setCoachAnalyses({});
        setDismissedWeekCoach({});
        setWeekCoachState({ open: false, week: 1, loading: false, text: "", error: "" });
        setLastSync("");
        localStorage.removeItem("sub4-results");
        localStorage.removeItem("sub4-moves");
        localStorage.removeItem("sub4-types");
        localStorage.removeItem("sub4-plan-overrides");
        localStorage.removeItem("sub4-garmin-types");
        localStorage.removeItem("sub4-cross-training");
        localStorage.removeItem("sub4-inbox");
        localStorage.removeItem("sub4-details");
        localStorage.removeItem(COACH_ANALYSES_STORAGE_KEY);
        localStorage.removeItem("sub4-sync");
      }
    } catch {
      setNotice("No se pudieron guardar todos los datos en el navegador.");
    }
    if (user?.uid && user.emailVerified) {
      const uid = user.uid;
      const reportErr = (err: unknown) =>
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      void (async () => {
        try {
          if (payload.resetResults) {
            await clearUserProgressInCloud(uid);
          }
          await saveRunnerProfileToCloud(uid, payload.profile);
          if (nextAthlete || nextKey || reconfiguring) {
            await savePrivateSettingsToCloud(uid, {
              athleteId: nextAthlete || athlete,
              intervalsKey: nextKey || key,
              lastSync: payload.resetResults ? "" : lastSync,
            });
          }
        } catch (err) {
          reportErr(err);
        }
      })();
    }
    setProfile(payload.profile);
    setProfileNameDraft(payload.profile.name);
    setCarbsPerGelDraft(normalizeCarbsPerGel(payload.profile.carbsPerGel));
    setCarbsPerHourDraft(normalizeCarbsPerHour(payload.profile.carbsPerHourTarget));
    setThresholdHrDraft(String(normalizeThresholdHr(payload.profile.thresholdHr)));
    setSelected(currentWeek(today, nextGen.startDate, nextGen.totalWeeks));
    setFilter("Todas");
    setReconfiguring(false);
    setConfig(false);
    setNotice(
      `Plan personalizado de ${payload.profile.totalWeeks} semanas listo para ${payload.profile.name || "Corredor"}.`,
    );
  }
  function handleLoadExample() {
    try {
      const exGen = generateTrainingPlan(DEFAULT_SUB4_PROFILE);
      localStorage.setItem("sub4-profile", JSON.stringify(DEFAULT_SUB4_PROFILE));
      localStorage.setItem("sub4-generated-plan", JSON.stringify(exGen.plan));
    } catch {
      setNotice("No se pudo guardar el plan de ejemplo en el navegador.");
    }
    if (user?.uid && user.emailVerified) {
      void saveRunnerProfileToCloud(user.uid, DEFAULT_SUB4_PROFILE).catch((err) =>
        setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
      );
    }
    setProfile(DEFAULT_SUB4_PROFILE);
    setProfileNameDraft(DEFAULT_SUB4_PROFILE.name);
    setThresholdHrDraft(String(normalizeThresholdHr(DEFAULT_SUB4_PROFILE.thresholdHr)));
    setSelected(currentWeek(today, START, 21));
    setFilter("Todas");
    setReconfiguring(false);
    setConfig(false);
    setNotice("Plan de ejemplo (21 semanas Sub-4h) cargado.");
  }
  function handleExportBackup() {
    try {
      const payload = buildBackupPayload({
        profile: activeProfile,
        plan: activePlan,
        results,
        moves,
        typeOverrides,
        planOverrides,
        garminRunTypes,
        crossTraining,
        inbox,
        activityDetails,
        athleteId: athlete.trim(),
        lastSync,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const slug = activeProfile.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "");
      const link = document.createElement("a");
      link.href = url;
      link.download = `plan-maraton-${slug || "corredor"}-${today}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setNotice("Copia de seguridad (.json) descargada.");
    } catch {
      setNotice("No se pudo exportar la copia de seguridad.");
    }
  }
  function handleImportBackup(rawJson: string) {
    try {
      const data = parseBackupPayload(rawJson);
      const nextGen = generateTrainingPlan(data.profile);
      const nextResults = migrateResults(data.results, nextGen.plan);
      localStorage.setItem("sub4-profile", JSON.stringify(data.profile));
      localStorage.setItem("sub4-generated-plan", JSON.stringify(nextGen.plan));
      if (data.athleteId) localStorage.setItem("sub4-athlete", data.athleteId);
      else localStorage.removeItem("sub4-athlete");
      if (data.lastSync) localStorage.setItem("sub4-sync", data.lastSync);
      else localStorage.removeItem("sub4-sync");
      if (user?.uid && user.emailVerified) {
        void saveRunnerProfileToCloud(user.uid, data.profile).catch((err) =>
          setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
        );
      }
      setProfile(data.profile);
      setProfileNameDraft(data.profile.name);
      setResults(nextResults);
      setMoves(data.moves);
      setTypeOverrides(data.typeOverrides);
      setPlanOverrides(data.planOverrides ?? {});
      setGarminRunTypes(data.garminRunTypes);
      setCrossTraining(data.crossTraining);
      setInbox(data.inbox);
      setActivityDetails(data.activityDetails);
      setAthlete(data.athleteId);
      setLastSync(data.lastSync);
      setSelected(currentWeek(today, nextGen.startDate, nextGen.totalWeeks));
      setFilter("Todas");
      setReconfiguring(false);
      setConfig(false);
      setNotice(
        `Copia de seguridad de ${data.profile.name || "Corredor"} restaurada correctamente.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "No se pudo importar el archivo.");
    }
  }
  function navigateTab(name: string) {
    setTab(name);
    document
      .getElementById(
        name === "Plan de entrenamiento"
          ? "training"
          : name === "Calendario" || name === "Calendario de Actividad"
            ? "activity-calendar"
            : name === "Análisis"
              ? "analysis"
              : name === "Extra"
                ? "cross-training"
                : "summary",
      )
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (ready && user && user.emailVerified && !cloudSynced && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <div className="flex flex-col items-center gap-3 rounded-md border border-border bg-card px-6 py-8 text-center">
          <LoaderCircle className="size-6 animate-spin text-primary" />
          <div className="text-sm font-medium">Cargando tu perfil y tu plan desde la nube…</div>
          <p className="text-xs text-muted-foreground">
            Sincronizando tus datos de entrenamiento entre dispositivos.
          </p>
        </div>
      </div>
    );
  }
  if (ready && (!profile || reconfiguring)) {
    return (
      <OnboardingWizard
        initialProfile={profile}
        initialAthleteId={athlete}
        initialIntervalsKey={key}
        isReconfiguring={reconfiguring && profile !== null}
        onCloudSignIn={() => void signInWithGoogle()}
        cloudBusy={!authReady || authBusy}
        cloudUserEmail={user?.email ?? null}
        onComplete={handleOnboardingComplete}
        onLoadExample={handleLoadExample}
        onImportBackup={handleImportBackup}
        {...(reconfiguring && profile ? { onCancel: () => setReconfiguring(false) } : {})}
      />
    );
  }
  const detailShoe = (() => {
    if (!detailTarget || !detailTarget.isRun) return undefined;
    const assignedId = shoeAssignments[detailTarget.key];
    if (assignedId) {
      return shoes.find((sh) => sh.id === assignedId);
    }
    if (!isJosePlan) return undefined;
    const s = sessions.find((item) => item.id === detailTarget.key);
    const d = activityDetails[detailTarget.key];
    const gType = garminRunTypes[detailTarget.key] ?? detectGarminRunType(d?.name, s?.type);
    const isTrail =
      gType === "Trail running" ||
      gType === "Ultra trail" ||
      s?.type === "Trail" ||
      s?.type === "TrailRun" ||
      /trail|monta[ñn]a/i.test(`${d?.name ?? ""} ${s?.goal ?? detailTarget.title}`);
    return resolveShoeForSession(
      detailTarget.key,
      Math.max(d?.distanceKm || detailTarget.fallbackKm, s?.km ?? 0),
      isTrail,
      shoes,
      shoeAssignments,
      {
        date: detailTarget.date,
        type: s?.type,
        goal: s?.goal ?? detailTarget.title,
        name: d?.name,
        joseMode: true,
      },
    );
  })();
  const detailShoeInfo = detailShoe ? buildSessionShoeInfo(detailShoe, shoeWear) : undefined;
  return (
    <div className="app-shell">
      <header className="topbar">
        <a href="#" className="brand">
          <span className="brand-mark">
            <Activity />
          </span>
          <span>
            {activeProfile.modality === "half-marathon"
              ? "MEDIA MARATÓN"
              : activeProfile.modality === "long-trail"
                ? "TRAIL LARGO"
                : "MARATÓN"}
            <b>
              {isExample
                ? "ROCK´N´ROLL"
                : (activeProfile.raceName?.trim() || activeProfile.name).toUpperCase()}
            </b>
            <small>
              {isExample ? "MADRID 2027" : `OBJETIVO ${targetShort} · ${raceDate.slice(0, 4)}`}
            </small>
          </span>
        </a>
        <nav aria-label="Navegación principal">
          {["Resumen", "Plan de entrenamiento", "Análisis", "Extra", "Calendario"].map((name) => (
            <Button
              key={name}
              variant="ghost"
              className={`nav-button ${tab === name ? "active" : ""}`}
              onClick={() => navigateTab(name)}
            >
              {name}
            </Button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Button
              variant="ghost"
              className="config-button"
              onClick={() => void handleSignOut()}
              disabled={authBusy}
              title={`Conectado como ${user.email ?? user.displayName ?? "tu cuenta"}. Pulsa para cerrar sesión.`}
            >
              <Cloud className="text-[var(--primary)]" />
              <span>{cloudSynced ? "Nube activa" : "Conectando…"}</span>
              <LogOut />
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void signInWithGoogle()}
              disabled={!authReady || authBusy}
            >
              <Cloud />
              <span>{authBusy ? "Conectando…" : "Guardar en la nube"}</span>
            </Button>
          )}
          <InstallAppButton />
          <Button
            variant="ghost"
            className="config-button"
            onClick={() => {
              setProfileNameDraft(activeProfile.name);
              setCarbsPerGelDraft(effectiveCarbsPerGel);
              setCarbsPerHourDraft(effectiveCarbsPerHour);
              setThresholdHrDraft(String(thresholdHr));
              setConfig(true);
            }}
          >
            <Settings2 />
            <span>Configuración</span>
          </Button>
        </div>
      </header>
      <main>
        {(() => {
          const season = resolveSeasonalTheme(today);
          return (
            <section id="summary" className="race-banner" data-season={season.key}>
              <SeasonalBannerPhoto season={season} />
              <div className="banner-shade" />
              <SeasonalAmbientOverlay season={season.key} />
              <div className="banner-content">
                <div className="eyebrow" data-testid="hero-runner-name">
                  <span className="live-dot" />
                  {runnerDisplayName}
                </div>
                <h1>
                  Planificación{" "}
                  <span>
                    {isExample
                      ? "Maratón"
                      : activeProfile.raceName?.trim() ||
                        (activeProfile.modality === "half-marathon"
                          ? "Media Maratón"
                          : activeProfile.modality === "long-trail"
                            ? "Trail Largo"
                            : "Maratón")}
                  </span>
                </h1>
                <p>
                  {totalWeeks} semanas de constancia · {activeProfile.sessionsPerWeek}{" "}
                  sesiones/semana. Una línea de meta.
                </p>
                <div className="race-details">
                  <span>
                    <CalendarDays />
                    {longPlanDate(raceDate)}
                  </span>
                  <span>
                    <Flag />
                    {activeProfile.modality === "half-marathon"
                      ? "21,097 km"
                      : activeProfile.modality === "long-trail"
                        ? activeProfile.elevationGain
                          ? `+42 km (+${activeProfile.elevationGain}m D+)`
                          : "+42 km Trail"
                        : "42,195 km"}
                  </span>
                  <span>
                    <Timer />
                    {paces.rmRange} min/km
                  </span>
                  <SeasonalDetailsItem season={season} />
                </div>
              </div>
              <div className="countdown">
                <span>
                  {activeProfile.modality === "half-marathon"
                    ? "LA MEDIA MARATÓN TE ESPERA EN"
                    : activeProfile.modality === "long-trail"
                      ? "EL TRAIL LARGO TE ESPERA EN"
                      : "EL MARATÓN TE ESPERA EN"}
                </span>
                <div>
                  {daysToRace(today, raceDate)}
                  <small>días</small>
                </div>
                <p>
                  <Target /> OBJETIVO <strong>&lt; {targetShort}</strong>
                </p>
              </div>
            </section>
          );
        })()}
        <div className="content">
          {today >= raceDate && (
            <div
              data-testid="race-day-wrapped-banner"
              className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-md border border-primary/40 bg-card px-5 py-4"
            >
              <div className="flex items-start gap-3">
                <Trophy className="mt-0.5 size-5 shrink-0 text-primary" />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Día de meta alcanzado
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-foreground">
                    ¡Enhorabuena, {runnerDisplayName}! Tu resumen final de {raceDisplayTitle} ya
                    está listo.
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Repasa tus 3 Stories de preparación y descarga tu Poster Finisher.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setWrappedOpen(true)}
                className="shrink-0 whitespace-nowrap font-semibold"
              >
                Ver mi Wrapped 🏆
              </Button>
            </div>
          )}
          <div className="overview-heading">
            <div>
              <div className="eyebrow muted">TU PREPARACIÓN, DE UN VISTAZO</div>
              <h2>
                Cada kilómetro cuenta<span>.</span>
              </h2>
            </div>
            <div className="sync-area flex-wrap">
              <Button
                type="button"
                variant="secondary"
                data-testid="global-coach-btn"
                onClick={() => void handleAnalyzeGlobalPlanWithAi()}
                disabled={!COACH_AI_ENABLED || globalCoachState.loading}
                title={COACH_AI_ENABLED ? undefined : COACH_AI_DISABLED_MESSAGE}
                className="h-9 gap-1.5 whitespace-nowrap border border-primary/40 bg-primary/15 text-xs font-semibold text-primary hover:bg-primary/25"
              >
                {globalCoachState.loading ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                Analizar con IA ✨
              </Button>
              <Button
                type="button"
                variant="secondary"
                data-testid="coach-chat-btn"
                onClick={() => setChatOpen((prev) => !prev)}
                disabled={!COACH_AI_ENABLED}
                title={COACH_AI_ENABLED ? undefined : COACH_AI_DISABLED_MESSAGE}
                className="h-9 gap-1.5 whitespace-nowrap border border-primary/40 bg-primary/15 text-xs font-semibold text-primary hover:bg-primary/25"
              >
                <MessageCircle className="size-3.5" />
                {chatOpen ? "Cerrar chat" : "Preguntar al Coach"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                data-testid="coach-adjustments-btn"
                onClick={() => void handleProposeAdjustments()}
                disabled={!COACH_AI_ENABLED || adjustmentsState.loading}
                title={COACH_AI_ENABLED ? undefined : COACH_AI_DISABLED_MESSAGE}
                className="h-9 gap-1.5 whitespace-nowrap border border-primary/40 bg-primary/15 text-xs font-semibold text-primary hover:bg-primary/25"
              >
                {adjustmentsState.loading ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <ListChecks className="size-3.5" />
                )}
                {adjustmentsState.loading ? "Revisando plan…" : "Proponer ajustes"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setWrappedOpen(true)}
                className="h-9 gap-1.5 whitespace-nowrap border border-primary/40 bg-primary/15 text-xs font-semibold text-primary hover:bg-primary/25"
              >
                Ver mi Wrapped 🏆
              </Button>
              <Button
                variant="outline"
                onClick={() => setRaceDayOpen(true)}
                className="h-9 gap-1.5 whitespace-nowrap text-xs"
              >
                <Flag className="size-3.5" />
                Estrategia Día D
              </Button>
              <span className="connection-label">
                <i className={key ? "connected" : ""} />
                {lastSync ? `Última sincronización: ${lastSync}` : "Intervals.icu · Garmin"}
              </span>
              <Button onClick={() => void sync(true)} disabled={syncing} className="sync-button">
                {syncing ? <LoaderCircle className="spinning" /> : <RefreshCw />}
                {syncing ? "Sincronizando…" : "Sincronizar con Garmin"}
              </Button>
            </div>
          </div>
          {!COACH_AI_ENABLED && (
            <p
              data-testid="coach-unavailable-note"
              className="mb-4 rounded-md border border-border/70 bg-card/60 px-3 py-2 text-xs text-muted-foreground"
            >
              <strong className="font-semibold text-foreground">
                Coach IA desactivado en esta versión:
              </strong>{" "}
              {COACH_AI_DISABLED_MESSAGE}
            </p>
          )}
          {COACH_AI_ENABLED && authReady && !user && (
            <p
              data-testid="coach-signin-note"
              className="mb-4 rounded-md border border-border/70 bg-card/60 px-3 py-2 text-xs text-muted-foreground"
            >
              <strong className="font-semibold text-foreground">Coach IA:</strong> para usarlo,
              inicia sesión con Google (botón «Guardar en la nube»). El plan y el resto de la app
              siguen funcionando sin cuenta.
            </p>
          )}
          {notice && (
            <div className="notice" role="status">
              <span>{notice}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Cerrar aviso"
                onClick={() => setNotice("")}
              >
                <X />
              </Button>
            </div>
          )}
          <div className="metrics">
            <button type="button" className="metric" onClick={() => setKmDialogOpen(true)}>
              <div className="metric-label">
                <span>Kilómetros acumulados</span>
                <Footprints />
              </div>
              <div className="metric-number">
                {num(total)}
                <small>/ {num(totalPlanned)} km</small>
              </div>
              <Progress value={total} max={totalPlanned} />
              <div className="metric-bottom">
                <span>{num((total / totalPlanned) * 100)} % del plan</span>
                <span>
                  {completed.length} / {sessions.length} sesiones
                </span>
              </div>
            </button>
            <button type="button" className="metric" onClick={() => setWeekDialogOpen(true)}>
              <div className="metric-label">
                <span>Esta semana</span>
                <TrendingUp />
              </div>
              <div className="metric-number">
                {num(weekKm)}
                <small>/ {num(weekGoal)} km</small>
              </div>
              <Progress value={weekKm} max={weekGoal} />
              <div className="metric-bottom">
                <span className="whitespace-nowrap">
                  {num(weekGoal ? (weekKm / weekGoal) * 100 : 0)} % semanal
                </span>
                <span className="positive whitespace-nowrap">
                  En marcha <ArrowRight />
                </span>
              </div>
              <div className="mt-[3px] text-[9px] leading-[1.2] text-muted-foreground">
                Semana {actualWeek} de {totalWeeks}
              </div>
            </button>
            <button type="button" className="metric" onClick={() => setMilestonesOpen(true)}>
              <div className="metric-label">
                <span>Próximo hito</span>
                <Flag />
              </div>
              <div className="metric-number milestone-name">
                {milestone?.name ?? "Objetivo cumplido"}
              </div>
              <Progress
                value={milestone ? Math.max(0, 30 - milestoneDays) : 1}
                max={milestone ? 30 : 1}
              />
              <div className="metric-bottom">
                <span>
                  {milestone
                    ? new Date(`${milestone.date}T12:00:00`).toLocaleDateString("es", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })
                    : "Temporada terminada"}
                </span>
                <span className="positive">
                  {!milestone
                    ? ""
                    : milestoneDays > 1
                      ? `Faltan ${milestoneDays} días`
                      : milestoneDays === 1
                        ? "Mañana"
                        : milestoneDays === 0
                          ? "Hoy"
                          : "Ayer"}
                </span>
              </div>
            </button>
            <button type="button" className="metric" onClick={() => setHrZonesOpen(true)}>
              <div className="metric-label">
                <span>Media de pulsaciones</span>
                <Heart className="!text-red-500" />
              </div>
              <div className="metric-number">
                {avgHr || "—"}
                <small>ppm de media</small>
              </div>
              <Progress value={z2} max={100} />
              <div className="metric-bottom">
                <span className="positive">{z2}% en Zona 2</span>
                <span>Umbral: {thresholdHr} ppm</span>
              </div>
            </button>
          </div>
          {globalCoachState.open && (
            <div className="mt-4" data-testid="global-coach-container">
              <CoachAnalysisCard
                title="Coach IA · Valoración global del plan"
                subtitle={`${raceDisplayTitle} · Hasta ${today}`}
                loading={globalCoachState.loading}
                text={globalCoachState.text}
                error={globalCoachState.error}
                onRetry={() => void handleAnalyzeGlobalPlanWithAi()}
                onClose={() => {
                  globalCoachAbortRef.current?.abort();
                  setGlobalCoachState({
                    open: false,
                    loading: false,
                    text: "",
                    error: "",
                  });
                }}
              />
            </div>
          )}
          {chatOpen && (
            <div className="mt-4" data-testid="coach-chat-container">
              <CoachChat
                key={user?.uid ?? "anon"}
                storageKey={coachChatStorageKey(user?.uid)}
                enabled={COACH_AI_ENABLED}
                disabledMessage={COACH_AI_DISABLED_MESSAGE}
                buildPrompt={(question) =>
                  buildCoachChatPrompt({
                    profile: activeProfile,
                    raceTitle: raceDisplayTitle,
                    today,
                    startDate,
                    totalWeeks,
                    sessions,
                    results,
                    crossTraining,
                    activityDetails,
                    milestones: activeMilestones,
                    planOverrides,
                    question,
                    shoes,
                    shoeAssignments,
                    garminRunTypes,
                    joseMode: isJosePlan,
                  })
                }
              />
            </div>
          )}
          {adjustmentsOpen && (
            <div className="mt-4" data-testid="coach-adjustments-container">
              <CoachPlanAdjustmentsPanel
                loading={adjustmentsState.loading}
                error={adjustmentsState.error}
                summary={adjustmentsState.summary}
                proposals={adjustmentsState.proposals}
                rejectedCount={adjustmentsState.rejectedCount}
                sessions={sessions}
                onRetry={() => void handleProposeAdjustments()}
                onClose={closeAdjustmentsPanel}
                onApply={handleApplyCoachAdjustments}
                onDismiss={handleDismissCoachAdjustments}
              />
            </div>
          )}
          <div id="analysis">
            <TrainingCharts
              results={results}
              selected={selected}
              onSelectWeek={(week) => setSelected(week)}
              sessions={sessions}
              totalWeeks={totalWeeks}
              thresholdHr={thresholdHr}
              activityDetails={activityDetails}
              garminRunTypes={garminRunTypes}
              shoes={shoes}
              onSaveShoes={handleSaveShoes}
              shoeAssignments={shoeAssignments}
              joseMode={isJosePlan}
            />
          </div>
          <section id="training" className="training-section">
            <div className="training-heading">
              <div>
                <div className="eyebrow muted">LA CONSTANCIA ES EL PLAN</div>
                <h2>Tu plan de entrenamiento</h2>
              </div>
              <span className="plan-dates">
                <CalendarDays />
                {shortPlanDate(startDate)} — {shortPlanDate(raceDate)}
              </span>
            </div>
            <div className="week-controls">
              <div className="weeks" aria-label="Seleccionar semana">
                {Array.from({ length: totalWeeks }, (_, i) => (
                  <Button
                    key={i}
                    variant="ghost"
                    className={`week-button ${selected === i + 1 ? "selected" : ""} ${actualWeek === i + 1 ? "current" : ""}`}
                    onClick={() => setSelected(i + 1)}
                  >
                    S{i + 1}
                    {actualWeek === i + 1 && <i />}
                  </Button>
                ))}
              </div>
              <Button
                variant={selected === "all" ? "secondary" : "outline"}
                onClick={() => setSelected("all")}
              >
                Todas las semanas
              </Button>
              {Object.keys(moves).length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const prevIds = Object.keys(moves);
                    setMoves({});
                    if (user?.uid && user.emailVerified) {
                      void clearSessionMovesInCloud(user.uid, prevIds).catch((err) =>
                        setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                      );
                    }
                    setNotice("Todas las sesiones vuelven a su día original.");
                  }}
                >
                  <Undo2 />
                  Deshacer días
                </Button>
              )}
            </div>
            <div className="week-heading">
              <div className="week-title">
                {selected === "all" ? (
                  <>
                    <h3>Las {totalWeeks} semanas</h3>
                    <span>
                      {sessions.length} sesiones · {num(totalPlanned)} km
                    </span>
                  </>
                ) : (
                  <>
                    <div className="week-arrows">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Semana anterior"
                        disabled={selected === 1}
                        onClick={() => setSelected(selected - 1)}
                      >
                        <ChevronLeft />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Semana siguiente"
                        disabled={selected === totalWeeks}
                        onClick={() => setSelected(selected + 1)}
                      >
                        <ChevronRight />
                      </Button>
                    </div>
                    <h3>Semana {selected}</h3>
                    {selected === actualWeek && <span className="current-tag">SEMANA ACTUAL</span>}
                    <span>
                      {activeWeekLabels[selected] ?? "Construyendo la base"} ·{" "}
                      {num(
                        sessions.filter((s) => s.week === selected).reduce((a, s) => a + s.km, 0),
                      )}{" "}
                      km
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const targetWeek = typeof selected === "number" ? selected : actualWeek;
                  const savedForTarget = coachAnalyses[weeklyCoachCacheKey(targetWeek)];
                  const isTargetLoading =
                    weekCoachState.loading && weekCoachState.week === targetWeek;
                  const isTargetDismissed = Boolean(dismissedWeekCoach[targetWeek]);
                  const showSavedReopen = Boolean(savedForTarget && isTargetDismissed);
                  const buttonLabel = showSavedReopen
                    ? "Ver análisis IA ✨"
                    : savedForTarget
                      ? "Regenerar IA ✨"
                      : "Analizar con IA ✨";
                  return (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid="weekly-coach-btn"
                      onClick={() => {
                        if (showSavedReopen) {
                          setDismissedWeekCoach((prev) => ({ ...prev, [targetWeek]: false }));
                          return;
                        }
                        void handleAnalyzeWeekWithAi(targetWeek);
                      }}
                      disabled={isTargetLoading || (!COACH_AI_ENABLED && !showSavedReopen)}
                      title={
                        COACH_AI_ENABLED || showSavedReopen ? undefined : COACH_AI_DISABLED_MESSAGE
                      }
                      className="h-7 shrink-0 gap-1.5 whitespace-nowrap border border-primary/40 bg-primary/15 px-2.5 text-[11px] font-semibold text-primary hover:bg-primary/25"
                    >
                      {isTargetLoading ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="size-3.5" />
                      )}
                      {buttonLabel}
                    </Button>
                  );
                })()}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setWeeklyShareOpen(true)}
                  className="h-7 shrink-0 whitespace-nowrap border-border/80 bg-background/40 px-2.5 text-[11px] font-medium text-foreground hover:border-primary/50"
                >
                  Compartir Semana 📤
                </Button>
                <div className="filters" aria-label="Filtrar sesiones">
                  {["Todas", "Carrera Grupo", "Carrera Suave", "Tirada Larga"].map((f) => (
                    <Button
                      key={f}
                      variant="ghost"
                      size="sm"
                      className={filter === f ? "filter-active" : ""}
                      onClick={() => setFilter(f)}
                    >
                      {f === "Todas" ? "Todas las sesiones" : f}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
            {typeof selected === "number" &&
              (() => {
                const transfer = getWeekStrengthTransferRecommendation({
                  week: selected,
                  totalWeeks,
                  weekLabels: activeWeekLabels,
                  sessions: activePlan,
                  modality: activeProfile.modality,
                });
                if (!transfer.recommended || !transfer.recommendation) return null;
                return (
                  <div
                    className="mb-3 flex items-start gap-2 rounded-md border border-border/80 bg-background/50 px-3 py-2 text-xs"
                    data-testid="week-strength-transfer-note"
                  >
                    <Dumbbell className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <div>
                      <span className="font-semibold text-foreground">{transfer.title}: </span>
                      <span className="text-muted-foreground">
                        {transfer.recommendation}. {transfer.detail}
                      </span>
                    </div>
                  </div>
                );
              })()}
            {(() => {
              const targetWeek = typeof selected === "number" ? selected : actualWeek;
              const matchesTransientWeek = selected === "all" || weekCoachState.week === selected;
              const transientActive =
                matchesTransientWeek &&
                (weekCoachState.loading ||
                  Boolean(weekCoachState.error) ||
                  (weekCoachState.open && Boolean(weekCoachState.text)));
              const displayedWeek = transientActive ? weekCoachState.week : targetWeek;
              const savedEntry = coachAnalyses[weeklyCoachCacheKey(displayedWeek)];
              const isDismissed = Boolean(dismissedWeekCoach[displayedWeek]);
              const showSaved = Boolean(savedEntry && !isDismissed);
              if (!transientActive && !showSaved) return null;
              const effectiveLoading =
                matchesTransientWeek &&
                weekCoachState.loading &&
                weekCoachState.week === displayedWeek;
              const effectiveError =
                matchesTransientWeek && weekCoachState.week === displayedWeek
                  ? weekCoachState.error
                  : "";
              const effectiveText =
                (matchesTransientWeek && weekCoachState.week === displayedWeek
                  ? weekCoachState.text
                  : "") ||
                savedEntry?.text ||
                "";
              const days = weekDays(addDays(startDate, (displayedWeek - 1) * 7));
              const wStart = days[0] ?? startDate;
              const wEnd = days[6] ?? addDays(wStart, 6);
              const title =
                today < wStart
                  ? `Coach IA · Previa Semana ${displayedWeek}`
                  : today > wEnd
                    ? `Coach IA · Cierre Semana ${displayedWeek}`
                    : `Coach IA · Semana ${displayedWeek} (${WEEKDAY_NAMES_ES[weekdayOfDate(today)]})`;
              const subtitle = savedEntry
                ? formatSavedCoachSubtitle(
                    savedEntry,
                    activeWeekLabels[displayedWeek] ?? "Balance semanal",
                  )
                : (activeWeekLabels[displayedWeek] ?? "Balance semanal");
              return (
                <div className="mb-4" data-testid="weekly-coach-container">
                  <CoachAnalysisCard
                    title={title}
                    subtitle={subtitle}
                    loading={effectiveLoading}
                    text={effectiveText}
                    error={effectiveError}
                    onRetry={() => void handleAnalyzeWeekWithAi(displayedWeek)}
                    onClose={() => {
                      weekCoachAbortRef.current?.abort();
                      setDismissedWeekCoach((prev) => ({ ...prev, [displayedWeek]: true }));
                      setWeekCoachState((prev) => ({
                        ...prev,
                        open: false,
                        loading: false,
                        error: "",
                      }));
                    }}
                  />
                </div>
              );
            })()}
            <div className="sessions-grid">
              {visible.map((s) => {
                const r = results[s.id];
                const detail = activityDetails[s.id];
                const garminType = garminRunTypes[s.id];
                const canInspect = Boolean(r?.completed);
                const isPlanEdited =
                  !s.extra && Boolean(planOverrides[s.id] || typeOverrides[s.id]);
                const bd = sessionBreakdown(s, {
                  totalWeeks,
                  weekLabels: activeWeekLabels,
                  thresholdHr,
                  targetSeconds,
                  milestones: activeMilestones,
                  modality: activeProfile.modality,
                  elevationGain: activeProfile.elevationGain,
                  carbsPerGel: effectiveCarbsPerGel,
                  carbsPerHourTarget: effectiveCarbsPerHour,
                  respectSessionGels: Boolean(planOverrides[s.id]),
                });
                return (
                  <SessionCard
                    key={s.id}
                    session={s}
                    plannedDate={plannedById.get(s.id)?.date ?? s.date}
                    result={r}
                    detail={detail}
                    garminRunType={garminType}
                    isPlanEdited={isPlanEdited}
                    today={today}
                    totalWeeks={totalWeeks}
                    weekLabelsMap={activeWeekLabels}
                    thresholdHr={thresholdHr}
                    targetSeconds={targetSeconds}
                    milestonesList={activeMilestones}
                    modality={activeProfile.modality}
                    elevationGain={activeProfile.elevationGain}
                    carbsPerGel={effectiveCarbsPerGel}
                    carbsPerHourTarget={effectiveCarbsPerHour}
                    hasManualGelsOverride={Boolean(planOverrides[s.id])}
                    onInspect={
                      canInspect && r
                        ? () =>
                            openActivityDetail({
                              key: s.id,
                              title: `${s.type} · ${s.goal}`,
                              subtitle: `Semana ${s.week}`,
                              date: s.date,
                              isRun: true,
                              sessionType: s.type,
                              plannedGoal: s.goal,
                              ...(s.extra ? {} : { plannedKm: s.km }),
                              plannedPace: bd.targetPace,
                              plannedZone: bd.targetZone,
                              fallbackKm: r.km,
                              fallbackSeconds: r.seconds,
                              fallbackHr: r.hr,
                              fallbackCadence: r.cadence,
                              fallbackZones: r.zones,
                              source: r.source,
                              ...(r.notes ? { notes: r.notes } : {}),
                              ...(r.thresholdHr !== undefined
                                ? { thresholdHr: r.thresholdHr }
                                : {}),
                            })
                        : undefined
                    }
                    onInspectPlan={!canInspect && !s.extra ? () => setInspectingPlan(s) : undefined}
                    onEdit={() => setEditing(s)}
                    onReschedule={() => setRescheduling(s)}
                  />
                );
              })}
            </div>
            {visible.length === 0 && (
              <p className="no-sessions">No hay sesiones de este tipo en la semana seleccionada.</p>
            )}
          </section>
          <CrossTrainingSection
            extras={crossTraining}
            today={today}
            sessions={activePlan}
            startDate={startDate}
            totalWeeks={totalWeeks}
            weekLabelsMap={activeWeekLabels}
            modality={activeProfile.modality}
            activityDetails={activityDetails}
            onInspect={(extra) =>
              openActivityDetail({
                key: extra.id,
                title:
                  extra.category === "bike"
                    ? `Bicicleta · ${extra.type}`
                    : extra.category === "gym"
                      ? `Gimnasio · ${extra.type}`
                      : extra.type,
                subtitle: "Entrenamiento cruzado",
                date: extra.date,
                isRun: false,
                fallbackKm: extra.km,
                fallbackSeconds: extra.seconds,
                fallbackHr: extra.hr,
                fallbackCalories: extra.calories,
                source: extra.source,
                ...(extra.notes ? { notes: extra.notes } : {}),
              })
            }
            onSave={(extra) => {
              setCrossTraining((old) =>
                sortCrossTraining([...old.filter((entry) => entry.id !== extra.id), extra]),
              );
              if (user?.uid && user.emailVerified) {
                void saveCrossTrainingToCloud(user.uid, extra).catch((err) =>
                  setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                );
              }
              setNotice("Entrenamiento extra guardado.");
            }}
          />
          <div id="activity-calendar" className="mt-8">
            <ActivityCalendar
              sessions={sessions}
              results={results}
              crossTraining={crossTraining}
              activityDetails={activityDetails}
              garminRunTypes={garminRunTypes}
              shoes={shoes}
              shoeAssignments={shoeAssignments}
              onAssignShoe={handleAssignShoe}
              today={today}
              joseMode={isJosePlan}
            />
          </div>
          <footer>
            <span>
              <Activity />{" "}
              {isExample
                ? "MARATÓN ROCK´N´ROLL MADRID"
                : `${activeProfile.modality === "half-marathon" ? "MEDIA MARATÓN" : activeProfile.modality === "long-trail" ? "TRAIL LARGO" : "MARATÓN"} · ${(activeProfile.raceName?.trim() || activeProfile.name).toUpperCase()}`}{" "}
              <span className="footer-divider">/</span> Un día. Una sesión. Más cerca.
            </span>
            <span>Hecho de kilómetros y constancia.</span>
          </footer>
        </div>
      </main>
      {inbox.pending.length > 0 && (
        <div className="fixed bottom-4 right-4 z-40 max-w-[calc(100%-2rem)]">
          <Button onClick={() => setReviewing(true)}>
            <Activity />
            Revisar carreras ({inbox.pending.length})
          </Button>
        </div>
      )}
      <Dialog open={reviewing && inbox.pending.length > 0} onOpenChange={setReviewing}>
        <DialogContent>
          {inbox.pending[0] && (
            <ActivityInboxReview
              key={activityKey(inbox.pending[0])}
              activity={inbox.pending[0]}
              count={inbox.pending.length}
              sessions={sessions}
              results={results}
              onResolve={resolveActivity}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={config}
        onOpenChange={(open) => {
          if (open) {
            setProfileNameDraft(activeProfile.name);
            setCarbsPerGelDraft(effectiveCarbsPerGel);
            setCarbsPerHourDraft(effectiveCarbsPerHour);
            setThresholdHrDraft(String(thresholdHr));
          }
          setConfig(open);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configuración y Perfil</DialogTitle>
            <DialogDescription>
              Edita tu nombre, nutrición en geles, umbral LTHR, conecta Intervals.icu, reconfigura
              tu preparación o haz copia de seguridad.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveProfileName} className="dialog-form border-b border-border pb-4">
            <label>
              Nombre del corredor
              <div className="mt-1 flex items-center gap-2">
                <input
                  name="profileName"
                  type="text"
                  placeholder="Corredor"
                  value={profileNameDraft}
                  onChange={(e) => setProfileNameDraft(e.target.value)}
                  className="flex-1"
                />
                <Button type="submit" size="sm" variant="secondary">
                  <Check />
                  Guardar
                </Button>
              </div>
            </label>
            <div className="form-grid">
              <label>
                Carbohidratos por gel (g)
                <select
                  name="configCarbsPerGel"
                  value={carbsPerGelDraft}
                  onChange={(e) =>
                    setCarbsPerGelDraft(normalizeCarbsPerGel(Number(e.target.value)))
                  }
                  className="mt-1 w-full rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  {CARBS_PER_GEL_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g} g por gel
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Objetivo de ingesta (g/hora)
                <select
                  name="configCarbsPerHour"
                  value={carbsPerHourDraft}
                  onChange={(e) =>
                    setCarbsPerHourDraft(normalizeCarbsPerHour(Number(e.target.value)))
                  }
                  className="mt-1 w-full rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  {CARBS_PER_HOUR_OPTIONS.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate} g/hora
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              Umbral LTHR (ppm)
              <input
                name="configThresholdHr"
                type="number"
                min={MIN_THRESHOLD_HR}
                max={MAX_THRESHOLD_HR}
                step={1}
                value={thresholdHrDraft}
                onChange={(e) => setThresholdHrDraft(e.target.value)}
                placeholder={String(THRESHOLD)}
                className="mt-1 w-full"
              />
              <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                Solo se aplica a las próximas sesiones y a los entrenamientos que cargues después;
                los ya cargados conservan su umbral original.
              </span>
            </label>
            <p className="text-[11px] text-muted-foreground">
              {user
                ? "Tu nombre, pauta nutricional, umbral y plan se sincronizan automáticamente en tu cuenta en la nube."
                : "Se guarda solo en este dispositivo. Inicia sesión en «Guardar en la nube» para mantenerlo en todos tus dispositivos."}
            </p>
          </form>
          <form onSubmit={saveConfig} className="dialog-form">
            <label>
              Athlete ID (Intervals.icu)
              <input
                value={athlete}
                onChange={(e) => setAthlete(e.target.value)}
                placeholder="Ej. i123456"
                required
                pattern="[a-zA-Z0-9]+"
              />
            </label>
            <label>
              API Key
              <input
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                required
              />
            </label>
            <p className="security-note">
              {user
                ? "Conectado a tu cuenta de Google: tu progreso y configuración se guardan de forma privada en la nube para que no tengas que repetir cambios en otros dispositivos."
                : "Sin sesión iniciada, la clave se guarda solo en este navegador. Inicia sesión con Google arriba para sincronizar todo entre tus dispositivos."}{" "}
              Puedes obtener tu clave en Intervals.icu → Settings → Developer Settings.
            </p>
            <div className="dialog-actions">
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  localStorage.removeItem("sub4-key");
                  setKey("");
                  if (user?.uid && user.emailVerified) {
                    void savePrivateSettingsToCloud(user.uid, {
                      athleteId: athlete.trim(),
                      intervalsKey: "",
                      lastSync,
                    }).catch((err) =>
                      setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                    );
                  }
                  setConfig(false);
                  setNotice("API Key eliminada.");
                }}
              >
                Eliminar clave
              </Button>
              <Button type="submit">
                <Check />
                Guardar conexión
              </Button>
            </div>
          </form>

          <div className="mt-2 space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-foreground">Tu plan personalizado</div>
                <div className="text-[11px] text-muted-foreground">
                  {runnerDisplayName} · {totalWeeks} semanas · Objetivo {targetShort} · LTHR{" "}
                  {thresholdHr} ppm
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setConfig(false);
                  setReconfiguring(true);
                }}
              >
                <RotateCcw />
                Reconfigurar Plan
              </Button>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border pt-4">
            <div>
              <div className="text-xs font-semibold text-foreground">
                Copia de seguridad (.json)
              </div>
              <p className="text-[11px] text-muted-foreground">
                Exporta tu perfil, plan y entrenamientos para guardarlos o moverlos a otro
                navegador.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleExportBackup}>
                <Download />
                Exportar copia (.json)
              </Button>
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-secondary px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/50">
                <Upload className="size-3.5" />
                Importar copia (.json)
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        handleImportBackup(reader.result);
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <PwaPanel
            remindersEnabled={remindersEnabled}
            onRemindersChange={setRemindersEnabled}
            sessions={sessions}
            results={results}
          />
        </DialogContent>
      </Dialog>
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {editing &&
            (() => {
              const assignedShoeId = shoeAssignments[editing.id] ?? "";
              const effectiveShoeId = assignedShoeId
                ? assignedShoeId
                : isJosePlan
                  ? (() => {
                      const d = activityDetails[editing.id];
                      const r = results[editing.id];
                      const gType =
                        garminRunTypes[editing.id] ?? detectGarminRunType(d?.name, editing.type);
                      const isTrail =
                        gType === "Trail running" ||
                        gType === "Ultra trail" ||
                        editing.type === "Trail" ||
                        editing.type === "TrailRun" ||
                        /trail|monta[ñn]a/i.test(`${d?.name ?? ""} ${editing.goal}`);
                      return (
                        resolveShoeForSession(
                          editing.id,
                          Math.max(d?.distanceKm || r?.km || 0, editing.km),
                          isTrail,
                          shoes,
                          shoeAssignments,
                          {
                            date: editing.date,
                            type: editing.type,
                            goal: editing.goal,
                            name: d?.name,
                            joseMode: true,
                          },
                        )?.id ?? ""
                      );
                    })()
                  : "";
              return (
                <EditSession
                  key={editing.id}
                  session={editing}
                  result={results[editing.id] ?? blank}
                  currentGarminType={
                    garminRunTypes[editing.id] ??
                    detectGarminRunType(activityDetails[editing.id]?.name)
                  }
                  shoes={shoes}
                  currentShoeId={effectiveShoeId}
                  onSave={(r, nextType, nextGarminType, nextShoeId) => {
                    const sessionId = editing.id;
                    const prevResult = results[sessionId];
                    const nextResult: Result = r.completed
                      ? {
                          ...r,
                          thresholdHr:
                            prevResult?.completed && prevResult.thresholdHr !== undefined
                              ? prevResult.thresholdHr
                              : thresholdHr,
                        }
                      : { ...r };
                    const resultChanged =
                      !prevResult || JSON.stringify(prevResult) !== JSON.stringify(nextResult);
                    if (resultChanged) {
                      setResults((old) => ({ ...old, [sessionId]: nextResult }));
                      if (user?.uid && user.emailVerified) {
                        void saveSessionResultToCloud(user.uid, sessionId, nextResult).catch(
                          (err) =>
                            setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                        );
                      }
                    }
                    const currentGarmin =
                      garminRunTypes[sessionId] ??
                      detectGarminRunType(activityDetails[sessionId]?.name);
                    if (nextGarminType !== currentGarmin) {
                      setGarminRunTypes((old) => ({ ...old, [sessionId]: nextGarminType }));
                      if (user?.uid && user.emailVerified) {
                        void saveSessionGarminTypeToCloud(
                          user.uid,
                          sessionId,
                          nextGarminType,
                        ).catch((err) =>
                          setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                        );
                      }
                    }
                    if (nextShoeId !== effectiveShoeId) {
                      handleAssignShoe(sessionId, nextShoeId);
                    }
                    if (nextType !== editing.type) {
                      if (editing.extra) {
                        const updatedExtra: Session = { ...editing, type: nextType };
                        setInbox((old) => ({
                          ...old,
                          extras: old.extras.map((ex) => (ex.id === sessionId ? updatedExtra : ex)),
                        }));
                        if (user?.uid && user.emailVerified) {
                          void saveExtraSessionToCloud(user.uid, updatedExtra).catch((err) =>
                            setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                          );
                        }
                      } else {
                        const baseType = plannedById.get(sessionId)?.type;
                        if (baseType && nextType === baseType) {
                          setTypeOverrides((old) => {
                            const next = { ...old };
                            delete next[sessionId];
                            return next;
                          });
                          if (user?.uid && user.emailVerified) {
                            void deleteSessionTypeFromCloud(user.uid, sessionId).catch((err) =>
                              setFatalCloudError(
                                err instanceof Error ? err : new Error(String(err)),
                              ),
                            );
                          }
                        } else {
                          setTypeOverrides((old) => ({ ...old, [sessionId]: nextType }));
                          if (user?.uid && user.emailVerified) {
                            void saveSessionTypeToCloud(user.uid, sessionId, nextType).catch(
                              (err) =>
                                setFatalCloudError(
                                  err instanceof Error ? err : new Error(String(err)),
                                ),
                            );
                          }
                        }
                      }
                    }
                    setEditing(null);
                    setNotice(
                      user
                        ? "Sesión guardada en la nube. Tu progreso está actualizado."
                        : "Sesión guardada en este navegador. Tu progreso está actualizado.",
                    );
                  }}
                />
              );
            })()}
        </DialogContent>
      </Dialog>
      <Dialog
        open={rescheduling !== null}
        onOpenChange={(open) => {
          if (!open) setRescheduling(null);
        }}
      >
        <DialogContent>
          {rescheduling && (
            <RescheduleSession
              key={rescheduling.id}
              session={rescheduling}
              plannedDate={plannedById.get(rescheduling.id)?.date ?? rescheduling.date}
              days={weekDays(rescheduling.date)}
              onMove={(date) => {
                const id = rescheduling.id;
                const swapped = sessions.some((s) => s.id !== id && s.date === date);
                setMoves((old) => ({ ...old, [id]: date }));
                if (user?.uid && user.emailVerified) {
                  void saveSessionMoveToCloud(user.uid, id, date).catch((err) =>
                    setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                  );
                }
                setRescheduling(null);
                setNotice(
                  swapped
                    ? `Sesión movida al ${dayLabel(date)}: la que estaba ese día ocupa ahora su hueco.`
                    : `Sesión movida al ${dayLabel(date)}.`,
                );
              }}
              onUndo={() => {
                const id = rescheduling.id;
                setMoves((old) => {
                  const next = { ...old };
                  delete next[id];
                  return next;
                });
                if (user?.uid && user.emailVerified) {
                  void deleteSessionMoveFromCloud(user.uid, id).catch((err) =>
                    setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                  );
                }
                setRescheduling(null);
                setNotice("Día original recuperado.");
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ActivityDetailDialog
        target={detailTarget}
        detail={detailTarget ? activityDetails[detailTarget.key] : undefined}
        loading={detailLoading}
        error={detailError}
        hasApiKey={Boolean(key.trim())}
        thresholdHr={thresholdHr}
        today={today}
        savedAnalysis={
          detailTarget ? coachAnalyses[sessionCoachCacheKey(detailTarget.key)] : undefined
        }
        onSaveAnalysis={persistCoachAnalysis}
        shoes={shoes}
        assignedShoeId={detailTarget ? shoeAssignments[detailTarget.key] : undefined}
        resolvedShoe={detailShoe}
        shoeInfo={detailShoeInfo}
        onAssignShoe={handleAssignShoe}
        onSaveNotes={(targetKey, nextNotes) => {
          const clean = sanitizeSessionNotes(nextNotes);
          if (detailTarget?.isRun) {
            const prev = results[targetKey];
            if (!prev) return;
            const updated: Result = { ...prev };
            if (clean) updated.notes = clean;
            else delete updated.notes;
            setResults((old) => ({ ...old, [targetKey]: updated }));
            if (user?.uid && user.emailVerified) {
              void saveSessionResultToCloud(user.uid, targetKey, updated).catch((err) =>
                setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
              );
            }
          } else {
            const prevExtra = crossTraining.find((entry) => entry.id === targetKey);
            if (!prevExtra) return;
            const updated: CrossTraining = { ...prevExtra };
            if (clean) updated.notes = clean;
            else delete updated.notes;
            setCrossTraining((old) =>
              sortCrossTraining([...old.filter((entry) => entry.id !== targetKey), updated]),
            );
            if (user?.uid && user.emailVerified) {
              void saveCrossTrainingToCloud(user.uid, updated).catch((err) =>
                setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
              );
            }
          }
          setDetailTarget((old) =>
            old && old.key === targetKey
              ? clean
                ? { ...old, notes: clean }
                : { ...old, notes: undefined }
              : old,
          );
          setNotice("Observaciones guardadas.");
        }}
        onRefresh={() => {
          if (detailTarget) void fetchActivityDetailFromIntervals(detailTarget, true);
        }}
        onClose={() => {
          activeDetailKeyRef.current = null;
          setDetailTarget(null);
          setDetailLoading(false);
          setDetailError("");
        }}
      />
      <RaceDayDialog
        open={raceDayOpen}
        onOpenChange={setRaceDayOpen}
        defaultTargetTime={
          activeProfile.targetTime ||
          (activeProfile.modality === "half-marathon"
            ? "01:45:00"
            : activeProfile.modality === "long-trail"
              ? "05:00:00"
              : "04:00:00")
        }
        modality={activeProfile.modality}
        defaultCarbsPerGel={effectiveCarbsPerGel}
        defaultCarbsPerHourTarget={effectiveCarbsPerHour}
        savedStrategy={raceDayStrategy}
        onSaveStrategy={handleSaveRaceDayStrategy}
      />
      <AccumulatedKmDialog
        open={kmDialogOpen}
        onOpenChange={setKmDialogOpen}
        actualWeek={actualWeek}
        sessions={sessions}
        results={results}
        totalWeeks={totalWeeks}
        weekLabelsMap={activeWeekLabels}
        raceTitle={
          activeProfile.raceName?.trim() ||
          (activeProfile.modality === "half-marathon"
            ? "tu Media Maratón"
            : activeProfile.modality === "long-trail"
              ? "tu Trail Largo"
              : "tu Maratón")
        }
        onGoToWeek={(week) => {
          setSelected(week);
          setFilter("Todas");
          setTab("Plan de entrenamiento");
          document
            .getElementById("training")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />
      <PlannedSessionDialog
        session={inspectingPlan}
        originalSession={
          inspectingPlan ? (plannedById.get(inspectingPlan.id) ?? inspectingPlan) : null
        }
        totalWeeks={totalWeeks}
        weekLabelsMap={activeWeekLabels}
        thresholdHr={thresholdHr}
        targetSeconds={targetSeconds}
        milestonesList={activeMilestones}
        modality={activeProfile.modality}
        elevationGain={activeProfile.elevationGain}
        carbsPerGel={effectiveCarbsPerGel}
        carbsPerHourTarget={effectiveCarbsPerHour}
        hasManualGelsOverride={Boolean(inspectingPlan && planOverrides[inspectingPlan.id])}
        onClose={() => setInspectingPlan(null)}
        onSave={(patch) => {
          if (!inspectingPlan) return;
          const id = inspectingPlan.id;
          const base = plannedById.get(id);
          const sameContent =
            base !== undefined &&
            Math.abs(patch.km - base.km) <= 0.001 &&
            patch.goal === base.goal &&
            patch.gels === base.gels;

          if (sameContent) {
            setPlanOverrides((old) => {
              if (!old[id]) return old;
              const next = { ...old };
              delete next[id];
              return next;
            });
            if (user?.uid && user.emailVerified) {
              void deleteSessionPlanOverrideFromCloud(user.uid, id).catch((err) =>
                setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
              );
            }
          } else {
            const nextOverride = { km: patch.km, goal: patch.goal, gels: patch.gels };
            setPlanOverrides((old) => ({ ...old, [id]: nextOverride }));
            if (user?.uid && user.emailVerified) {
              void saveSessionPlanOverrideToCloud(user.uid, id, nextOverride).catch((err) =>
                setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
              );
            }
          }

          if (base && patch.type === base.type) {
            if (typeOverrides[id]) {
              setTypeOverrides((old) => {
                const next = { ...old };
                delete next[id];
                return next;
              });
              if (user?.uid && user.emailVerified) {
                void deleteSessionTypeFromCloud(user.uid, id).catch((err) =>
                  setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                );
              }
            }
          } else if (patch.type !== inspectingPlan.type || (base && patch.type !== base.type)) {
            setTypeOverrides((old) => ({ ...old, [id]: patch.type }));
            if (user?.uid && user.emailVerified) {
              void saveSessionTypeToCloud(user.uid, id, patch.type).catch((err) =>
                setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
              );
            }
          }

          if (patch.date !== inspectingPlan.date) {
            if (base && patch.date === base.date) {
              setMoves((old) => {
                if (!old[id]) return old;
                const next = { ...old };
                delete next[id];
                return next;
              });
              if (user?.uid && user.emailVerified) {
                void deleteSessionMoveFromCloud(user.uid, id).catch((err) =>
                  setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                );
              }
            } else {
              setMoves((old) => ({ ...old, [id]: patch.date }));
              if (user?.uid && user.emailVerified) {
                void saveSessionMoveToCloud(user.uid, id, patch.date).catch((err) =>
                  setFatalCloudError(err instanceof Error ? err : new Error(String(err))),
                );
              }
            }
          }

          setInspectingPlan(null);
          setNotice(
            user
              ? "Sesión planificada actualizada y guardada en la nube."
              : "Sesión planificada actualizada en este navegador.",
          );
        }}
        onRestoreOriginal={() => {
          if (!inspectingPlan) return;
          const id = inspectingPlan.id;
          const hadPlanOverride = Boolean(planOverrides[id]);
          const hadTypeOverride = Boolean(typeOverrides[id]);
          const hadMove = Boolean(moves[id]);

          if (hadPlanOverride) {
            setPlanOverrides((old) => {
              const next = { ...old };
              delete next[id];
              return next;
            });
          }
          if (hadTypeOverride) {
            setTypeOverrides((old) => {
              const next = { ...old };
              delete next[id];
              return next;
            });
          }
          if (hadMove) {
            setMoves((old) => {
              const next = { ...old };
              delete next[id];
              return next;
            });
          }
          if (user?.uid && user.emailVerified) {
            const uid = user.uid;
            const reportErr = (err: unknown) =>
              setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
            if (hadPlanOverride) {
              void deleteSessionPlanOverrideFromCloud(uid, id).catch(reportErr);
            }
            if (hadTypeOverride) {
              void deleteSessionTypeFromCloud(uid, id).catch(reportErr);
            }
            if (hadMove) {
              void deleteSessionMoveFromCloud(uid, id).catch(reportErr);
            }
          }
          setInspectingPlan(null);
          setNotice("Sesión restaurada a los valores originales del plan.");
        }}
        onSwitchToRegister={() => {
          const target = inspectingPlan;
          setInspectingPlan(null);
          if (target) setEditing(target);
        }}
      />
      <CurrentWeekDialog
        open={weekDialogOpen}
        onOpenChange={setWeekDialogOpen}
        today={today}
        actualWeek={actualWeek}
        sessions={sessions}
        results={results}
        crossTrainings={crossTraining}
        activityDetails={activityDetails}
        startDate={startDate}
        totalWeeks={totalWeeks}
        thresholdHr={thresholdHr}
        targetSeconds={targetSeconds}
        weekLabelsMap={activeWeekLabels}
        milestonesList={activeMilestones}
        modality={activeProfile.modality}
        elevationGain={activeProfile.elevationGain}
        carbsPerGel={effectiveCarbsPerGel}
        carbsPerHourTarget={effectiveCarbsPerHour}
        planOverrides={planOverrides}
        onInspectSession={(s, r) =>
          openActivityDetail({
            key: s.id,
            title: `${s.type} · ${s.goal}`,
            subtitle: `Semana ${s.week}`,
            date: s.date,
            isRun: true,
            ...(s.extra ? {} : { plannedKm: s.km }),
            fallbackKm: r.km,
            fallbackSeconds: r.seconds,
            fallbackHr: r.hr,
            fallbackCadence: r.cadence,
            fallbackZones: r.zones,
            source: r.source,
            ...(r.notes ? { notes: r.notes } : {}),
            ...(r.thresholdHr !== undefined ? { thresholdHr: r.thresholdHr } : {}),
          })
        }
        onInspectPlanSession={(s) => setInspectingPlan(s)}
        onEditSession={(s) => setEditing(s)}
        onGoToWeek={(week) => {
          setSelected(week);
          setFilter("Todas");
          setTab("Plan de entrenamiento");
          document
            .getElementById("training")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />
      <HrZonesDialog
        open={hrZonesOpen}
        onOpenChange={setHrZonesOpen}
        sessions={completed}
        results={results}
        avgHr={avgHr}
        zones={zones}
        thresholdHr={thresholdHr}
      />
      <MilestonesDialog
        open={milestonesOpen}
        onOpenChange={setMilestonesOpen}
        today={today}
        sessions={sessions}
        results={results}
        activityDetails={activityDetails}
        milestonesList={activeMilestones}
        startDate={startDate}
        totalWeeks={totalWeeks}
        thresholdHr={thresholdHr}
        onInspectSession={(s, r) =>
          openActivityDetail({
            key: s.id,
            title: `${s.type} · ${s.goal}`,
            subtitle: `Semana ${s.week}`,
            date: s.date,
            isRun: true,
            ...(s.extra ? {} : { plannedKm: s.km }),
            fallbackKm: r.km,
            fallbackSeconds: r.seconds,
            fallbackHr: r.hr,
            fallbackCadence: r.cadence,
            fallbackZones: r.zones,
            source: r.source,
            ...(r.notes ? { notes: r.notes } : {}),
            ...(r.thresholdHr !== undefined ? { thresholdHr: r.thresholdHr } : {}),
          })
        }
        onGoToWeek={(week) => {
          setSelected(week);
          setFilter("Todas");
          setTab("Plan de entrenamiento");
          document
            .getElementById("training")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />
      <WeeklyShareDialog
        open={weeklyShareOpen}
        onOpenChange={setWeeklyShareOpen}
        initialWeek={typeof selected === "number" ? selected : actualWeek}
        totalWeeks={totalWeeks}
        sessions={sessions}
        results={results}
        crossTraining={crossTraining}
        weekLabels={activeWeekLabels}
        startDate={startDate}
        raceDate={raceDate}
        today={today}
        runnerName={runnerDisplayName}
        raceTitle={raceDisplayTitle}
      />
      <PreparationWrappedDialog
        open={wrappedOpen}
        onOpenChange={setWrappedOpen}
        runnerName={runnerDisplayName}
        raceTitle={raceDisplayTitle}
        raceDate={raceDate}
        targetTime={activeProfile.targetTime}
        today={today}
        startDate={startDate}
        totalWeeks={totalWeeks}
        sessions={sessions}
        results={results}
        crossTraining={crossTraining}
        activityDetails={activityDetails}
        shoes={shoes}
        shoeAssignments={shoeAssignments}
        garminRunTypes={garminRunTypes}
        joseMode={isJosePlan}
        carbsPerGel={effectiveCarbsPerGel}
        carbsPerHourTarget={effectiveCarbsPerHour}
        planOverrides={planOverrides}
      />
    </div>
  );
}
function SessionCard({
  session: s,
  plannedDate,
  result: r,
  detail,
  garminRunType,
  isPlanEdited,
  today,
  totalWeeks,
  weekLabelsMap,
  thresholdHr,
  targetSeconds,
  milestonesList,
  modality,
  elevationGain,
  carbsPerGel,
  carbsPerHourTarget,
  hasManualGelsOverride,
  onInspect,
  onInspectPlan,
  onEdit,
  onReschedule,
}: {
  session: Session;
  plannedDate: string;
  result: Result | undefined;
  detail: ActivityDetail | undefined;
  garminRunType: GarminRunType | undefined;
  isPlanEdited?: boolean;
  today: string;
  totalWeeks: number;
  weekLabelsMap: Record<number, string>;
  thresholdHr: number;
  targetSeconds: number;
  milestonesList: readonly MilestoneSpec[];
  modality?: TargetModality;
  elevationGain?: number;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  hasManualGelsOverride?: boolean;
  onInspect?: (() => void) | undefined;
  onInspectPlan?: (() => void) | undefined;
  onEdit: () => void;
  onReschedule: () => void;
}) {
  const complete = Boolean(r?.completed);
  const moved = plannedDate !== s.date;
  const date = new Date(`${s.date}T12:00:00`);
  const total = r?.zones.reduce((a, v) => a + v, 0) ?? 0;
  const kind =
    s.type === "Carrera Grupo" || s.type === "10K"
      ? "group"
      : s.type === "Tirada Larga" ||
          s.type === "Maratón" ||
          s.type === "Trail" ||
          s.type === "Media"
        ? "long"
        : "easy";
  const effectiveGarminType = garminRunType ?? detectGarminRunType(detail?.name);
  const headline = runTypeHeadline(effectiveGarminType);
  const isTrail = effectiveGarminType === "Trail running" || effectiveGarminType === "Ultra trail";
  const cardAction = onInspect ?? onInspectPlan;
  const breakdown = useMemo(
    () =>
      sessionBreakdown(s, {
        totalWeeks,
        weekLabels: weekLabelsMap,
        thresholdHr,
        targetSeconds,
        milestones: milestonesList,
        modality,
        elevationGain,
        carbsPerGel,
        carbsPerHourTarget,
        respectSessionGels: Boolean(hasManualGelsOverride),
      }),
    [
      s,
      totalWeeks,
      weekLabelsMap,
      thresholdHr,
      targetSeconds,
      milestonesList,
      modality,
      elevationGain,
      carbsPerGel,
      carbsPerHourTarget,
      hasManualGelsOverride,
    ],
  );

  return (
    <article
      className={`session-card ${s.date === today ? "today-card" : ""} ${cardAction ? "cursor-pointer" : ""}`}
      onClick={cardAction}
      title={
        onInspect
          ? "Pulsa para ver el detalle completo de la actividad"
          : onInspectPlan
            ? "Pulsa para ver o editar los datos de esta sesión planificada"
            : undefined
      }
    >
      <div className="session-top">
        <span>
          {date.toLocaleDateString("es", { weekday: "long" })}
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <strong>{date.toLocaleDateString("es", { day: "2-digit", month: "short" })}</strong>
            {complete && detail?.startTime && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Clock className="size-3 text-primary" />
                {detail.startTime}
              </span>
            )}
          </span>
          {moved && <em className="moved-tag">Movida del {dayLabel(plannedDate)}</em>}
          {isPlanEdited && <em className="moved-tag">Plan editado</em>}
        </span>
        <span className={`status ${complete ? "done" : ""}`}>
          {complete ? (
            <>
              <CheckCircle2 />
              Completada
            </>
          ) : s.date === today ? (
            "HOY"
          ) : s.date < today ? (
            "Sin registrar"
          ) : (
            "Pendiente"
          )}
        </span>
      </div>
      <div className={`type-tag ${kind}`}>
        {kind === "group" ? <Zap /> : kind === "long" ? <Mountain /> : <Footprints />}
        {s.type}
      </div>
      {complete ? (
        <>
          <div
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground"
            data-testid={`session-headline-${s.id}`}
          >
            {isTrail ? (
              <Mountain className="size-3.5 shrink-0 text-[var(--zone-3)]" />
            ) : (
              <Footprints className="size-3.5 shrink-0 text-primary" />
            )}
            <span className="shrink-0">{headline}</span>
            {detail?.name && (
              <span className="truncate font-normal text-muted-foreground">· {detail.name}</span>
            )}
          </div>
          <h4>{s.goal}</h4>
          <div className="session-distance">
            <strong className={r && !s.extra ? `distance-${distanceStatus(r.km, s.km)}` : ""}>
              {r ? num(r.km) : "—"}
              <small> km</small>
            </strong>
            <span>
              {s.extra ? (
                "Fuera del plan"
              ) : (
                <>
                  Objetivo <b>{num(s.km)} km</b>
                </>
              )}
            </span>
          </div>
          <div className="session-stats">
            <div className="session-moving-time">
              <Timer />
              <span>
                Tiempo en movimiento
                <strong>{r?.seconds ? duration(r.seconds) : "—:—:—"}</strong>
              </span>
            </div>
            <div>
              <Timer />
              <span>
                Ritmo
                <strong>
                  {r ? pace(r.km, r.seconds) : "—"}
                  <small> /km</small>
                </strong>
              </span>
            </div>
            <div>
              <Heart className="!text-red-500" />
              <span>
                Pulsaciones
                <strong
                  className={r?.hr ? `zone-text-${zone(r.hr, r.thresholdHr ?? thresholdHr)}` : ""}
                >
                  {r?.hr || "—"}
                  <small> ppm</small>
                </strong>
              </span>
            </div>
          </div>
          <div className="zone-bar" aria-label="Tiempo en zonas cardíacas">
            {total ? (
              Array.from({ length: 5 }, (_, i) => (
                <progress
                  key={i}
                  className={`zone-segment zone-${i + 1}`}
                  value={1}
                  max={1}
                  style={{ flexGrow: r?.zones[i] ?? 0 }}
                  title={`Z${i + 1}: ${duration(r?.zones[i] ?? 0)}`}
                />
              ))
            ) : (
              <span />
            )}
          </div>
          <div className="zones-caption">
            <span>Z1</span>
            <span>Z2</span>
            <span>Z3</span>
            <span>Z4</span>
            <span>Z5</span>
          </div>
          <div className="session-extra">
            <span>
              <Activity />
              {r?.cadence ? `${r.cadence} ppm` : "— ppm"}
            </span>
            <span data-testid={`session-nutrition-${s.id}`}>
              <ArrowDownToLine />
              {breakdown.nutrition.gels > 0
                ? `${breakdown.nutrition.gels} ${breakdown.nutrition.gels === 1 ? "gel" : "geles"} · ${breakdown.nutrition.totalCarbsG} g HC`
                : "Hidratación general"}
            </span>
          </div>
          {r?.notes && (
            <p
              className="mt-2 line-clamp-2 border-t border-border/60 pt-2 text-[11px] leading-snug text-muted-foreground"
              data-testid={`session-notes-${s.id}`}
            >
              {r.notes}
            </p>
          )}
        </>
      ) : s.specialRace ? (
        <div className="flex flex-1 flex-col" data-testid={`session-plan-preview-${s.id}`}>
          <h4>{s.goal}</h4>
          {typeof s.elevationGain === "number" && s.elevationGain > 0 && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Mountain className="size-3.5 text-primary" />
              <span>Desnivel: +{s.elevationGain} m</span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col" data-testid={`session-plan-preview-${s.id}`}>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
            {breakdown.phase}
          </div>
          <h4>{s.goal}</h4>
          <div className="session-distance !mt-1 !mb-3">
            <strong>
              —<small> km</small>
            </strong>
            <span>
              {s.extra ? (
                "Fuera del plan"
              ) : (
                <>
                  Objetivo <b>{num(s.km)} km</b>
                </>
              )}
            </span>
          </div>
          <p className="mb-3 text-[11px] leading-relaxed text-muted-foreground">
            {breakdown.structure}
          </p>
          <div className="mb-3 grid grid-cols-1 gap-2 rounded-md border border-border/80 bg-background/50 p-2.5 text-[10px] sm:grid-cols-2">
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Zona objetivo
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.targetZone}</div>
            </div>
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Duración aprox.
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.estimatedTime}</div>
            </div>
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Ritmo previsto
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.targetPace}</div>
            </div>
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                {breakdown.nutrition.needsGels ? "Nutrición e hidratación" : "Hidratación"}
              </div>
              <div
                className="mt-0.5 font-semibold text-foreground"
                data-testid={`session-nutrition-${s.id}`}
              >
                {breakdown.nutrition.needsGels ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      {breakdown.nutrition.gels} {breakdown.nutrition.gels === 1 ? "gel" : "geles"}{" "}
                      · {breakdown.nutrition.totalCarbsG} g HC
                    </span>
                    {breakdown.nutrition.intervalMinutes !== null && (
                      <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                        Cada ~{breakdown.nutrition.intervalMinutes} min con agua
                      </span>
                    )}
                  </>
                ) : (
                  breakdown.hydration
                )}
              </div>
            </div>
          </div>
          {onInspectPlan && (
            <div className="mb-2.5 mt-auto flex items-center justify-between text-[10px] font-medium text-primary/90">
              <span>Pulsa para ver o editar el plan</span>
              <ArrowRight className="size-3" />
            </div>
          )}
        </div>
      )}
      <div className="session-actions">
        <Button
          variant="ghost"
          className="edit-session"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <Pencil />
          {complete ? "Editar sesión" : "Registrar sesión"}
          {r?.source === "Garmin" && (
            <span className="source">GARMIN{onInspect ? " · VER DETALLE" : ""}</span>
          )}
        </Button>
        {!s.extra && (
          <Button
            variant="ghost"
            size="icon"
            className="reschedule-session"
            aria-label={`Mover la sesión del ${dayLabel(s.date)} a otro día de su semana`}
            onClick={(e) => {
              e.stopPropagation();
              onReschedule();
            }}
          >
            <CalendarClock />
          </Button>
        )}
      </div>
    </article>
  );
}
const NONE_SHOE_VALUE = "__none__";
function EditSession({
  session,
  result,
  currentGarminType,
  shoes,
  currentShoeId,
  onSave,
}: {
  session: Session;
  result: Result;
  currentGarminType: GarminRunType;
  shoes: Shoe[];
  currentShoeId: string;
  onSave: (
    r: Result,
    nextType: SessionType,
    nextGarminType: GarminRunType,
    nextShoeId: string,
  ) => void;
}) {
  const [sessionType, setSessionType] = useState<SessionType>(session.type);
  const [garminType, setGarminType] = useState<GarminRunType>(currentGarminType);
  const [shoeId, setShoeId] = useState<string>(
    currentShoeId && shoes.some((s) => s.id === currentShoeId) ? currentShoeId : NONE_SHOE_VALUE,
  );
  const [error, setError] = useState("");
  const initialKm = roundTo2Decimals(result.km || session.km);
  const initialSeconds = Math.round(result.seconds || 0);
  const initialHr = Math.round(result.hr || 0);
  const initialCadence = Math.round(result.cadence || 0);
  const initialZonesMin = Array.from(
    { length: 5 },
    (_, i) => Math.round(((result.zones[i] ?? 0) / 60) * 10) / 10,
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    try {
      const km = roundTo2Decimals(Number(data.get("km")));
      const seconds = parseDuration(String(data.get("time")));
      const hr = Math.round(Number(data.get("hr")) || 0);
      const cadence = Math.round(Number(data.get("cadence")) || 0);
      const zones = Array.from({ length: 5 }, (_, i) =>
        Math.round((Number(data.get(`z${i}`)) || 0) * 60),
      );
      const completed = data.get("completed") === "on";
      const notes = sanitizeSessionNotes(data.get("notes"));
      const metricsChanged =
        !result.completed ||
        result.source !== "Garmin" ||
        Math.abs(km - roundTo2Decimals(result.km)) > 0.001 ||
        seconds !== initialSeconds ||
        hr !== initialHr ||
        cadence !== initialCadence ||
        completed !== result.completed ||
        zones.some((z, i) => Math.abs(z - Math.round((initialZonesMin[i] ?? 0) * 60)) > 0.5);
      const nextShoeId = shoeId === NONE_SHOE_VALUE ? "" : shoeId;
      onSave(
        {
          km,
          seconds,
          hr,
          cadence,
          zones,
          completed,
          source: metricsChanged ? "manual" : "Garmin",
          ...(notes ? { notes } : {}),
        },
        sessionType,
        garminType,
        nextShoeId,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revisa los datos.");
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {result.completed ? "Editar entrenamiento" : "Registrar entrenamiento"}
        </DialogTitle>
        <DialogDescription>
          {session.date} · {sessionType} ·{" "}
          {session.extra ? "Carrera adicional" : `Objetivo ${num(session.km)} km`}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="dialog-form">
        <fieldset>
          <legend>Tipo de carrera</legend>
          <div className="quick-days" role="group" aria-label="Tipo de carrera">
            {SESSION_TYPES.map((t) => (
              <Button
                key={t}
                type="button"
                size="sm"
                variant={sessionType === t ? "secondary" : "outline"}
                aria-pressed={sessionType === t}
                onClick={() => setSessionType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </fieldset>
        <label>
          Tipo de entrenamiento en Garmin
          <Select
            value={garminType}
            onValueChange={(value) => setGarminType(value as GarminRunType)}
          >
            <SelectTrigger
              aria-label="Tipo de entrenamiento en Garmin"
              className="h-[38px] rounded-[4px] border-border bg-secondary px-2.5 text-xs text-foreground"
            >
              <SelectValue placeholder="Selecciona tipo de Garmin" />
            </SelectTrigger>
            <SelectContent>
              {GARMIN_RUN_TYPES.map((gt) => (
                <SelectItem key={gt} value={gt}>
                  {gt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        {shoes.length > 0 ? (
          <label>
            Zapatilla
            <Select value={shoeId} onValueChange={setShoeId}>
              <SelectTrigger
                aria-label="Zapatilla"
                className="h-[38px] rounded-[4px] border-border bg-secondary px-2.5 text-xs text-foreground"
              >
                <SelectValue placeholder="Sin zapatilla" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_SHOE_VALUE}>Sin zapatilla</SelectItem>
                {shoes.map((sh) => (
                  <SelectItem key={sh.id} value={sh.id}>
                    {sh.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            Añade tus zapatillas en Estadísticas → Mis zapatillas para asignarlas aquí.
          </p>
        )}
        <div className="form-grid">
          <label>
            Km reales
            <input name="km" type="number" min="0" step="0.01" defaultValue={initialKm} required />
          </label>
          <label>
            Tiempo en movimiento
            <input
              name="time"
              placeholder="HH:MM:SS"
              defaultValue={duration(initialSeconds)}
              required
            />
          </label>
          <label>
            Pulsaciones medias
            <input name="hr" type="number" min="0" max="250" defaultValue={initialHr} />
          </label>
          <label>
            Cadencia (ppm)
            <input name="cadence" type="number" min="0" max="300" defaultValue={initialCadence} />
          </label>
        </div>
        <fieldset>
          <legend>Tiempo en zonas · minutos</legend>
          <div className="zone-inputs">
            {Array.from({ length: 5 }, (_, i) => (
              <label key={i} className={`zone-text-${i + 1}`}>
                Z{i + 1}
                <input
                  type="number"
                  name={`z${i}`}
                  min="0"
                  step="0.1"
                  defaultValue={initialZonesMin[i]}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Observaciones (para Coach IA)
          <textarea
            name="notes"
            rows={2}
            maxLength={MAX_SESSION_NOTES_LENGTH}
            defaultValue={result.notes ?? ""}
            placeholder="Ej. Sensaciones, viento, molestias, sueño, nutrición..."
            className="min-h-[68px] w-full resize-y rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" name="completed" defaultChecked />
          Sesión completada
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <Button type="submit">
          <Check />
          Guardar sesión
        </Button>
      </form>
    </>
  );
}
function RescheduleSession({
  session,
  plannedDate,
  days,
  onMove,
  onUndo,
}: {
  session: Session;
  plannedDate: string;
  days: string[];
  onMove: (date: string) => void;
  onUndo: () => void;
}) {
  const moved = plannedDate !== session.date;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Mover de día</DialogTitle>
        <DialogDescription>
          {session.type} · Objetivo {num(session.km)} km · Semana {session.week}. Elige el día de
          esta semana en que la harás.
        </DialogDescription>
      </DialogHeader>
      <form
        className="dialog-form"
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get("date");
          if (typeof value === "string" && isDate(value)) onMove(value);
        }}
      >
        <label>
          Día previsto
          <input
            name="date"
            type="date"
            defaultValue={session.date}
            min={days[0] ?? session.date}
            max={days[6] ?? session.date}
            required
          />
        </label>
        <div className="quick-days" aria-label="Días de esta semana">
          {days.map((d) => (
            <Button
              key={d}
              type="button"
              size="sm"
              variant={d === session.date ? "secondary" : "outline"}
              onClick={() => onMove(d)}
            >
              {dayLabel(d)}
            </Button>
          ))}
        </div>
        <p className="security-note">
          Solo puedes moverla dentro de su semana: así mantiene sus sesiones y sus kilómetros. Si el
          día elegido ya tiene otra sesión, las dos intercambian el día.
        </p>
        <div className="dialog-actions">
          {moved ? (
            <Button type="button" variant="outline" onClick={onUndo}>
              <Undo2 />
              Día original
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit">
            <Check />
            Guardar día
          </Button>
        </div>
      </form>
    </>
  );
}

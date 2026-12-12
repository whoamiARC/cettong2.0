"use client";
/* eslint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/media-has-caption -- 每道听力题在播放器下方提供可访问的完整逐字稿 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { chinaDateKey as todayKey } from "@/lib/date";
import { studyStorage as localStorage } from "@/lib/study-storage";
import StudyHome from "./study-home";
import ExamGuide from "./learn/exam-guide";
import MyLearning from "./my-learning";
import { examPackStart, examPackUrl, useExamPack } from "./exam-pack";
import { AppreciationDialog } from "./community-actions";
import { trackHomepageEvent } from "./use-homepage-stats";
import WordHistory from "./word-history";
import WordBrowseNotice, { WordResumeButton } from "./word-browse-notice";
import { browseWordIndex, readLocalWordHistory, recordStudiedWord } from "@/lib/word-history";
import { listeningMaterialKey } from "@/lib/listening-material";
import { followingPracticeSetIndex, indexPracticeBank, preferredPracticeSetIndex } from "@/lib/practice-navigation";
import { dueReviews, gradeAnswer, reviewTime, wordExam } from "@/lib/learning-state";
import { CETTONG_PRODUCT, PLATFORM_ACCOUNT } from "@/lib/platform-account";
import { practiceSections, type PracticeQuestion, type PracticeSection } from "@/lib/practice-content";
import { ACTIVE_WINDOW_MINUTES } from "@/lib/presence-cookie";
import type { WallSnapshot } from "@/lib/message-wall-data";
import { useWallReadAhead, type WallRead } from "./message-wall-client";
import MessageWall from "./message-wall";
import { productRoutes, productViewForPath, type ProductView } from "@/lib/product-navigation";

const practiceBankUrl = process.env.NEXT_PUBLIC_PRACTICE_REVISION
  ? `/practice-data/snapshots/${process.env.NEXT_PUBLIC_PRACTICE_REVISION}.json`
  : "/api/practice/bank";
const communityStatsUrl = "/api/community/stats";
const accountStatusUrl = "/api/auth/me";

type Exam = "CET-4" | "CET-6";
type WordMode = "sequential" | "random";
type Word = { id: string; word: string; phonetic: string; meaning: string; exam?: Exam };
type WordStats = { known: number; again: number };
type ActivityMap = Record<string, number>;
type DailyActivity = {
  questions: number;
  correct: number;
  wrong: number;
  selfChecked?: number;
  words: number;
  known: number;
  again: number;
  materials: number;
  durationSeconds: number;
  sections: Partial<Record<PracticeSection, number>>;
};
type ActivityDetailsMap = Record<string, DailyActivity>;
type WrongQuestionItem = { questionId: string; stem: string; answer: string; explanation: string; setTitle: string; exam: Exam; wrongCount: number; correctStreak?: number; nextReviewAt?: string | Date | number };
type WrongWordItem = { wordId: string; word: string; phonetic: string; meaning: string; exam: Exam; wrongCount: number; mastery: number; nextReviewAt?: string | Date | number };
type FavoriteKind = "question" | "material" | "word";
export type { ProductView } from "@/lib/product-navigation";
type FavoriteRecord = { targetId: string; targetType: FavoriteKind; title: string; subtitle: string; detail: string };
type PracticeSetCursors = Record<Exam, Record<PracticeSection, number>>;
type CurrentUser = {
  user: { id: string; displayName: string; avatarUrl?: string | null };
  membership: { expiresAt: string } | null;
  isMember: boolean;
  hasPassword: boolean;
  wechatLinked: boolean;
  username: string | null;
  credentialKind: "username" | "email" | null;
  loginIdentifier: string | null;
};
type AuthPayload = {
  current: CurrentUser | null;
  configuration: { oauthReady: boolean; paymentReady: boolean };
};
type WordBatchPayload = { words: Word[]; bank?: { total?: number; cursor?: number; nextCursor?: number } };
type ProgressPayload = {
  plan?: { questionDone: number; wordDone: number; wordKnown?: number; wordAgain?: number; wordSessionFinished?: boolean; questionTarget: number; wordTarget: number };
  planItems?: Array<{ sectionType: PracticeSection; done: number }>;
  dailyDetails?: ActivityDetailsMap;
  heatmap?: Array<{ date: string; amount: number }>;
  totals?: { words?: number };
  answeredIds?: string[];
};
type AccountActionPayload = { error?: string; current: CurrentUser | null; setupToken?: string; requiresSetup?: boolean; existingAccount?: boolean; recovered?: boolean; accountIdentifier?: string; created?: boolean };

const emptySectionCursors = (): Record<PracticeSection, number> => ({ listening: 0, cloze: 0, matching: 0, reading: 0, translation: 0, writing: 0 });
const emptyPracticeSetCursors = (): PracticeSetCursors => ({ "CET-4": emptySectionCursors(), "CET-6": emptySectionCursors() });

const EMPTY_QUESTIONS: PracticeQuestion[] = [];
const EMPTY_QUESTION: PracticeQuestion = {
  id: "question-bank-loading",
  exam: "CET-4",
  setTitle: "原创新题正在加载",
  section: "听力",
  sectionKey: "listening",
  stem: "正在准备题目，请稍候……",
  answer: "A",
  explanation: "题库加载完成后即可开始作答。",
  options: [],
};

function displayPracticeText(value: string) {
  return value.replace(/AI\s*原创/g, "原创");
}

const chinaDayLabel = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "long", day: "numeric", weekday: "short" });

function previousDateKey(today: string, daysAgo: number) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function studyStorageKey(scope: string, name: string) {
  return `cettong-study-v2:${scope}:${name}`;
}

function wordModeCursorKey(exam: Exam, mode: WordMode) {
  return `${exam}:${mode}`;
}

function emptyDailyActivity(): DailyActivity {
  return { questions: 0, correct: 0, wrong: 0, words: 0, known: 0, again: 0, materials: 0, durationSeconds: 0, sections: {} };
}

function formatStudyDuration(seconds: number) {
  if (seconds < 60) return seconds > 0 ? "不足 1 分钟" : "暂无记录";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} 小时 ${rest} 分` : `${hours} 小时`;
}

function chineseDate(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00+08:00`);
  return chinaDayLabel.format(date);
}

/** Same-app views share one client component, so switch them in place instead of reloading the whole page. */
function clientViewFor(url: URL): ProductView | null {
  if (url.origin !== window.location.origin || url.hash) return null;
  return productViewForPath(url.pathname) ?? null;
}

export default function Home({ view: initialView = "home", initialWall }: { view?: ProductView; initialWall?: WallSnapshot } = {}) {
  const [view, setView] = useState<ProductView>(initialView);
  const [routeEntry, setRouteEntry] = useState(0);

  const questionBankRequired = view === "practice";
  const showsLearnerCounts = view === "home";
  preload(accountStatusUrl, { as: "fetch", crossOrigin: "anonymous" });
  if (showsLearnerCounts) preload(communityStatsUrl, { as: "fetch", crossOrigin: "anonymous" });
  if (questionBankRequired) preload(practiceBankUrl, { as: "fetch", crossOrigin: "anonymous" });
  const [questionBank, setQuestionBank] = useState<PracticeQuestion[]>([]);
  const questionBankRevisionRef = useRef("");
  const [questionBankError, setQuestionBankError] = useState("");
  const [exam, setExam] = useState<Exam>("CET-4");
  // An explicit guide choice during startup takes precedence over late account defaults.
  const pendingGuideExam = useRef<Exam | null>(null);
  const [practiceSection, setPracticeSection] = useState<PracticeSection>("listening");
  const [practiceSetCursors, setPracticeSetCursors] = useState<PracticeSetCursors>(emptyPracticeSetCursors);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [writtenAnswer, setWrittenAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [passageOpen, setPassageOpen] = useState(true);
  const [passageExpanded, setPassageExpanded] = useState(false);
  const [questionDone, setQuestionDone] = useState(0);
  const [trialActive, setTrialActive] = useState(false);
  const [trialDone, setTrialDone] = useState(0);
  const [entryError, setEntryError] = useState("");
  const [answeredQuestionIds, setAnsweredQuestionIds] = useState<string[]>([]);
  const [sectionComplete, setSectionComplete] = useState(false);
  const [questionSessionFinished, setQuestionSessionFinished] = useState(false);
  const [sectionDone, setSectionDone] = useState<Record<PracticeSection, number>>({ listening: 0, cloze: 0, matching: 0, reading: 0, translation: 0, writing: 0 });
  const [wordDone, setWordDone] = useState(0);
  const [wordIndex, setWordIndex] = useState(0);
  const [wordBrowseIndex, setWordBrowseIndex] = useState<number | null>(null);
  const [wordStartCursor, setWordStartCursor] = useState(0);
  const [wordPreviousLoading, setWordPreviousLoading] = useState(false);
  const [words, setWords] = useState<Word[]>([]);
  const [focusedWord, setFocusedWord] = useState<Word | null>(null);
  const [wordFocusLoading, setWordFocusLoading] = useState(false);
  const [wordFocusError, setWordFocusError] = useState("");
  const [revealedWordId, setRevealedWordId] = useState<string | null>(null);
  const [wordBankTotal, setWordBankTotal] = useState(0);
  const [wordBankLoading, setWordBankLoading] = useState(true);
  const [wordBankError, setWordBankError] = useState("");
  const [wordBankReload, setWordBankReload] = useState(0);
  const [wordBankExam, setWordBankExam] = useState<Exam>("CET-4");
  const [wordNextCursor, setWordNextCursor] = useState(0);
  const [wordBatchLoading, setWordBatchLoading] = useState(false);
  const [wordBatchError, setWordBatchError] = useState("");
  const [wordStats, setWordStats] = useState<WordStats>({ known: 0, again: 0 });
  const [wordMode, setWordMode] = useState<WordMode>("sequential");
  const [lifetimeWordTotal, setLifetimeWordTotal] = useState(0);
  const [wordCompleteOpen, setWordCompleteOpen] = useState(false);
  const [wordSessionFinished, setWordSessionFinished] = useState(false);
  const [wordSubmitting, setWordSubmitting] = useState(false);
  const [selectedQuestionWord, setSelectedQuestionWord] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoriteRecords, setFavoriteRecords] = useState<FavoriteRecord[]>([]);
  const [wrongQuestionItems, setWrongQuestionItems] = useState<WrongQuestionItem[]>([]);
  const [wrongWordItems, setWrongWordItems] = useState<WrongWordItem[]>([]);
  const [collectionBook, setCollectionBook] = useState<"wrong" | "favorites">(view === "favorites" ? "favorites" : "wrong");
  const [collectionCategory, setCollectionCategory] = useState<"questions" | "words">("questions");
  const [reviewFilter, setReviewFilter] = useState<"due" | "all">("due");
  const [reviewNow, setReviewNow] = useState(() => Date.now());
  const [activity, setActivity] = useState<ActivityMap>({});
  const [activityDetails, setActivityDetails] = useState<ActivityDetailsMap>({});
  const [selectedActivityDate, setSelectedActivityDate] = useState(todayKey());
  const [summaryRange, setSummaryRange] = useState<7 | 30>(7);
  const [showGuide, setShowGuide] = useState(false);
  const [auth, setAuth] = useState<AuthPayload>({ current: null, configuration: { oauthReady: false, paymentReady: false } });
  const [authReady, setAuthReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authMethod, setAuthMethod] = useState<"wechat" | "password">("password");
  const [wechatFlow, setWechatFlow] = useState<"login" | "recover">("login");
  const [wechatStage, setWechatStage] = useState<"code" | "setup" | "recovered">("code");
  const [wechatCode, setWechatCode] = useState("");
  const [wechatSetupToken, setWechatSetupToken] = useState("");
  const [registrationForm, setRegistrationForm] = useState({ username: "", password: "", confirmPassword: "" });
  const [recoveryForm, setRecoveryForm] = useState({ newPassword: "", confirmPassword: "" });
  const [recoveredIdentifier, setRecoveredIdentifier] = useState("");
  const [authForm, setAuthForm] = useState({ identifier: "", password: "" });
  const [authAgreement, setAuthAgreement] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordError, setPasswordError] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [accountDeleteOpen, setAccountDeleteOpen] = useState(false);
  const [accountDeleteForm, setAccountDeleteForm] = useState({ password: "", verificationCode: "", confirmation: "" });
  const [accountDeleteError, setAccountDeleteError] = useState("");
  const [accountDeleteSubmitting, setAccountDeleteSubmitting] = useState(false);
  const [wechatBindOpen, setWechatBindOpen] = useState(false);
  const [wechatBindCode, setWechatBindCode] = useState("");
  const [wechatBindError, setWechatBindError] = useState("");
  const [wechatBindSubmitting, setWechatBindSubmitting] = useState(false);
  const [learnerCounts, setLearnerCounts] = useState<{ activeLearners: number | null; registeredUsers: number | null; windowMinutes: number; stale?: boolean; measuredAt?: number }>({
    activeLearners: null, registeredUsers: null, windowMinutes: ACTIVE_WINDOW_MINUTES,
  });
  const [mobileLiteMode, setMobileLiteMode] = useState(false);
  const [notice, setNotice] = useState("");
  const [listeningPlaying, setListeningPlaying] = useState(false);
  const [listeningLoading, setListeningLoading] = useState(false);
  const [listeningAudio, setListeningAudio] = useState({ key: "", url: "" });
  const [planOpen, setPlanOpen] = useState(false);
  const [targets, setTargets] = useState({ questions: 30, words: 20 });
  const [draftTargets, setDraftTargets] = useState({ questions: 30, words: 20 });
  const questionStartedAt = useRef(0);
  const mutationVersionRef = useRef(0);
  const navigationVersionRef = useRef(0);
  const syncPendingRef = useRef(false);
  const lastCloudSync = useRef<{ scope: string; time: number } | null>(null);
  const wordPrefetchRef = useRef<AbortController | null>(null);
  const wordPreviousRef = useRef<AbortController | null>(null);
  const wordFocusRequestRef = useRef<AbortController | null>(null);
  const wordMarkedRef = useRef(false);
  const questionSubmittedRef = useRef(false);
  const wordStartedAt = useRef(0);
  const heatmapScrollRef = useRef<HTMLDivElement>(null);
  const appreciationDialogRef = useRef<HTMLDialogElement>(null);
  const listeningSequenceRef = useRef(0);
  const listeningAudioRef = useRef<HTMLAudioElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const listeningAudioUrlsRef = useRef<Map<string, string>>(new Map());
  const attachListeningAudio = useCallback((audio: HTMLAudioElement | null) => {
    const previous = listeningAudioRef.current;
    if (previous && previous !== audio) {
      listeningSequenceRef.current += 1;
      previous.pause();
    }
    listeningAudioRef.current = audio;
  }, []);
  const packActive = useExamPack();
  const wallViewerId = authReady ? auth.current?.user.id ?? null : initialWall?.viewerId ?? null;
  const { prepare: prepareWall, take: takeWall } = useWallReadAhead(view === "home", authReady, wallViewerId);
  const [wallEntry, setWallEntry] = useState<{ viewerId: string | null; read?: WallRead } | null>(null);
  const switchView = useCallback((next: ProductView, path: string, push: boolean) => {
    if (push) {
      if (path === window.location.pathname + window.location.search) return;
      window.history.pushState({ cettongView: next }, "", path);
    }
    setWallEntry(next === "message-wall" ? { viewerId: wallViewerId, read: takeWall() } : null);
    document.title = productRoutes[next].title;
    navigationVersionRef.current += 1;
    wordFocusRequestRef.current?.abort();
    setView(next);
    setRouteEntry((entry) => entry + 1);
    setSelected(null);
    setWrittenAnswer("");
    setRevealed(false);
    setEntryError("");
    setFocusedWord(null);
    setWordFocusLoading(false);
    setWordFocusError("");
    if (push) window.scrollTo(0, 0);
  }, [takeWall, wallViewerId]);
  const router = { push: (url: string) => {
    const target = new URL(url, window.location.href);
    const next = clientViewFor(target);
    if (next) switchView(next, target.pathname + target.search, true); else window.location.assign(url);
  } };
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const target = new URL(anchor.href, window.location.href);
      const next = clientViewFor(target);
      if (!next) return;
      event.preventDefault();
      switchView(next, target.pathname + target.search, true);
    };
    const onPopState = () => {
      const next = productViewForPath(window.location.pathname);
      if (!next) { window.location.reload(); return; }
      switchView(next, window.location.pathname + window.location.search, false);
    };
    const prepareWallLink = (event: Event) => {
      const link = (event.target as Element | null)?.closest?.('a[href="/message-wall"]');
      if (view !== "message-wall" && link) prepareWall();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("pointerdown", prepareWallLink);
    document.addEventListener("focusin", prepareWallLink);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointerdown", prepareWallLink);
      document.removeEventListener("focusin", prepareWallLink);
      window.removeEventListener("popstate", onPopState);
    };
  }, [prepareWall, switchView, view]);
  const today = todayKey();
  const signedIn = Boolean(auth.current);
  const wallFirstPage = routeEntry === 0 && initialWall?.viewerId === wallViewerId ? initialWall.data : undefined;
  const wallRead = wallEntry?.viewerId === wallViewerId ? wallEntry.read : undefined;
  const storageScope = auth.current?.user.id ? `user-${auth.current.user.id}` : "guest";
  const { questionById, getPracticeSets } = useMemo(() => indexPracticeBank(questionBank), [questionBank]);
  const practiceSets = getPracticeSets(exam, practiceSection);
  const answeredQuestionIdSet = useMemo(() => new Set(answeredQuestionIds), [answeredQuestionIds]);
  const activePracticeSetIndex = Math.min(practiceSetCursors[exam][practiceSection] ?? 0, Math.max(0, practiceSets.length - 1));
  const activePracticeSet = practiceSets[activePracticeSetIndex] ?? practiceSets[0];
  const nextPracticeSetIndex = followingPracticeSetIndex(practiceSets, activePracticeSetIndex, answeredQuestionIdSet);
  const nextPracticeSet = nextPracticeSetIndex >= 0 ? practiceSets[nextPracticeSetIndex] : null;
  const examQuestions = activePracticeSet?.questions ?? EMPTY_QUESTIONS;
  const question = examQuestions[questionIndex]
    ?? practiceSets[0]?.questions[0]
    ?? questionBank[0]
    ?? EMPTY_QUESTION;
  const isLastQuestion = questionIndex >= examQuestions.length - 1;
  const activeListeningKey = view === "practice" && !sectionComplete && !entryError ? listeningMaterialKey(question) : "";
  const listeningAudioUrl = listeningAudio.key === activeListeningKey ? listeningAudio.url : "";
  const recommendedSections = useMemo(() => practiceSections
    .filter((item) => item.key !== practiceSection)
    .filter((item) => getPracticeSets(exam, item.key).some((set) => set.questions.some((questionItem) => !answeredQuestionIdSet.has(questionItem.id))))
    .sort((left, right) => sectionDone[left.key] - sectionDone[right.key]), [practiceSection, sectionDone, exam, answeredQuestionIdSet, getPracticeSets]);
  const displayedWordIndex = wordBrowseIndex ?? wordIndex;
  const word = focusedWord ?? words[displayedWordIndex];
  const wordMeaningVisible = Boolean(word && revealedWordId === word.id);

  const loadFocusedWord = useCallback((wordId: string) => {
    wordFocusRequestRef.current?.abort();
    const controller = new AbortController();
    wordFocusRequestRef.current = controller;
    setWordFocusLoading(true); setWordFocusError(""); setFocusedWord(null); setWordBrowseIndex(null); setRevealedWordId(null); setWordCompleteOpen(false);
    fetch(`/api/vocabulary/daily?wordId=${encodeURIComponent(wordId)}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json<{ targetWord?: Word; error?: string }>();
        if (!response.ok || !data.targetWord) throw new Error(data.error ?? "这个单词暂时无法加载");
        return data.targetWord as Word;
      })
      .then((target) => { if (!controller.signal.aborted) { setFocusedWord(target); wordMarkedRef.current = false; } })
      .catch((error) => { if (!controller.signal.aborted) setWordFocusError(error instanceof Error ? error.message : "单词加载失败，请稍后重试"); })
      .finally(() => { if (!controller.signal.aborted) setWordFocusLoading(false); });
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const update = () => setMobileLiteMode(media.matches);
    queueMicrotask(update);
    if (media.addEventListener) {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
    media.addListener(update);
    return () => media.removeListener(update);
  }, []);

  useEffect(() => {
    if (!questionBankRequired) return;
    const controller = new AbortController();
    let refreshing = false;
    let retryTimer = 0;
    let retryDelay = 1000;
    async function refreshBank() {
      if (document.visibilityState !== "visible" || refreshing) return;
      window.clearTimeout(retryTimer);
      refreshing = true;
      const loadedRevision = questionBankRevisionRef.current;
      try {
        const endpoint = !loadedRevision ? practiceBankUrl
          : process.env.NEXT_PUBLIC_PRACTICE_REVISION ? "/practice-data/revision.json" : "/api/practice/bank?revision=1";
        let response = await fetch(endpoint, { cache: loadedRevision ? "no-store" : "default", signal: controller.signal });
        // A tab still running a previous deploy may reference an asset no longer published.
        if (!response.ok && !loadedRevision && endpoint !== "/api/practice/bank") {
          response = await fetch("/api/practice/bank", { signal: controller.signal });
        }
        if (!response.ok) throw new Error();
        const data = await response.json() as { revision: string; questions?: PracticeQuestion[] };
        if (controller.signal.aborted) return;
        if (!data.revision) throw new Error();
        if (loadedRevision) {
          const writtenDraft = document.querySelector<HTMLTextAreaElement>(".writing-answer textarea")?.value.trim();
          if (loadedRevision !== data.revision && !writtenDraft) window.location.reload();
        } else {
          if (!Array.isArray(data.questions) || !data.questions.length) throw new Error();
          questionBankRevisionRef.current = data.revision;
          setQuestionBank(data.questions);
          setQuestionBankError("");
        }
      } catch {
        if (!controller.signal.aborted && !loadedRevision) {
          setQuestionBankError("题库暂时没有加载完成，正在重试…");
          retryTimer = window.setTimeout(refreshBank, retryDelay);
          retryDelay = Math.min(10000, retryDelay * 2);
        }
      } finally { refreshing = false; }
    }
    void refreshBank();
    const timer = window.setInterval(refreshBank, 30000);
    document.addEventListener("visibilitychange", refreshBank);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", refreshBank);
    };
  }, [questionBankRequired]);

  useEffect(() => {
    let cancelled = false;
    fetch(accountStatusUrl)
      .then((response) => response.ok ? response.json<AuthPayload>() : null)
      .then((data: AuthPayload | null) => {
        if (!cancelled && data) setAuth(data);
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setAuthReady(true); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!showsLearnerCounts) return;
    const controller = new AbortController();
    let pending = false;
    async function refreshCounts() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const response = await fetch(communityStatsUrl, { signal: controller.signal });
        if (!response.ok) return;
        const counts = await response.json<typeof learnerCounts>();
        const { activeLearners, registeredUsers, windowMinutes } = counts;
        if (!controller.signal.aborted
          && ((typeof activeLearners === "number" && Number.isSafeInteger(activeLearners) && activeLearners >= 0)
            || (activeLearners === null && counts.stale === true && Number.isSafeInteger(counts.measuredAt)))
          && typeof registeredUsers === "number" && Number.isSafeInteger(registeredUsers) && registeredUsers >= 0
          && Number.isSafeInteger(windowMinutes) && windowMinutes > 0) setLearnerCounts(counts);
      } catch { /* Keep the last successful count during a network interruption. */ }
      finally { pending = false; }
    }
    void refreshCounts();
    const timer = window.setInterval(refreshCounts, 60_000);
    document.addEventListener("visibilitychange", refreshCounts);
    return () => {
      window.clearInterval(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", refreshCounts);
    };
  }, [showsLearnerCounts]);

  useEffect(() => {
    const controller = new AbortController();
    let postedAt = 0;
    let pending = false;
    let retry = 0;
    async function heartbeat() {
      if (document.visibilityState !== "visible" || pending || Date.now() - postedAt < 9 * 60_000) return;
      window.clearTimeout(retry);
      pending = true;
      try {
        const response = await fetch("/api/presence?heartbeat=1", { method: "POST", signal: controller.signal });
        if (!response.ok) throw new Error();
        postedAt = Date.now();
      } catch {
        if (!controller.signal.aborted) retry = window.setTimeout(heartbeat, 30000);
      } finally { pending = false; }
    }
    const initial = window.setTimeout(heartbeat, 750);
    const timer = window.setInterval(heartbeat, 10 * 60_000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      controller.abort();
      window.clearTimeout(initial);
      window.clearTimeout(retry);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, []);

  useEffect(() => {
    // Keep the same player and pending request alive between questions in one passage.
    const sequence = ++listeningSequenceRef.current;
    listeningAudioRef.current?.pause();
    queueMicrotask(() => {
      if (listeningSequenceRef.current !== sequence) return;
      setListeningPlaying(false);
      setListeningLoading(false);
      setListeningAudio({ key: activeListeningKey, url: listeningAudioUrlsRef.current.get(activeListeningKey) ?? "" });
    });
  }, [activeListeningKey]);

  useEffect(() => () => {
    listeningSequenceRef.current += 1;
    listeningAudioRef.current?.pause();
    listeningAudioUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    listeningAudioUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    if (!authReady || (questionBankRequired && !questionBank.length)) return;
    let cancelled = false;
    const mutationVersion = mutationVersionRef.current;
    const navigationVersion = navigationVersionRef.current;
    const syncTasks: Promise<unknown>[] = [];
    const syncController = new AbortController();
    const syncTimeout = window.setTimeout(() => syncController.abort(), 12000);
    const syncFetch = (url: string, options?: RequestInit) => fetch(url, { ...options, signal: syncController.signal }).then((response) => {
      if (!response.ok) throw new Error("学习档案暂时未同步");
      return response;
    });
    const syncScope = `${storageScope}:${today}`;
    const shouldSync = view !== "message-wall" && signedIn && (lastCloudSync.current?.scope !== syncScope || Date.now() - lastCloudSync.current.time >= 45000);
    syncPendingRef.current = shouldSync;
    const canRestore = () => !cancelled && mutationVersionRef.current === mutationVersion;
    const entry = new URLSearchParams(window.location.search);
    const requestedQuestionId = view === "practice" ? entry.get("question") : null;
    const requestedQuestion = requestedQuestionId ? questionById(requestedQuestionId) : undefined;
    const requestedSection = view === "practice" ? practiceSections.find((item) => item.key === entry.get("section"))?.key : undefined;
    const requestedWordId = view === "vocabulary" ? entry.get("word") : null;
    const requestedExam = requestedQuestion?.exam ?? (requestedWordId ? wordExam(requestedWordId) : null) ?? entry.get("exam");
    const trial = view === "practice" && entry.get("session") === "trial";
    const hasPracticeEntry = Boolean(requestedQuestion || requestedSection || trial);
    let saved: { exam?: Exam; practiceSection?: PracticeSection; practiceSetCursors?: Partial<Record<Exam, Partial<Record<PracticeSection, number>>>>; questionIndex?: number; sectionComplete?: boolean; questionDone?: number; answeredQuestionIds?: string[]; questionSessionFinished?: boolean; wordDone?: number; wordStats?: WordStats; wordSessionFinished?: boolean; wrongCount?: number; sectionDone?: Record<PracticeSection, number>; targets?: { questions: number; words: number } } = {};
    let savedActivity: ActivityMap = {};
    let savedActivityDetails: ActivityDetailsMap = {};
    let savedFavorites: string[] = [];
    let savedFavoriteRecords: FavoriteRecord[] = [];
    let savedWrongQuestions: WrongQuestionItem[] = [];
    let savedWrongWords: WrongWordItem[] = [];
    const savedWordMode = localStorage.getItem(studyStorageKey(storageScope, "word-mode"));
    const dailyKey = studyStorageKey(storageScope, `daily-${today}`);
    let longTermCursors: typeof saved.practiceSetCursors;
    try { longTermCursors = JSON.parse(localStorage.getItem(studyStorageKey(storageScope, "practice-set-cursors")) ?? "null") ?? undefined; } catch { longTermCursors = undefined; }
    const activityKey = studyStorageKey(storageScope, "activity");
    const activityDetailsKey = studyStorageKey(storageScope, "activity-details");
    const favoritesKey = studyStorageKey(storageScope, "favorites");
    const favoriteRecordsKey = studyStorageKey(storageScope, "favorite-records");
    const wrongQuestionsKey = studyStorageKey(storageScope, "wrong-questions");
    const wrongWordsKey = studyStorageKey(storageScope, "wrong-words");
    try { saved = JSON.parse(localStorage.getItem(dailyKey) ?? "{}"); } catch { localStorage.removeItem(dailyKey); }
    if (!saved.practiceSetCursors && longTermCursors) saved.practiceSetCursors = longTermCursors;
    // 已做过的题要跨天保留：除了当天记录，还读取长期记录，并从往日的每日记录里找回历史作答
    const longTermAnsweredIds = new Set<string>(Array.isArray(saved.answeredQuestionIds) ? saved.answeredQuestionIds : []);
    try {
      const stored = JSON.parse(localStorage.getItem(studyStorageKey(storageScope, "answered-question-ids")) ?? "null");
      if (Array.isArray(stored)) { for (const id of stored) if (typeof id === "string") longTermAnsweredIds.add(id); }
      else {
        const dailyPrefix = studyStorageKey(storageScope, "daily-");
        for (const key of localStorage.keys()) {
          if (!key || !key.startsWith(dailyPrefix) || key === dailyKey) continue;
          try {
            const past = JSON.parse(localStorage.getItem(key) ?? "{}") as { answeredQuestionIds?: unknown };
            if (Array.isArray(past.answeredQuestionIds)) for (const id of past.answeredQuestionIds) if (typeof id === "string") longTermAnsweredIds.add(id);
          } catch { /* 某一天的记录损坏时跳过 */ }
        }
      }
    } catch { /* 长期记录损坏时只用当天记录 */ }
    const savedAnsweredIds = [...longTermAnsweredIds];
    try { savedActivity = JSON.parse(localStorage.getItem(activityKey) ?? "{}"); } catch { localStorage.removeItem(activityKey); }
    try { savedActivityDetails = JSON.parse(localStorage.getItem(activityDetailsKey) ?? "{}"); } catch { localStorage.removeItem(activityDetailsKey); }
    try { savedFavorites = JSON.parse(localStorage.getItem(favoritesKey) ?? "[]"); } catch { localStorage.removeItem(favoritesKey); }
    try { savedFavoriteRecords = JSON.parse(localStorage.getItem(favoriteRecordsKey) ?? "[]"); } catch { localStorage.removeItem(favoriteRecordsKey); }
    try { savedWrongQuestions = JSON.parse(localStorage.getItem(wrongQuestionsKey) ?? "[]"); } catch { localStorage.removeItem(wrongQuestionsKey); }
    try { savedWrongWords = JSON.parse(localStorage.getItem(wrongWordsKey) ?? "[]"); } catch { localStorage.removeItem(wrongWordsKey); }
    if (storageScope !== "guest") {
      // 登录前（游客状态）收录的错题，登录后合并进账号的错题本，避免“登录后错题本是空的”
      try {
        const guestQuestions: WrongQuestionItem[] = JSON.parse(localStorage.getItem(studyStorageKey("guest", "wrong-questions")) ?? "[]");
        const guestWords: WrongWordItem[] = JSON.parse(localStorage.getItem(studyStorageKey("guest", "wrong-words")) ?? "[]");
        if (Array.isArray(guestQuestions) && guestQuestions.length) savedWrongQuestions = [...new Map([...guestQuestions, ...(Array.isArray(savedWrongQuestions) ? savedWrongQuestions : [])].map((item) => [item.questionId, item])).values()];
        if (Array.isArray(guestWords) && guestWords.length) savedWrongWords = [...new Map([...guestWords, ...(Array.isArray(savedWrongWords) ? savedWrongWords : [])].map((item) => [item.wordId, item])).values()];
      } catch { /* 游客数据损坏时忽略 */ }
    }
    const localFavoriteRecords = savedFavoriteRecords.length
      ? savedFavoriteRecords.filter((item) => item.targetType === "word" || (item.targetType === "question" && item.targetId.startsWith("ai-")))
      : savedFavorites.flatMap((id) => {
          const question = questionById(id);
          return id.startsWith("ai-") ? [{ targetId: id, targetType: "question" as const, title: question?.stem ?? "收藏题目", subtitle: question?.setTitle ?? "原创练习", detail: question?.explanation ?? "打开题目查看" }] : [];
        });
    queueMicrotask(() => {
      if (cancelled) return;
      setCloudSyncing(shouldSync);
      setSelected(null); setWrittenAnswer(""); setRevealed(false); setRevealedWordId(null);
      wordFocusRequestRef.current?.abort(); setFocusedWord(null); setWordBrowseIndex(null); setWordFocusError(""); setWordFocusLoading(false);
      const guideChoice = view === "learn" ? pendingGuideExam.current : null;
      pendingGuideExam.current = null;
      const restoredExam: Exam = guideChoice ?? (requestedExam === "CET-4" || requestedExam === "CET-6" ? requestedExam : saved.exam === "CET-6" ? "CET-6" : "CET-4");
      const restoredSection: PracticeSection = requestedQuestion?.sectionKey ?? requestedSection ?? (trial ? "reading" : practiceSections.some((item) => item.key === saved.practiceSection) ? saved.practiceSection as PracticeSection : "listening");
      const restoredCursors = emptyPracticeSetCursors();
      restoredCursors["CET-4"] = { ...restoredCursors["CET-4"], ...saved.practiceSetCursors?.["CET-4"] };
      restoredCursors["CET-6"] = { ...restoredCursors["CET-6"], ...saved.practiceSetCursors?.["CET-6"] };
      const restoredSets = getPracticeSets(restoredExam, restoredSection);
      const restoredAnsweredIds = questionBank.length ? savedAnsweredIds.filter((id) => questionBank.some((item) => item.id === id)) : savedAnsweredIds;
      const restoredAnsweredSet = new Set(restoredAnsweredIds);
      const hasSavedCursor = typeof saved.practiceSetCursors?.[restoredExam]?.[restoredSection] === "number";
      const cursorSetQuestions = hasSavedCursor ? restoredSets[restoredCursors[restoredExam][restoredSection] ?? 0]?.questions ?? [] : [];
      // 上次停留的那一套如果在之前就做完了，新的一天直接从下一套没做完的开始
      const cursorSetFinishedEarlier = cursorSetQuestions.length > 0 && cursorSetQuestions.every((item) => restoredAnsweredSet.has(item.id)) && !saved.sectionComplete && !saved.questionSessionFinished;
      const requestedSetIndex = requestedQuestion ? restoredSets.findIndex((set) => set.title === requestedQuestion.setTitle) : trial || !hasSavedCursor || cursorSetFinishedEarlier ? preferredPracticeSetIndex(restoredSets, restoredAnsweredSet) : -1;
      const restoredSetIndex = requestedSetIndex >= 0 ? requestedSetIndex : Math.min(Math.max(0, restoredCursors[restoredExam][restoredSection] ?? 0), Math.max(0, restoredSets.length - 1));
      if (questionBankRequired) restoredCursors[restoredExam][restoredSection] = restoredSetIndex;
      const restoredQuestions = restoredSets[restoredSetIndex]?.questions ?? [];
      const preferredQuestionIndex = hasPracticeEntry ? 0 : Math.min(Math.max(0, saved.questionIndex ?? 0), Math.max(0, restoredQuestions.length - 1));
      const restoredQuestionIndex = restoredQuestions.findIndex((item, index) => index >= preferredQuestionIndex && !restoredAnsweredSet.has(item.id));
      const firstUnansweredIndex = restoredQuestionIndex >= 0 ? restoredQuestionIndex : restoredQuestions.findIndex((item) => !restoredAnsweredSet.has(item.id));
      const activeSetExhausted = restoredQuestions.length > 0 && firstUnansweredIndex < 0;
      setExam(restoredExam);
      setPracticeSection(restoredSection);
      setPracticeSetCursors(restoredCursors);
      setQuestionIndex(!questionBankRequired ? saved.questionIndex ?? 0 : requestedQuestion ? Math.max(0, restoredQuestions.findIndex((item) => item.id === requestedQuestion.id)) : Math.max(0, firstUnansweredIndex));
      setSectionComplete(!questionBankRequired ? Boolean(saved.sectionComplete) : hasPracticeEntry ? !requestedQuestion && activeSetExhausted : Boolean(saved.sectionComplete || saved.questionSessionFinished || activeSetExhausted || ((saved.questionDone ?? 0) >= (saved.targets?.questions ?? 30) && (saved.questionDone ?? 0) > 0)));
      setTrialActive(trial);
      setTrialDone(0);
      if (requestedQuestionId && !requestedQuestion) setEntryError("这道题暂不在当前题库中，未替换成其他题目。你可以返回错题本查看原记录。");
      setQuestionDone(saved.questionDone ?? 0);
      setAnsweredQuestionIds(restoredAnsweredIds);
      setQuestionSessionFinished(hasPracticeEntry ? false : saved.questionSessionFinished ?? false);
      setWordDone(saved.wordDone ?? 0);
      setWordStats(saved.wordStats ?? { known: 0, again: 0 });
      setWordMode(savedWordMode === "random" ? "random" : "sequential");
      setLifetimeWordTotal(Object.values(savedActivityDetails).reduce((total, detail) => total + Number(detail.words || 0), 0));
      setWordSessionFinished(saved.wordSessionFinished ?? false);
      setWrongCount(saved.wrongCount ?? 0);
      setFavorites(localFavoriteRecords.map((item) => item.targetId));
      setFavoriteRecords(localFavoriteRecords);
      setWrongQuestionItems(savedWrongQuestions.filter((item) => item.questionId.startsWith("ai-")));
      setWrongWordItems(savedWrongWords);
      setActivity(savedActivity);
      setActivityDetails(savedActivityDetails);
      setShowGuide(localStorage.getItem("cettong-guide-complete") !== "1" && (saved.questionDone ?? 0) === 0);
      setSectionDone(saved.sectionDone ?? emptySectionCursors());
      setTargets(saved.targets ?? { questions:30, words:20 });
      setDraftTargets(saved.targets ?? { questions:30, words:20 });
      setWordCompleteOpen(Boolean(!requestedWordId && (saved.wordDone ?? 0) > 0 && (saved.wordDone ?? 0) >= (saved.targets?.words ?? 20) && !saved.wordSessionFinished));
      questionSubmittedRef.current = false; wordMarkedRef.current = false;
      questionStartedAt.current = Date.now(); wordStartedAt.current = Date.now();
      setCloudSyncError(false);
      setHydrated(true);
    });
    if (shouldSync) {
      const favoritesMigrationKey = studyStorageKey(storageScope, "favorites-cloud-migrated");
      const favoritesMigration = localFavoriteRecords.length && localStorage.getItem(favoritesMigrationKey) !== "1"
        ? Promise.all(localFavoriteRecords.map((record) => syncFetch("/api/favorites", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...record, active: true }),
        }).then((response) => response.ok).catch(() => false))).then((results) => {
          if (!cancelled && results.every(Boolean)) localStorage.setItem(favoritesMigrationKey, "1");
        })
        : Promise.resolve();
      syncTasks.push(favoritesMigration
        .then(() => Promise.all([
          syncFetch("/api/wrongbook").then((response) => response.ok ? response.json<{ items: WrongQuestionItem[]; words: WrongWordItem[] }>() : null),
          syncFetch("/api/favorites").then((response) => response.ok ? response.json<{ favorites: FavoriteRecord[] }>() : null),
        ]))
        .then(([wrongData, favoriteData]) => {
        if (!canRestore()) return;
        if (wrongData?.items) setWrongQuestionItems((current) => [...new Map([...current, ...wrongData.items].map((item: WrongQuestionItem) => [item.questionId, item])).values()]);
        if (wrongData?.words) setWrongWordItems((current) => [...new Map([...current, ...wrongData.words].map((item: WrongWordItem) => [item.wordId, item])).values()]);
        if (wrongData?.items) setWrongCount((current) => Math.max(current, wrongData.items.length));
        if (favoriteData?.favorites) {
          const remote = (favoriteData.favorites as Array<FavoriteRecord & { targetId: string; targetType: FavoriteKind }>).map((item) => ({ targetId: item.targetId, targetType: item.targetType, title: item.title || "已收藏内容", subtitle: item.subtitle || item.targetType, detail: item.detail || "打开收藏本查看" }));
          setFavoriteRecords((current) => [...new Map([...current, ...remote].map((item) => [`${item.targetType}:${item.targetId}`, item])).values()]);
          setFavorites((current) => [...new Set([...current, ...remote.map((item) => item.targetId)])]);
        }
        }));
    }
    if (shouldSync) syncTasks.push(syncFetch("/api/progress").then((response) => response.ok ? response.json<ProgressPayload>() : null).then((data) => {
      if (!canRestore()) return;
      if (data?.plan) {
        setQuestionDone(data.plan.questionDone);
        setWordDone(data.plan.wordDone);
        setWordStats({ known: data.plan.wordKnown ?? 0, again: data.plan.wordAgain ?? 0 });
        setWordSessionFinished(Boolean(data.plan.wordSessionFinished));
        setTargets({ questions: data.plan.questionTarget, words: data.plan.wordTarget });
        setDraftTargets({ questions: data.plan.questionTarget, words: data.plan.wordTarget });
        if (navigationVersionRef.current === navigationVersion && !hasPracticeEntry && data.plan.questionDone > 0 && data.plan.questionDone >= data.plan.questionTarget) setSectionComplete(true);
        if (navigationVersionRef.current === navigationVersion && !requestedWordId && data.plan.wordDone > 0 && data.plan.wordDone >= data.plan.wordTarget && !data.plan.wordSessionFinished) setWordCompleteOpen(true);
      }
      if (data?.planItems) {
        const restoredSections = emptySectionCursors();
        for (const item of data.planItems) if (item.sectionType in restoredSections) restoredSections[item.sectionType] = Math.max(0, Number(item.done) || 0);
        setSectionDone(restoredSections);
      }
      if (data?.dailyDetails && typeof data.dailyDetails === "object") {
        const details = data.dailyDetails as ActivityDetailsMap;
        setActivityDetails(details);
        setActivity(Object.fromEntries(Object.entries(details).map(([date, detail]) => [date, detail.questions + detail.words + detail.materials])));
      } else if (Array.isArray(data?.heatmap)) {
        setActivity(Object.fromEntries(data.heatmap.map((row: { date: string; amount: number }) => [row.date, Number(row.amount || 0)])));
      }
      if (data?.totals) setLifetimeWordTotal(Math.max(0, Number(data.totals.words || 0)));
      if (Array.isArray(data?.answeredIds) && data.answeredIds.length) {
        const remoteIds = data.answeredIds.filter((id): id is string => typeof id === "string");
        setAnsweredQuestionIds((current) => { const known = new Set(current); const added = remoteIds.filter((id) => !known.has(id)); return added.length ? [...current, ...added] : current; });
      }
    }));
    Promise.allSettled(syncTasks).then((results) => {
      window.clearTimeout(syncTimeout);
      if (!cancelled) {
        const failed = results.some((result) => result.status === "rejected");
        if (shouldSync && !failed && canRestore()) lastCloudSync.current = { scope: syncScope, time: Date.now() };
        syncPendingRef.current = false;
        setCloudSyncing(false);
        setCloudSyncError(failed);
      }
    });
    return () => { cancelled = true; window.clearTimeout(syncTimeout); syncController.abort(); wordFocusRequestRef.current?.abort(); };
  }, [today, authReady, storageScope, getPracticeSets, questionById, questionBank.length, questionBankRequired, view, routeEntry, signedIn]);

  useEffect(() => {
    if (!hydrated || syncPendingRef.current) return;
    const savedComplete = trialActive ? examQuestions.length > 0 && examQuestions.every((item) => answeredQuestionIdSet.has(item.id)) : sectionComplete;
    localStorage.setItem(studyStorageKey(storageScope, `daily-${today}`), JSON.stringify({ exam, practiceSection, practiceSetCursors, questionIndex, sectionComplete: savedComplete, questionDone, answeredQuestionIds, questionSessionFinished, wordDone, wordStats, wordSessionFinished, wrongCount, sectionDone, targets }));
    localStorage.setItem(studyStorageKey(storageScope, "practice-set-cursors"), JSON.stringify(practiceSetCursors));
    localStorage.setItem(studyStorageKey(storageScope, "answered-question-ids"), JSON.stringify(answeredQuestionIds));
    localStorage.setItem(studyStorageKey(storageScope, "favorites"), JSON.stringify(favorites));
    localStorage.setItem(studyStorageKey(storageScope, "favorite-records"), JSON.stringify(favoriteRecords));
    localStorage.setItem(studyStorageKey(storageScope, "wrong-questions"), JSON.stringify(wrongQuestionItems));
    localStorage.setItem(studyStorageKey(storageScope, "wrong-words"), JSON.stringify(wrongWordItems));
    localStorage.setItem(studyStorageKey(storageScope, "activity"), JSON.stringify(activity));
    localStorage.setItem(studyStorageKey(storageScope, "activity-details"), JSON.stringify(activityDetails));
    localStorage.setItem(studyStorageKey(storageScope, "word-mode"), wordMode);
  }, [today, exam, practiceSection, practiceSetCursors, questionIndex, sectionComplete, questionDone, answeredQuestionIds, questionSessionFinished, wordDone, wordStats, wordSessionFinished, wordMode, wrongCount, favorites, favoriteRecords, wrongQuestionItems, wrongWordItems, sectionDone, targets, activity, activityDetails, hydrated, storageScope, trialActive, examQuestions, answeredQuestionIdSet, cloudSyncing]);

  useEffect(() => {
    questionStartedAt.current = Date.now();
    questionSubmittedRef.current = false;
  }, [question.id]);
  useEffect(() => { wordStartedAt.current = Date.now(); wordMarkedRef.current = false; }, [word?.id]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") setReviewNow(Date.now()); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);

  useEffect(() => {
    const captureSelectedWord = () => {
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      const insideQuestion = selection?.anchorNode?.parentElement?.closest(".question-card");
      if (insideQuestion && /^[A-Za-z][A-Za-z'-]{1,30}$/.test(text)) setSelectedQuestionWord(text);
    };
    document.addEventListener("selectionchange", captureSelectedWord);
    return () => document.removeEventListener("selectionchange", captureSelectedWord);
  }, []);


  useEffect(() => {
    if (!hydrated) return;
    if (view !== "vocabulary") {
      queueMicrotask(() => setWordBankLoading(false));
      return;
    }
    const controller = new AbortController();
    wordPrefetchRef.current?.abort();
    wordPrefetchRef.current = null;
    wordPreviousRef.current?.abort();
    wordPreviousRef.current = null;
    let cursors: Record<string, number | undefined> = {};
    let savedToday: { wordDone?: number } = {};
    const wordCursorsKey = studyStorageKey(storageScope, "word-cursors");
    try { cursors = JSON.parse(localStorage.getItem(wordCursorsKey) ?? "{}"); } catch { localStorage.removeItem(wordCursorsKey); }
    try { savedToday = JSON.parse(localStorage.getItem(studyStorageKey(storageScope, `daily-${today}`)) ?? "{}"); } catch { /* daily state is repaired by the hydration effect */ }
    const cursorKey = wordModeCursorKey(exam, wordMode);
    const legacyCursor = wordMode === "sequential" ? cursors[exam] : undefined;
    const cursor = Math.max(0, Number(cursors[cursorKey] ?? legacyCursor ?? (wordMode === "sequential" && exam === "CET-4" ? savedToday.wordDone ?? 0 : 0)) || 0);
    queueMicrotask(() => { if (!controller.signal.aborted) { setWordBankLoading(true); setWordBatchLoading(false); setWordPreviousLoading(false); setWordBatchError(""); setWordBankError(""); setWordIndex(0); setWordBrowseIndex(null); setRevealedWordId(null); } });
    fetch(`/api/vocabulary/daily?exam=${exam}&mode=${wordMode}&limit=60&cursor=${cursor}`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("完整词库暂时不可用"); return response.json<WordBatchPayload>(); })
      .then((data) => {
        if (controller.signal.aborted) return;
        setWords(data.words ?? []);
        setWordBankExam(exam);
        setWordBankTotal(Number(data.bank?.total ?? 0));
        setWordStartCursor(Number(data.bank?.cursor ?? cursor));
        setWordNextCursor(Number(data.bank?.nextCursor ?? 0));
      })
      .catch((error) => { if (!controller.signal.aborted) setWordBankError(error instanceof Error ? error.message : "词库加载失败"); })
      .finally(() => { if (!controller.signal.aborted) setWordBankLoading(false); });
    return () => { controller.abort(); wordPrefetchRef.current?.abort(); wordPrefetchRef.current = null; wordPreviousRef.current?.abort(); wordPreviousRef.current = null; };
  }, [exam, today, wordBankReload, wordMode, view, hydrated, storageScope]);

  useEffect(() => {
    if (view !== "vocabulary" || focusedWord || wordBankLoading || wordPrefetchRef.current || wordBatchError || wordBankExam !== exam || !words.length || words.length - Math.max(wordIndex, displayedWordIndex) > 12 || words.length >= wordBankTotal) return;
    const controller = new AbortController();
    wordPrefetchRef.current = controller;
    queueMicrotask(() => { if (!controller.signal.aborted) setWordBatchLoading(true); });
    fetch(`/api/vocabulary/daily?exam=${exam}&mode=${wordMode}&limit=60&cursor=${wordNextCursor}`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("下一批单词暂时不可用"); return response.json<WordBatchPayload>(); })
      .then((data) => {
        if (controller.signal.aborted || wordPrefetchRef.current !== controller) return;
        const incoming = (data.words ?? []) as Word[];
        setWords((current) => {
          const ids = new Set(current.map((item) => item.id));
          return [...current, ...incoming.filter((item) => !ids.has(item.id))];
        });
        setWordNextCursor(Number(data.bank?.nextCursor ?? 0));
      })
      .catch((error) => { if (error?.name !== "AbortError") setWordBatchError("下一批单词暂时没有加载完成"); })
      .finally(() => { if (wordPrefetchRef.current === controller) { wordPrefetchRef.current = null; setWordBatchLoading(false); } });
    // Progress within the current bank must not abort an in-flight prefetch.
    // The first-batch effect owns cancellation when the bank/scope changes.
  }, [exam, wordBankExam, wordBankLoading, wordBatchError, wordIndex, displayedWordIndex, wordBankTotal, wordMode, wordNextCursor, words.length, view, focusedWord]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
    if (cancelled) return;
    const params = new URLSearchParams(window.location.search);
    const category = params.get("category");
    if (view === "review" || view === "favorites") {
      setCollectionCategory(category === "words" ? category : "questions");
    }
    if (view === "heatmap") {
      const date = params.get("date");
      if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) setSelectedActivityDate(date);
    }
    });
    return () => { cancelled = true; };
  }, [view, routeEntry]);

  useEffect(() => {
    if (view !== "vocabulary" || !hydrated) return;
    const wordId = new URLSearchParams(window.location.search).get("word");
    if (!wordId) return;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) loadFocusedWord(wordId); });
    return () => { cancelled = true; wordFocusRequestRef.current?.abort(); };
  }, [view, routeEntry, hydrated, storageScope, loadFocusedWord]);

  function toast(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2800);
  }

  function recordActivityDetail(delta: Partial<Omit<DailyActivity, "sections">> & { sections?: Partial<Record<PracticeSection, number>> }) {
    mutationVersionRef.current += 1;
    const amount = (delta.questions ?? 0) + (delta.words ?? 0) + (delta.materials ?? 0);
    if (amount) setActivity((current) => ({ ...current, [today]: (current[today] ?? 0) + amount }));
    setActivityDetails((current) => {
      const previous = current[today] ?? emptyDailyActivity();
      const sections = { ...previous.sections };
      for (const [key, value] of Object.entries(delta.sections ?? {})) {
        const section = key as PracticeSection;
        sections[section] = (sections[section] ?? 0) + Number(value || 0);
      }
      return {
        ...current,
        [today]: {
          questions: previous.questions + (delta.questions ?? 0),
          correct: previous.correct + (delta.correct ?? 0),
          wrong: previous.wrong + (delta.wrong ?? 0),
          selfChecked: (previous.selfChecked ?? 0) + (delta.selfChecked ?? 0),
          words: previous.words + (delta.words ?? 0),
          known: previous.known + (delta.known ?? 0),
          again: previous.again + (delta.again ?? 0),
          materials: previous.materials + (delta.materials ?? 0),
          durationSeconds: previous.durationSeconds + (delta.durationSeconds ?? 0),
          sections,
        },
      };
    });
  }

  function finishGuide(scroll = true) {
    localStorage.setItem("cettong-guide-complete", "1");
    setShowGuide(false);
    if (scroll) window.setTimeout(() => document.querySelector(".question-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  function resetWechatAuthState() {
    setWechatStage("code");
    setWechatCode("");
    setWechatSetupToken("");
    setRegistrationForm({ username: "", password: "", confirmPassword: "" });
    setRecoveryForm({ newPassword: "", confirmPassword: "" });
    setRecoveredIdentifier("");
    setAuthAgreement(false);
    setShowPassword(false);
    setAuthError("");
  }

  function closeAuthDialog() {
    setAuthOpen(false);
    resetWechatAuthState();
  }

  function switchWechatFlow(flow: "login" | "recover") {
    setWechatFlow(flow);
    resetWechatAuthState();
  }

  function openAccount() {
    if (auth.current) { setAccountOpen(true); return; }
    setAuthMethod("password");
    setWechatFlow("login");
    resetWechatAuthState();
    setAuthOpen(true);
  }

  function openRegistrationAuth() {
    setAuthMethod("wechat");
    setWechatFlow("login");
    resetWechatAuthState();
    setAuthOpen(true);
  }

  async function submitAccountAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (authSubmitting) return;

    if (authMethod === "wechat" && wechatStage === "setup") {
      if (!wechatSetupToken) { setAuthError(`设置凭证已失效，请重新获取${PLATFORM_ACCOUNT.loginCommand}`); return; }
      if (!registrationForm.username.trim()) { setAuthError("请输入用户名"); return; }
      if (registrationForm.password !== registrationForm.confirmPassword) { setAuthError("两次输入的密码不一致"); return; }
      if (!authAgreement) { setAuthError("请先阅读并同意用户协议与隐私政策"); return; }
    } else if (authMethod === "wechat") {
      if (wechatStage === "recovered") { closeAuthDialog(); return; }
      if (wechatCode.length !== 6) { setAuthError("请输入公众号发送的 6 位验证码"); return; }
      if (wechatFlow === "recover" && recoveryForm.newPassword !== recoveryForm.confirmPassword) {
        setAuthError("两次输入的新密码不一致");
        return;
      }
    }

    setAuthSubmitting(true);
    setAuthError("");
    try {
      const endpoint = authMethod === "password"
        ? "/api/auth/login"
        : wechatStage === "setup"
          ? "/api/auth/wechat/setup"
          : "/api/auth/wechat";
      const requestBody = authMethod === "password"
        ? authForm
        : wechatStage === "setup"
          ? { setupToken: wechatSetupToken, username: registrationForm.username, password: registrationForm.password, acceptedTerms: authAgreement }
          : { code: wechatCode, intent: wechatFlow === "recover" ? "recover" : "login", newPassword: wechatFlow === "recover" ? recoveryForm.newPassword : undefined };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const data = await response.json<AccountActionPayload>();
      if (!response.ok) {
        if (typeof data.setupToken === "string") setWechatSetupToken(data.setupToken);
        throw new Error(data.error || "账号操作失败，请稍后重试");
      }

      if (data.requiresSetup && typeof data.setupToken === "string") {
        setWechatSetupToken(data.setupToken);
        setWechatStage("setup");
        setWechatCode("");
        toast(data.existingAccount ? `${PLATFORM_ACCOUNT.shortName}身份验证成功，请为原账号设置用户名和密码` : `${PLATFORM_ACCOUNT.shortName}身份验证成功，请设置用户名和密码`);
        return;
      }

      setHydrated(false);
      setAuth((current) => ({ ...current, current: data.current }));
      if (wechatFlow === "recover" && data.recovered) {
        setRecoveredIdentifier(String(data.accountIdentifier || data.current?.username || data.current?.user?.displayName || ""));
        setWechatStage("recovered");
        setWechatCode("");
        return;
      }
      closeAuthDialog();
      toast(data.created ? `${PLATFORM_ACCOUNT.name}注册成功，以后可直接用用户名和密码登录` : "登录成功，欢迎回来");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "账号操作失败，请稍后重试");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function logoutAccount() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setHydrated(false);
    [
      `daily-${today}`,
      "favorites",
      "favorite-records",
      "wrong-questions",
      "wrong-words",
      "activity",
      "activity-details",
      "word-cursors",
      "word-mode",
      "word-history",
    ].forEach((name) => localStorage.removeItem(studyStorageKey("guest", name)));
    setActivity({});
    setActivityDetails({});
    setQuestionDone(0);
    setWordDone(0);
    setWordStats({ known: 0, again: 0 });
    setLifetimeWordTotal(0);
    setAccountOpen(false);
    setAuth((current) => ({ ...current, current: null }));
    toast("已经安全退出账号");
    window.setTimeout(() => window.location.reload(), 250);
  }

  function openPasswordChange() {
    setAccountOpen(false);
    setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setPasswordError("");
    setPasswordOpen(true);
  }

  async function submitPasswordChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordSubmitting) return;
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("两次输入的新密码不一致");
      return;
    }
    setPasswordSubmitting(true);
    setPasswordError("");
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword }),
      });
      const data = await response.json<{ error?: string }>();
      if (!response.ok) throw new Error(data.error || "密码修改失败，请稍后重试");
      setHydrated(false);
      setPasswordOpen(false);
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setAuth((current) => ({ ...current, current: null }));
      toast("密码已修改，其他设备已退出，请使用新密码重新登录");
      window.setTimeout(() => window.location.reload(), 900);
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : "密码修改失败，请稍后重试");
    } finally {
      setPasswordSubmitting(false);
    }
  }

  function openAccountDeletion() {
    setAccountOpen(false);
    setAccountDeleteForm({ password: "", verificationCode: "", confirmation: "" });
    setAccountDeleteError("");
    setAccountDeleteOpen(true);
  }

  async function submitAccountDeletion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (accountDeleteSubmitting || accountDeleteForm.confirmation !== "注销账号") return;
    setAccountDeleteSubmitting(true);
    setAccountDeleteError("");
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(accountDeleteForm),
      });
      const data = await response.json<{ error?: string }>();
      if (!response.ok) throw new Error(data.error || "账号注销失败，请稍后重试");
      setHydrated(false);
      [
        `daily-${today}`,
        "favorites",
        "favorite-records",
        "wrong-questions",
        "wrong-words",
        "activity",
        "activity-details",
        "word-cursors",
        "word-mode",
        "word-history",
        "guide-CET-4",
        "guide-CET-6",
      ].forEach((name) => localStorage.removeItem(studyStorageKey(storageScope, name)));
      setAccountDeleteOpen(false);
      setAccountDeleteForm({ password: "", verificationCode: "", confirmation: "" });
      setAuth((current) => ({ ...current, current: null }));
      setActivity({});
      setActivityDetails({});
      setLifetimeWordTotal(0);
      toast("账号及学习数据已永久注销");
      window.setTimeout(() => window.location.reload(), 900);
    } catch (error) {
      setAccountDeleteError(error instanceof Error ? error.message : "账号注销失败，请稍后重试");
    } finally {
      setAccountDeleteSubmitting(false);
    }
  }

  function openWechatBinding() {
    setAccountOpen(false);
    setWechatBindCode("");
    setWechatBindError("");
    setWechatBindOpen(true);
  }

  async function submitWechatBinding(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (wechatBindSubmitting) return;
    if (wechatBindCode.length !== 6) { setWechatBindError("请输入公众号发送的 6 位验证码"); return; }
    setWechatBindSubmitting(true);
    setWechatBindError("");
    try {
      const response = await fetch("/api/auth/wechat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: wechatBindCode, intent: "bind" }),
      });
      const data = await response.json<AccountActionPayload>();
      if (!response.ok) throw new Error(data.error || "公众号绑定失败，请稍后重试");
      setAuth((current) => ({ ...current, current: data.current }));
      setWechatBindOpen(false);
      toast(`${PLATFORM_ACCOUNT.name}已绑定公众号，以后可以安全登录和找回账号`);
    } catch (error) {
      setWechatBindError(error instanceof Error ? error.message : "公众号绑定失败，请稍后重试");
    } finally {
      setWechatBindSubmitting(false);
    }
  }

  function changeExam(nextExam: Exam) {
    if (view === "learn" && !hydrated) pendingGuideExam.current = nextExam;
    navigationVersionRef.current += 1;
    closeFocusedWord();
    setTrialActive(false); setEntryError(""); questionSubmittedRef.current = false;
    setExam(nextExam);
    setQuestionIndex(0);
    setSectionComplete(false);
    setQuestionSessionFinished(false);
    setSelected(null);
    setWrittenAnswer("");
    setRevealed(false);
  }

  function changePracticeSection(nextSection: PracticeSection) {
    navigationVersionRef.current += 1;
    setEntryError(""); questionSubmittedRef.current = false;
    const sets = getPracticeSets(exam, nextSection);
    const savedIndex = practiceSetCursors[exam][nextSection];
    const savedSetOpen = typeof savedIndex === "number" && sets[savedIndex]?.questions.some((item) => !answeredQuestionIdSet.has(item.id));
    const setIndex = savedSetOpen ? savedIndex : preferredPracticeSetIndex(sets, answeredQuestionIdSet);
    if (setIndex < 0) {
      toast(`「${practiceSections.find((item) => item.key === nextSection)?.label}」的原创题已经全部完成`);
      return;
    }
    const nextQuestionIndex = sets[setIndex].questions.findIndex((item) => !answeredQuestionIdSet.has(item.id));
    setPracticeSetCursors((value) => ({ ...value, [exam]: { ...value[exam], [nextSection]: setIndex } }));
    setPracticeSection(nextSection);
    setQuestionIndex(Math.max(0, nextQuestionIndex));
    setSectionComplete(false);
    setQuestionSessionFinished(false);
    setSelected(null);
    setWrittenAnswer("");
    setRevealed(false);
  }

  async function submitAnswer() {
    const selfCheck = question.answerMode === "self-check";
    if ((!selfCheck && !selected) || (selfCheck && writtenAnswer.trim().length < 8) || revealed || questionSubmittedRef.current || !hydrated || syncPendingRef.current || entryError) return;
    questionSubmittedRef.current = true;
    const isCorrect = gradeAnswer(question.answerMode, selfCheck ? writtenAnswer : selected ?? "", question.answer);
    const durationSeconds = Math.max(1, Math.min(3600, Math.round((Date.now() - questionStartedAt.current) / 1000)));
    setRevealed(true);
    // 手机上题卡固定一屏高：提交后把解析滚到可见位置
    if (window.matchMedia("(max-width: 720px)").matches) window.setTimeout(() => document.querySelector(".answer-column .explanation, .question-body .explanation")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 80);
    setQuestionDone((value) => value + 1);
    if (trialActive) setTrialDone((value) => value + 1);
    setAnsweredQuestionIds((ids) => ids.includes(question.id) ? ids : [...ids, question.id]);
    recordActivityDetail({ questions: 1, correct: isCorrect === true ? 1 : 0, wrong: isCorrect === false ? 1 : 0, selfChecked: isCorrect === null ? 1 : 0, durationSeconds, sections: { [question.sectionKey]: 1 } });
    if (showGuide) finishGuide(false);
    setSectionDone((value) => ({ ...value, [question.sectionKey]: value[question.sectionKey] + 1 }));
    if (isCorrect !== null) {
      if (!isCorrect) setWrongCount((value) => value + 1);
      setWrongQuestionItems((items) => {
        const existing = items.find((item) => item.questionId === question.id);
        if (isCorrect && !existing) return items;
        const saved: WrongQuestionItem = { questionId: question.id, stem: question.stem, answer: question.answer, explanation: question.explanation, setTitle: question.setTitle, exam: question.exam, wrongCount: (existing?.wrongCount ?? 0) + (isCorrect ? 0 : 1), correctStreak: isCorrect ? (existing?.correctStreak ?? 0) + 1 : 0, nextReviewAt: Date.now() + (isCorrect ? 7 : 1) * 86_400_000 };
        return [...items.filter((item) => item.questionId !== question.id), saved];
      });
    }
    if (auth.current) {
      try {
        const optionContent = selfCheck ? undefined : question.options.find((option) => option.label === selected)?.content;
        const response = await fetch("/api/practice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questionId: question.id, answer: selfCheck ? writtenAnswer : selected, optionContent, selfChecked: selfCheck, durationSeconds }) });
        if (!response.ok) throw new Error(response.status === 404 ? "本次作答仅保存在此设备：服务器题库尚未更新，请联系维护者。" : "本次作答仅保存在此设备，未同步到账户。");
      } catch (error) { toast(error instanceof Error && error.message.startsWith("本次作答") ? error.message : "本次作答仅保存在此设备，未同步到账户。请检查网络。"); }
    }
  }

  function nextQuestion() {
    questionSubmittedRef.current = false;
    if (trialActive) {
      if (trialDone >= 3) { setSectionComplete(true); setSelected(null); setWrittenAnswer(""); setRevealed(false); return; }
      if (isLastQuestion) { startNextPracticeSet(); return; }
      setQuestionIndex((value) => value + 1);
      setSelected(null); setWrittenAnswer(""); setRevealed(false);
      return;
    }
    if (questionDone >= targets.questions) {
      if (!isLastQuestion) setQuestionIndex((value) => value + 1);
      setSectionComplete(true);
      setSelected(null); setWrittenAnswer(""); setRevealed(false);
      return;
    }
    if (isLastQuestion) {
      setSectionComplete(true);
      setSelected(null); setWrittenAnswer(""); setRevealed(false);
      return;
    }
    setQuestionIndex((value) => value + 1);
    setSelected(null); setWrittenAnswer(""); setRevealed(false);
  }

  function switchPracticeSet(nextSection: PracticeSection, nextSetIndex: number) {
    questionSubmittedRef.current = false;
    setPracticeSetCursors((value) => ({
      ...value,
      [exam]: { ...value[exam], [nextSection]: nextSetIndex },
    }));
    setPracticeSection(nextSection);
    const firstUnanswered = getPracticeSets(exam, nextSection)[nextSetIndex]?.questions.findIndex((item) => !answeredQuestionIdSet.has(item.id)) ?? 0;
    setQuestionIndex(Math.max(0, firstUnanswered));
    setSectionComplete(false);
    setQuestionSessionFinished(false);
    setSelected(null); setWrittenAnswer(""); setRevealed(false);
    window.setTimeout(() => document.querySelector(".question-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  function nextSetIndexFor(nextSection: PracticeSection) {
    const sets = getPracticeSets(exam, nextSection);
    if (!sets.length) return null;
    const currentIndex = Math.min(practiceSetCursors[exam][nextSection] ?? 0, sets.length - 1);
    const startIndex = nextSection === practiceSection ? currentIndex + 1 : currentIndex;
    const forwardIndex = sets.findIndex((set, index) => index >= startIndex && set.questions.some((item) => !answeredQuestionIdSet.has(item.id)));
    if (forwardIndex >= 0) return forwardIndex;
    const firstUnanswered = sets.findIndex((set) => set.questions.some((item) => !answeredQuestionIdSet.has(item.id)));
    return firstUnanswered >= 0 ? firstUnanswered : null;
  }

  function continueWithSection(nextSection: PracticeSection) {
    const nextIndex = nextSetIndexFor(nextSection);
    if (nextIndex === null) {
      toast(`「${practiceSections.find((item) => item.key === nextSection)?.label}」暂时没有未做过的原创题`);
      return false;
    }
    const nextTitle = getPracticeSets(exam, nextSection)[nextIndex]?.title;
    switchPracticeSet(nextSection, nextIndex);
    if (nextTitle) toast(`已切换到新题：${nextTitle}`);
    return true;
  }

  function startNextPracticeSet() {
    if (!nextPracticeSet) {
      const nextSection = recommendedSections[0]?.key;
      if (!nextSection) {
        setQuestionSessionFinished(true);
        setSectionComplete(true);
        toast(`本批 ${answeredQuestionIds.length} 道原创题已全部完成，新题入库后会自动补充`);
        return;
      }
      continueWithSection(nextSection);
      toast(`本专项题目已完成，已换到「${practiceSections.find((item) => item.key === nextSection)?.label}」原创题`);
      return;
    }
    switchPracticeSet(practiceSection, nextPracticeSetIndex);
    toast(`已进入下一组原创题：${displayPracticeText(nextPracticeSet.title)}`);
  }

  function stopAiListening() {
    listeningSequenceRef.current += 1;
    listeningAudioRef.current?.pause();
    setListeningLoading(false);
    setListeningPlaying(false);
  }

  async function playAiListening() {
    if (!question.transcript || !activeListeningKey) {
      toast("这道题暂时没有可播放的听力原文");
      return;
    }
    if (listeningPlaying || listeningLoading) {
      stopAiListening();
      return;
    }
    if (listeningAudioUrl && listeningAudioRef.current) {
      const sequence = ++listeningSequenceRef.current;
      try {
        await listeningAudioRef.current.play();
        if (listeningSequenceRef.current !== sequence) return;
        setListeningPlaying(true);
      } catch {
        if (listeningSequenceRef.current !== sequence) return;
        toast("请点击下方播放器开始播放听力");
      }
      return;
    }
    const sequence = listeningSequenceRef.current + 1;
    listeningSequenceRef.current = sequence;
    setListeningLoading(true);
    try {
      const cacheKey = activeListeningKey;
      let url = listeningAudioUrlsRef.current.get(cacheKey);
      if (!url) {
        const response = await fetch("/api/audio/speech", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ questionId: question.id }),
        });
        if (!response.ok) throw new Error(response.status === 503 ? "TTS_NOT_CONFIGURED" : "TTS_FAILED");
        const audioBlob = await response.blob();
        if (listeningSequenceRef.current !== sequence) return;
        url = URL.createObjectURL(audioBlob);
        listeningAudioUrlsRef.current.set(cacheKey, url);
      }
      if (listeningSequenceRef.current !== sequence) return;
      setListeningAudio({ key: cacheKey, url });
      setListeningLoading(false);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const audio = listeningAudioRef.current;
        if (!audio || listeningSequenceRef.current !== sequence) return;
        audio.play().then(() => {
          if (listeningSequenceRef.current === sequence) setListeningPlaying(true);
        }).catch(() => {
          if (listeningSequenceRef.current !== sequence) return;
          toast("听力已准备好，请点击下方播放器开始播放");
        });
      }));
    } catch (error) {
      if (listeningSequenceRef.current !== sequence) return;
      setListeningLoading(false);
      setListeningPlaying(false);
      toast(error instanceof Error && error.message === "TTS_NOT_CONFIGURED" ? "听力服务正在启动，请稍后再试" : "听力暂时生成失败，请稍后重试");
    }
  }

  function nudgeHorizontal(scroller: HTMLDivElement | null, direction: -1 | 1) {
    if (!scroller) return;
    scroller.scrollBy({ left: direction * Math.max(220, Math.round(scroller.clientWidth * 0.82)), behavior: "smooth" });
  }

  function openCollection(book: "wrong" | "favorites", category: "questions" | "words" = "questions") {
    const targetView = book === "wrong" ? "review" : "favorites";
    if (view !== targetView) {
      router.push(`/${targetView}?category=${category}`);
      return;
    }
    setCollectionBook(book);
    setCollectionCategory(category);
    window.setTimeout(() => document.querySelector("#review")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  function openSavedQuestion(questionId: string) {
    if (view !== "practice") {
      router.push(`/practice?question=${encodeURIComponent(questionId)}`);
      return;
    }
    const savedQuestion = questionById(questionId);
    if (!savedQuestion) { toast("这道题的完整内容正在同步，可先查看答案解析"); return; }
    const sets = getPracticeSets(savedQuestion.exam, savedQuestion.sectionKey);
    const setIndex = Math.max(0, sets.findIndex((set) => set.title === savedQuestion.setTitle));
    const itemIndex = Math.max(0, sets[setIndex]?.questions.findIndex((item) => item.id === savedQuestion.id) ?? 0);
    setExam(savedQuestion.exam);
    setPracticeSection(savedQuestion.sectionKey);
    setPracticeSetCursors((value) => ({ ...value, [savedQuestion.exam]: { ...value[savedQuestion.exam], [savedQuestion.sectionKey]: setIndex } }));
    setQuestionIndex(itemIndex);
    setSectionComplete(false);
    setQuestionSessionFinished(false);
    setSelected(null); setWrittenAnswer(""); setRevealed(false);
    window.setTimeout(() => document.querySelector(".question-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
  }

  function reviewSavedWord(savedWord: WrongWordItem | FavoriteRecord) {
    const wordId = "wordId" in savedWord ? savedWord.wordId : savedWord.targetId;
    const savedExam = wordExam(wordId) ?? ("exam" in savedWord ? savedWord.exam : exam);
    if (view !== "vocabulary") {
      router.push(`/vocabulary?word=${encodeURIComponent(wordId)}&exam=${encodeURIComponent(savedExam)}`);
      return;
    }
    loadFocusedWord(wordId);
    window.setTimeout(() => document.querySelector("#vocabulary")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
  }


  function closeFocusedWord() {
    wordFocusRequestRef.current?.abort();
    setFocusedWord(null); setWordBrowseIndex(null); setWordFocusError(""); setWordFocusLoading(false); setRevealedWordId(null);
    wordMarkedRef.current = false;
    const url = new URL(window.location.href);
    url.searchParams.delete("word");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  async function browseDailyWord(direction: -1 | 1) {
    if (!hydrated || wordSubmitting || wordBankLoading || wordPreviousLoading || wordBankExam !== exam || focusedWord) return;
    const next = browseWordIndex(displayedWordIndex, direction, words.length);
    if (next === null) {
      if (direction !== -1 || wordStartCursor <= 0) return;
      const controller = new AbortController();
      wordPreviousRef.current = controller;
      setWordPreviousLoading(true);
      const cursor = Math.max(0, wordStartCursor - 60);
      try {
        const response = await fetch(`/api/vocabulary/daily?exam=${exam}&mode=${wordMode}&limit=${wordStartCursor - cursor}&cursor=${cursor}`, { signal: controller.signal });
        if (!response.ok) throw new Error("前面的单词暂时无法加载，请再试一次");
        const data = await response.json<WordBatchPayload>();
        if (controller.signal.aborted || wordPreviousRef.current !== controller) return;
        const ids = new Set(words.map((item) => item.id));
        const previous = data.words.filter((item) => !ids.has(item.id));
        setWordStartCursor(cursor);
        if (previous.length) {
          setWords((current) => [...previous, ...current.filter((item) => !previous.some((prior) => prior.id === item.id))]);
          setWordIndex((current) => current + previous.length);
          setWordBrowseIndex(previous.length - 1);
          setRevealedWordId(null);
        }
      } catch (error) { if (!controller.signal.aborted) toast(error instanceof Error ? error.message : "前面的单词加载失败，请重试"); }
      finally { if (wordPreviousRef.current === controller) { wordPreviousRef.current = null; setWordPreviousLoading(false); } }
      return;
    }
    setWordBrowseIndex(next);
    setRevealedWordId(null);
    window.speechSynthesis?.cancel();
  }

  function playServerWordAudio(text: string) {
    wordAudioRef.current?.pause();
    const audio = new Audio(`/api/audio/word?w=${encodeURIComponent(text.trim().toLowerCase())}`);
    wordAudioRef.current = audio;
    audio.play().catch(() => toast("单词朗读暂时不可用，请稍后再试"));
  }

  function speakWord() {
    if (!word) return;
    const text = word.word;
    const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    // 微信 / QQ 等内置浏览器通常没有系统语音，直接用服务器生成的发音
    const hasEnglishVoice = synth ? synth.getVoices().length === 0 || synth.getVoices().some((voice) => voice.lang.toLowerCase().startsWith("en")) : false;
    if (!synth || !hasEnglishVoice) { playServerWordAudio(text); return; }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US"; utterance.rate = 0.85;
    let started = false;
    utterance.onstart = () => { started = true; };
    utterance.onerror = () => { if (!started) playServerWordAudio(text); };
    synth.speak(utterance);
    // 部分浏览器 speak() 静默失败：1.2 秒内没开始就换成服务器发音
    window.setTimeout(() => { if (!started && !synth.speaking) { synth.cancel(); playServerWordAudio(text); } }, 1200);
  }

  function extendQuestionSession() {
    if (!hydrated || syncPendingRef.current) { toast("正在同步学习档案，请稍候"); return; }
    mutationVersionRef.current += 1;
    const nextSection = recommendedSections[0]?.key;
    if (questionIndex >= examQuestions.length - 1 && !nextPracticeSet && !nextSection) {
      setQuestionSessionFinished(true);
      setSectionComplete(true);
      toast(`本批 ${answeredQuestionIds.length} 道原创题已全部完成，不会自动重复旧题`);
      return;
    }
    const nextTarget = Math.min(200, Math.max(targets.questions, questionDone) + 5);
    setTargets((value) => ({ ...value, questions: nextTarget }));
    setDraftTargets((value) => ({ ...value, questions: nextTarget }));
    setQuestionSessionFinished(false);
    if (questionIndex < examQuestions.length - 1) {
      setSectionComplete(false);
      setSelected(null); setWrittenAnswer(""); setRevealed(false);
      window.setTimeout(() => document.querySelector(".question-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
      toast(`已加练 5 题，从本套下一题继续；今日新目标 ${nextTarget} 题`);
      return;
    }
    if (nextPracticeSet) {
      switchPracticeSet(practiceSection, nextPracticeSetIndex);
      toast(`已加练 5 题，已换到「${displayPracticeText(nextPracticeSet.title)}」；今日新目标 ${nextTarget} 题`);
      return;
    }
    if (!nextSection) return;
    continueWithSection(nextSection);
    toast(`已加练 5 题，并换到「${practiceSections.find((item) => item.key === nextSection)?.label}」原创题；今日新目标 ${nextTarget} 题`);
  }

  function finishQuestionSession() {
    if (!hydrated || syncPendingRef.current) { toast("正在同步学习档案，请稍候"); return; }
    mutationVersionRef.current += 1;
    setQuestionSessionFinished(true);
    setSectionComplete(true);
    toast(`今日刷题完成：共完成 ${questionDone} 题`);
  }

  async function saveStudyPlan() {
    if (!hydrated || syncPendingRef.current) { toast("正在同步学习档案，请稍候再保存"); return; }
    mutationVersionRef.current += 1;
    const next = { questions: Math.max(5, Math.min(200, draftTargets.questions)), words: Math.max(5, Math.min(200, draftTargets.words)) };
    setTargets(next);
    if (next.words > wordDone) setWordSessionFinished(false);
    if (wordDone > 0 && wordDone >= next.words) setWordCompleteOpen(true);
    if (auth.current) {
      await fetch("/api/settings/study", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ exam, questionTarget: next.questions, wordTarget: next.words }) }).catch(() => undefined);
    }
    setPlanOpen(false);
    toast(`计划已更新：每天 ${next.questions} 题、${next.words} 词`);
  }

  async function markWord(result: "again" | "known") {
    if (!word || !hydrated || syncPendingRef.current || wordBrowseIndex !== null || !wordMeaningVisible || wordSubmitting || wordMarkedRef.current || (!focusedWord && (wordSessionFinished || wordCompleteOpen || wordBankLoading || wordBankExam !== exam))) return;
    wordMarkedRef.current = true;
    setWordSubmitting(true);
    try {
      const historyKey = studyStorageKey(storageScope, "word-history");
      const localHistory = readLocalWordHistory(localStorage.getItem(historyKey), localStorage.getItem(studyStorageKey(storageScope, "wrong-words")));
      localStorage.setItem(historyKey, JSON.stringify(recordStudiedWord(localHistory, word, exam, result, Date.now())));
    } catch { toast("本机存储空间不足，无法保存这次单词明细"); }
    const nextDone = wordDone + 1;
    setWordDone(nextDone);
    setLifetimeWordTotal((value) => value + 1);
    setWordStats((value) => ({ known: value.known + (result === "known" ? 1 : 0), again: value.again + (result === "again" ? 1 : 0) }));
    const durationSeconds = Math.max(1, Math.min(900, Math.round((Date.now() - wordStartedAt.current) / 1000)));
    recordActivityDetail({ words: 1, known: result === "known" ? 1 : 0, again: result === "again" ? 1 : 0, durationSeconds });
      setWrongWordItems((items) => {
        const existing = items.find((item) => item.wordId === word.id);
        if (result === "known" && !existing) return items;
        const saved: WrongWordItem = { wordId: word.id, word: word.word, phonetic: word.phonetic, meaning: word.meaning, exam: word.exam ?? exam, wrongCount: (existing?.wrongCount ?? 0) + (result === "again" ? 1 : 0), mastery: result === "known" ? Math.min(100, (existing?.mastery ?? 0) + 25) : Math.max(0, (existing?.mastery ?? 0) - 10), nextReviewAt: Date.now() + (result === "known" ? 3 : 1) * 86_400_000 };
        return [...items.filter((item) => item.wordId !== word.id), saved];
      });
    if (!focusedWord) {
      setWordIndex((value) => value + 1);
      try {
      const wordCursorsKey = studyStorageKey(storageScope, "word-cursors");
      const cursors = JSON.parse(localStorage.getItem(wordCursorsKey) ?? "{}") as Record<string, number | undefined>;
      const cursorKey = wordModeCursorKey(exam, wordMode);
      const legacyCursor = wordMode === "sequential" ? cursors[exam] : undefined;
      const currentCursor = Number(cursors[cursorKey] ?? legacyCursor) || 0;
      cursors[cursorKey] = wordBankTotal ? (currentCursor + 1) % wordBankTotal : currentCursor + 1;
      localStorage.setItem(wordCursorsKey, JSON.stringify(cursors));
      } catch { localStorage.removeItem(studyStorageKey(storageScope, "word-cursors")); }
      if (nextDone >= targets.words) setWordCompleteOpen(true);
    } else {
      closeFocusedWord();
      toast("本次复习已记录，日常背词位置保持不变");
    }
    setRevealedWordId(null);
    if (auth.current) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch("/api/vocabulary/daily", { method: "POST", signal: controller.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ wordId: word.id, result, durationSeconds }) });
        if (!response.ok) throw new Error("同步失败");
      } catch { toast("本次云端同步失败，可在已背单词中查看本机记录"); }
      finally { window.clearTimeout(timeout); }
    }
    window.setTimeout(() => setWordSubmitting(false), 260);
  }

  function changeWordMode(nextMode: WordMode) {
    if (nextMode === wordMode || wordSubmitting) return;
    closeFocusedWord();
    setWordMode(nextMode);
    setWords([]);
    setWordIndex(0);
    setWordBatchError("");
    toast(nextMode === "random" ? "已切换为随机背，词库顺序已打散" : "已切换为顺序背，将沿上次位置继续");
  }

  async function extendWordSession() {
    if (!hydrated || syncPendingRef.current) { toast("正在同步学习档案，请稍候"); return; }
    mutationVersionRef.current += 1;
    const nextTarget = Math.min(200, targets.words + 10);
    if (nextTarget === targets.words) { toast("今日背词量已达到 200 词上限"); return; }
    setTargets((value) => ({ ...value, words: nextTarget }));
    setDraftTargets((value) => ({ ...value, words: nextTarget }));
    setWordSessionFinished(false);
    setWordCompleteOpen(false);
    if (auth.current) {
      fetch("/api/vocabulary/daily", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "increase", amount: 10 }) }).catch(() => undefined);
    }
    toast(`已加练 10 个，今日新目标 ${nextTarget} 词`);
  }

  async function finishWordSession() {
    if (!hydrated || syncPendingRef.current) { toast("正在同步学习档案，请稍候"); return; }
    mutationVersionRef.current += 1;
    setWordSessionFinished(true);
    setWordCompleteOpen(false);
    if (auth.current) {
      fetch("/api/vocabulary/daily", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "finish" }) }).catch(() => undefined);
    }
    toast(`今日背词完成：记住 ${wordStats.known} 个，还不熟 ${wordStats.again} 个`);
  }

  async function toggleFavorite(id: string, targetType: FavoriteKind, override?: FavoriteRecord) {
    if (!hydrated || syncPendingRef.current) { toast("正在同步学习档案，请稍候再收藏"); return; }
    mutationVersionRef.current += 1;
    const active = !favorites.includes(id);
    const savedQuestion = targetType === "question" ? questionById(id) : null;
    const savedWord = targetType === "word" ? (focusedWord?.id === id ? focusedWord : words.find((item) => item.id === id)) : null;
    const record: FavoriteRecord = override ?? (savedQuestion
      ? { targetId: id, targetType, title: savedQuestion.stem, subtitle: savedQuestion.setTitle, detail: savedQuestion.explanation }
      : savedWord
        ? { targetId: id, targetType, title: savedWord.word, subtitle: savedWord.phonetic, detail: savedWord.meaning }
        : { targetId: id, targetType, title: id, subtitle: "", detail: "" });
    setFavorites((items) => active ? [...items, id] : items.filter((item) => item !== id));
    setFavoriteRecords((items) => {
      if (!active) return items.filter((item) => !(item.targetId === id && item.targetType === targetType));
      return [...items.filter((item) => !(item.targetId === id && item.targetType === targetType)), record];
    });
    if (auth.current) await fetch("/api/favorites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetId: id, targetType, active, title: record.title, subtitle: record.subtitle, detail: record.detail }) }).catch(() => undefined);
    toast(active ? targetType === "word" ? (auth.current ? "已加入收藏本并同步" : "已加入收藏本 · 单词") : auth.current ? "已加入收藏本并同步" : "已收藏在本机，登录后可跨设备同步" : "已取消收藏");
  }

  function favoriteSelectedQuestionWord() {
    if (!selectedQuestionWord) { toast("请先在题干、选项或原文中长按选中一个英文单词"); return; }
    const normalized = selectedQuestionWord.toLowerCase();
    const id = `selected-word:${exam}:${normalized}`;
    toggleFavorite(id, "word", { targetId: id, targetType: "word", title: selectedQuestionWord, subtitle: `选自 ${displayPracticeText(question.setTitle)}`, detail: `刷题时从「${question.section}」中收藏，建议结合原句复习。` });
  }

  function openAppreciation() {
    appreciationDialogRef.current?.showModal();
    if (view === "home") trackHomepageEvent("support_click");
  }

  async function copyQQGroup() {
    try {
      await navigator.clipboard.writeText("730715477");
      toast("QQ群号 730715477 已复制，打开 QQ 搜索群号即可申请加入");
      return true;
    } catch {
      toast("请长按或手动复制群号 730715477，在 QQ 中搜索加入");
      return false;
    }
  }

  function startMixedPractice() {
    const nextSection = practiceSections[crypto.getRandomValues(new Uint32Array(1))[0] % practiceSections.length].key;
    if (view !== "practice") {
      router.push(`/practice?section=${nextSection}`);
      return;
    }
    changePracticeSection(nextSection);
    toast("已进入随机混合训练，完成一题后继续切换题型");
    window.setTimeout(() => document.querySelector(".question-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  function practiceWeakestSection() {
    const weakest = practiceSections.reduce((current, item) => sectionDone[item.key] < sectionDone[current.key] ? item : current, practiceSections[0]);
    if (view !== "practice") {
      router.push(`/practice?section=${weakest.key}`);
      return;
    }
    changePracticeSection(weakest.key);
    toast(`已切换到当前练习最少的「${weakest.label}」`);
    window.setTimeout(() => document.querySelector(".question-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  const summaryData = useMemo(() => {
    const keys = Array.from({ length: summaryRange }, (_, index) => previousDateKey(today, summaryRange - 1 - index));
    const total = emptyDailyActivity();
    let activeDays = 0;
    for (const key of keys) {
      const detail = activityDetails[key];
      if (!detail) continue;
      if (detail.questions + detail.words + detail.materials > 0) activeDays += 1;
      total.questions += detail.questions;
      total.correct += detail.correct;
      total.wrong += detail.wrong;
      total.words += detail.words;
      total.known += detail.known;
      total.again += detail.again;
      total.materials += detail.materials;
      total.durationSeconds += detail.durationSeconds;
      for (const section of practiceSections) total.sections[section.key] = (total.sections[section.key] ?? 0) + (detail.sections[section.key] ?? 0);
    }
    const judged = total.correct + total.wrong;
    const accuracy = judged ? Math.round(total.correct / judged * 100) : 0;
    const sectionValues = practiceSections.map((section) => ({ ...section, value: total.sections[section.key] ?? 0 }));
    const maxSection = Math.max(1, ...sectionValues.map((section) => section.value));
    const weakest = [...sectionValues].sort((left, right) => left.value - right.value)[0];
    const strongest = [...sectionValues].sort((left, right) => right.value - left.value)[0];
    const trend = keys.map((key) => ({ key, value: (activityDetails[key]?.questions ?? 0) + (activityDetails[key]?.words ?? 0) }));
    const maxTrend = Math.max(1, ...trend.map((item) => item.value));
    return { keys, total, activeDays, accuracy, judged, sectionValues, maxSection, weakest, strongest, trend, maxTrend };
  }, [activityDetails, summaryRange, today]);

  const heatmapWeeks = useMemo(() => {
    if (view !== "heatmap") return [];
    const heatmap = Array.from({ length: 365 }, (_, index) => {
      const key = previousDateKey(today, 364 - index);
      const amount = activity[key] ?? 0;
      const level = amount >= 40 ? 4 : amount >= 20 ? 3 : amount >= 8 ? 2 : amount > 0 ? 1 : 0;
      return { key, level, amount };
    });
    const firstDate = new Date(`${heatmap[0].key}T00:00:00Z`);
    const mondayOffset = (firstDate.getUTCDay() + 6) % 7;
    const slots: Array<(typeof heatmap)[number] | null> = [
      ...Array.from({ length: mondayOffset }, () => null),
      ...heatmap,
    ];
    while (slots.length % 7) slots.push(null);
    return Array.from({ length: slots.length / 7 }, (_, weekIndex) => slots.slice(weekIndex * 7, weekIndex * 7 + 7));
  }, [view, today, activity]);
  useEffect(() => {
    if (!mobileLiteMode) return;
    const frame = window.requestAnimationFrame(() => {
      const scroller = heatmapScrollRef.current;
      if (scroller) scroller.scrollLeft = scroller.scrollWidth;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileLiteMode, heatmapWeeks.length]);
  const streakDays = useMemo(() => {
    let streak = 0;
    while (streak < 365 && activity[previousDateKey(today, streak)] > 0) streak += 1;
    return streak;
  }, [today, activity]);
  const totalActivity = Object.values(activity).reduce((sum, amount) => sum + amount, 0);
  const selectedActivity = activityDetails[selectedActivityDate] ?? emptyDailyActivity();
  const selectedJudged = selectedActivity.correct + selectedActivity.wrong;
  const selectedTopSection = [...practiceSections]
    .sort((left, right) => (selectedActivity.sections[right.key] ?? 0) - (selectedActivity.sections[left.key] ?? 0))[0];
  const questionPercent = trialActive ? Math.min(100, Math.round(trialDone / 3 * 100)) : Math.min(100, Math.round(questionDone / targets.questions * 100));
  const questionGoalReached = questionDone >= targets.questions;
  const currentSectionMeta = practiceSections.find((item) => item.key === practiceSection) ?? practiceSections[0];
  const wordMastery = wordDone ? Math.round(wordStats.known / wordDone * 100) : 0;
  const dueQuestionItems = useMemo(() => dueReviews(wrongQuestionItems, reviewNow), [wrongQuestionItems, reviewNow]);
  const dueWordItems = useMemo(() => dueReviews(wrongWordItems, reviewNow), [wrongWordItems, reviewNow]);
  const reviewTotal = dueQuestionItems.length + dueWordItems.length;
  const visibleReviewQuestions = reviewFilter === "due" ? dueQuestionItems : wrongQuestionItems.slice().sort((a, b) => reviewTime(a.nextReviewAt) - reviewTime(b.nextReviewAt));
  const visibleReviewWords = reviewFilter === "due" ? dueWordItems : wrongWordItems.slice().sort((a, b) => reviewTime(a.nextReviewAt) - reviewTime(b.nextReviewAt));
  const favoriteQuestionRecords = favoriteRecords.filter((item) => item.targetType === "question");
  const favoriteWordRecords = favoriteRecords.filter((item) => item.targetType === "word");

  const passageParagraphs = question.context?.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean) ?? [];


  return (
    <div className="site-shell premium-shell">
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      <aside className="side-rail">
        <a className="brand" href="/"><span>通</span><b>CET通</b><small>STUDY</small></a>
        <nav>
          <a className={view === "home" ? "active" : ""} href="/"><i>⌂</i>学习首页</a>
          <a className={view === "practice" ? "active" : ""} href="/practice"><i>⌁</i>每日刷题</a>
          <a className={view === "vocabulary" ? "active" : ""} href="/vocabulary"><i>Aa</i>单词计划</a>
          <a className={view === "learn" ? "active" : ""} aria-current={view === "learn" ? "page" : undefined} href="/learn"><i aria-hidden="true">▤</i>备考指南</a>
          <a className={view === "review" ? "active" : ""} href="/review"><i>↺</i>错题复习<em>{reviewTotal}</em></a>
          <a className={view === "summary" ? "active" : ""} href="/summary"><i>◎</i>刷题总结</a>
          <a className={view === "favorites" ? "active" : ""} href="/favorites"><i>♡</i>我的收藏<em>{favorites.length}</em></a>
          <a className={view === "heatmap" ? "active" : ""} href="/heatmap"><i>▦</i>自律热力图</a>
          <a className={view === "message-wall" ? "active" : ""} aria-current={view === "message-wall" ? "page" : undefined} href="/message-wall"><i aria-hidden="true">▧</i>留言墙</a>
          <a className={view === "me" ? "active" : ""} href="/me"><i>◎</i>我的</a>
        </nav>
        <div className="rail-community">
          {packActive ? <a className="rail-support" href={examPackUrl} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">↗</span><b>考前速通包</b><strong aria-hidden="true">→</strong></a> : <button className="rail-support" type="button" aria-haspopup="dialog" aria-controls="wechat-appreciation-dialog" onClick={openAppreciation}><span aria-hidden="true">♡</span><b>赞赏 CET通</b><strong aria-hidden="true">↗</strong></button>}
        </div>
      </aside>

      <header className="topbar">
        <div className="mobile-brand"><span>通</span><b>CET通</b></div>
        <div className="exam-switch" role="group" aria-label="考试级别与口语练习">
          <button className={exam === "CET-4" ? "active" : ""} aria-pressed={exam === "CET-4"} onClick={() => changeExam("CET-4")}><strong>四级</strong><small>CET-4</small></button>
          <button className={exam === "CET-6" ? "active" : ""} aria-pressed={exam === "CET-6"} onClick={() => changeExam("CET-6")}><strong>六级</strong><small>CET-6</small></button>
          <a className="exam-speaking-link" href={exam === "CET-6" ? "/speaking?exam=CET-6" : "/speaking"}><strong>口语</strong><span aria-hidden="true">↗</span></a>
        </div>
        <div className="top-actions">
          {packActive ? <a className="mobile-member-cta" href={examPackUrl} target="_blank" rel="noopener noreferrer">考前速通包 ↗</a> : <button className="mobile-member-cta" type="button" aria-haspopup="dialog" aria-controls="wechat-appreciation-dialog" onClick={openAppreciation}><span aria-hidden="true">♡</span>支持我们</button>}
          <button className={`account ${auth.current ? "member" : ""}`} onClick={openAccount}>
            <span>{auth.current?.user.displayName?.slice(0, 1) || "登"}</span><p><b>{auth.current?.user.displayName || "注册 / 登录"}</b><small>{auth.current ? PLATFORM_ACCOUNT.name : "保存你的学习档案"}</small></p>
          </button>
          <a className="github-source-link" href="https://github.com/whoamiARC/cettong2.0" target="_blank" rel="noopener noreferrer" aria-label="在 GitHub 查看 CET通 源码（新标签页）" title="GitHub 源码">
            <img src="/github-mark.svg" alt="" width={18} height={18} />
          </a>
        </div>
      </header>

      <main id="main-content" className={`page-view page-view-${view}`}>
        {cloudSyncing ? <div className="study-sync-status" role="status">正在同步学习档案，完成后即可继续作答与收藏。</div> : cloudSyncError ? <div className="study-sync-status" role="status">云端暂时未同步，当前显示本机记录。<button onClick={() => window.location.reload()}>重新同步</button></div> : null}
        {view === "me" ? <MyLearning onCopyGroup={copyQQGroup} ready={authReady} name={auth.current?.user.displayName} onAccount={openAccount} /> : null}
        {view === "home" ? <StudyHome exam={exam} ready={hydrated && authReady && !cloudSyncing} name={auth.current?.user.displayName} date={today} questions={questionDone} words={wordDone} targets={targets} activity={activity} dueQuestions={dueQuestionItems.length} dueWords={dueWordItems.length} activeLearners={learnerCounts.activeLearners} registeredLearners={learnerCounts.registeredUsers} lastCountAt={learnerCounts.stale ? learnerCounts.measuredAt : undefined} activeWindowMinutes={learnerCounts.windowMinutes} onPlan={() => { setDraftTargets(targets); setPlanOpen(true); }} onRegister={openRegistrationAuth} onOpenAppreciation={openAppreciation} packUrl={reviewNow >= examPackStart || packActive ? examPackUrl : undefined} /> : null}
        {view === "message-wall" ? <MessageWall key={wallViewerId ?? "guest"} userId={wallViewerId ?? undefined} authReady={authReady} initialPage={wallFirstPage} initialRead={wallRead} onRegister={openRegistrationAuth} /> : null}
        {view === "learn" ? <ExamGuide onQuizAnswer={() => { if (!hydrated) pendingGuideExam.current = exam; }} storageKey={studyStorageKey(storageScope, "guide-" + exam)} day={today} exam={exam} onExamChange={changeExam} /> : null}
        {view === "practice" ? <>
        {trialActive ? <section className="trial-intro"><div><span className="study-kicker">A SMALL START</span><h1>3 道题，开始你的学习节奏。</h1><p>阅读试练 · 提交即看解析 · 不修改长期学习目标</p></div><span className="trial-progress">{trialDone}<small> / 3 题</small></span></section> : null}
        {entryError ? <section className="entry-error" role="alert"><p>{entryError}</p><a href="/review">返回错题本</a><a href="/practice">继续日常练习</a></section> : null}
        {!trialActive ? <header className="practice-heading" id="today">
          <div><p className="study-kicker">{exam} / PRACTICE STUDIO</p><h1>专项练习</h1><p>本站原创 · 按四六级题型编写</p></div>
          <div className="practice-status"><span>今日已完成 <b>{questionDone}</b> / {targets.questions} 题</span><button onClick={() => changePracticeSection(practiceSection)}>练仿真原创 ↗</button><button onClick={() => { setDraftTargets(targets); setPlanOpen(true); }}>调整计划</button></div>
        </header> : null}

        {!trialActive ? <section className="section-switch" aria-label="刷题题型">
          {practiceSections.map((item, index) => <button key={item.key} className={practiceSection === item.key ? "active" : ""} aria-pressed={practiceSection === item.key} onClick={() => changePracticeSection(item.key)}><span className="section-index" aria-hidden="true">0{index + 1}</span><span><b>{item.label}</b><small>{item.hint}</small></span></button>)}
        </section> : null}

        {!trialActive && practiceSets.length > 1 ? <section className="set-picker" aria-label="选择套题">
          <label><span>当前套题</span><select value={activePracticeSetIndex} onChange={(event) => switchPracticeSet(practiceSection, Number(event.target.value))}>
            {practiceSets.map((set, index) => <option key={set.title} value={index}>{`第 ${index + 1} 套 · ${displayPracticeText(set.title)}${set.questions.every((item) => answeredQuestionIdSet.has(item.id)) ? " ✓" : ""}`}</option>)}
          </select></label>
          <small>共 {practiceSets.length} 套，可任选一套开始；进度会自动记住</small>
        </section> : null}

        <section className="practice-layout">
          <article className={`question-card ${sectionComplete ? "question-card-complete" : ""}`} aria-label={`${question.section}刷题卡片`}>
            {entryError ? <div className="word-state"><b>未打开其他题目</b><p>请通过上方入口返回学习。</p></div> : trialActive && trialDone >= 3 && sectionComplete ? <section className="trial-complete">
              <span className="complete-mark">✓</span><p className="study-kicker">FIRST STEP, DONE</p><h2>3 道题，你已经开始了。</h2><p>本次练习已计入今天的进度。不用一次学很多，下一次继续就好。</p>
              <div><a className="study-button study-button-lime" href="/vocabulary">接着背几个单词 <span aria-hidden="true">→</span></a><a className="study-button" href="/">回到学习首页</a></div>
              {!auth.current ? <button className="study-text-button" onClick={openRegistrationAuth}>免费注册，保存学习档案 →</button> : null}
            </section> : sectionComplete ? <section className="question-complete-view">
              <span className="complete-mark">✓</span>
              <small>{questionSessionFinished ? "TODAY FINISHED" : questionGoalReached ? "DAILY TARGET REACHED" : "SECTION COMPLETED"}</small>
              <h2>{questionSessionFinished ? "今天的刷题已经完成" : questionGoalReached ? `今日 ${targets.questions} 题已达标` : `「${currentSectionMeta.label}」本组已完成`}</h2>
              <p>{questionSessionFinished ? `进度已经统计完成。继续加练会从${nextPracticeSet ? `下一组「${displayPracticeText(nextPracticeSet.title)}」` : "其他专项的原创题"}开始，不会跳到 PDF，也不会回到刚做过的第一题。` : questionGoalReached ? "今天的计划已经完成。你可以 Finish 收工；加量时会从尚未作答的下一题或下一组原创题继续。" : `本组 ${examQuestions.length} 题已经全部完成。${nextPracticeSet ? `下一组是「${displayPracticeText(nextPracticeSet.title)}」，题目与本组不同。` : `本专项题目已完成，接下来建议换练「${recommendedSections[0]?.label}」。`}`}</p>
              <div className="question-complete-stats"><span><b>{examQuestions.length}</b><small>本组题数</small></span><span><b>{questionDone}</b><small>今日已刷</small></span><span><b>{Math.max(0, targets.questions - questionDone)}</b><small>距目标还差</small></span></div>
              <div className="next-training-title"><span>接下来还能练什么</span><small>系统只会安排尚未完成的原创新题</small></div>
              <div className="next-training-grid">{recommendedSections.slice(0, 3).map((item, index) => { const targetSets = getPracticeSets(exam, item.key); const targetIndex = nextSetIndexFor(item.key); const targetTitle = targetIndex === null ? undefined : targetSets[targetIndex]?.title; return <button key={item.key} onClick={() => continueWithSection(item.key)}><i>{item.icon}</i><span><small>{index === 0 ? "智能推荐 · 新题" : "继续拓展 · 新题"}</small><b>{item.label}</b><em>{targetTitle ? displayPracticeText(targetTitle) : item.hint} · 今日 {sectionDone[item.key]} 题</em></span><strong>→</strong></button>; })}</div>
              <div className="question-complete-actions">{questionSessionFinished ? (nextPracticeSet || recommendedSections.length ? <button className="primary-complete" onClick={extendQuestionSession}>再加练 5 题 · 换原创题 →</button> : <span className="practice-pool-finished">本批原创题已完成 · 新题入库前不会重复</span>) : questionGoalReached ? <><button className="primary-complete" onClick={finishQuestionSession}>Finish · 完成今日刷题</button><button onClick={extendQuestionSession}>再加练 5 题 · 不重复</button></> : <>{nextPracticeSet ? <button className="primary-complete" onClick={startNextPracticeSet}>下一组原创新题 →</button> : recommendedSections[0] ? <button className="primary-complete" onClick={() => continueWithSection(recommendedSections[0].key)}>换个推荐题型 →</button> : null}<button onClick={finishQuestionSession}>今天先到这里</button></>}</div>
            </section> : <>
            <div className="question-head"><div><span>本组第 {questionIndex + 1} / {examQuestions.length} 题</span><b>{displayPracticeText(question.setTitle)}</b></div><div className="question-tools"><button onClick={() => toggleFavorite(question.id, "question")}>{favorites.includes(question.id) ? "♥ 已收藏" : "♡ 收藏"}</button><span>原创题</span></div></div>
            <div className="question-body">
              <div className="question-progress" aria-label={`今日刷题进度 ${questionPercent}%`}><span style={{ width: `${questionPercent}%` }} /></div>
              <p className="question-number">QUESTION {String(questionIndex + 1).padStart(2, "0")}</p>
              {question.directions ? <div className="question-directions"><b>作答说明</b><span>{displayPracticeText(question.directions)}</span></div> : null}
              <div className={`select-word-bar ${selectedQuestionWord ? "has-selection" : ""}`}><span>{selectedQuestionWord ? `已选中 “${selectedQuestionWord}”` : "双击题目中的英文单词可收藏"}</span>{selectedQuestionWord ? <button onClick={favoriteSelectedQuestionWord}>♡ 收藏这个词</button> : null}</div>
              <div className={`practice-workspace ${question.context && ["reading", "matching", "cloze"].includes(question.sectionKey) ? "has-passage" : ""} ${passageExpanded ? "passage-expanded" : ""}`}>
              <div className="reading-column">
              {question.context && passageOpen && ["reading", "matching", "cloze"].includes(question.sectionKey) ? <button type="button" className="passage-size-toggle" aria-pressed={passageExpanded} onClick={() => setPassageExpanded((value) => !value)}>{passageExpanded ? "缩小原文 ↙" : "放大原文 ↗"}</button> : null}
              {question.sectionKey === "listening" && question.transcript ? <div className={`listening-player ai-listening-player ${listeningAudioUrl ? "audio-ready" : ""}`}><div className="ai-listening-copy"><span><i aria-hidden="true">♪</i>每日原创听力</span></div><div className="listening-player-actions"><button type="button" className={listeningPlaying ? "playing" : ""} onClick={playAiListening}><i aria-hidden="true">{listeningLoading ? "…" : listeningPlaying ? "■" : "▶"}</i><span>{listeningLoading ? "正在准备听力" : listeningPlaying ? "停止播放" : listeningAudioUrl ? "继续播放" : "播放听力"}</span></button></div>{listeningAudioUrl ? <div className="mobile-listening-audio"><span>听力已准备好</span><audio ref={attachListeningAudio} controls preload="metadata" src={listeningAudioUrl} onPlay={() => setListeningPlaying(true)} onPause={() => setListeningPlaying(false)} onEnded={() => setListeningPlaying(false)} onError={() => { setListeningPlaying(false); toast("音频加载失败，请刷新后重试"); }}>你的浏览器暂不支持音频播放。</audio></div> : null}</div> : null}
              {question.context ? <details className={`passage-panel ${question.sectionKey === "matching" ? "matching-passage" : ""}`} open={passageOpen} onToggle={(event) => setPassageOpen(event.currentTarget.open)}><summary><div><span>阅读材料</span><b>{question.sectionKey === "matching" ? "段落匹配" : question.sectionKey === "cloze" ? "选词填空" : question.sectionKey === "translation" ? "待译原文" : "仔细阅读"}</b></div><small>{passageOpen ? "阅读后选择最佳答案" : "点击展开完整原文"}</small><i>{passageOpen ? "收起" : "展开"}</i></summary><div className="passage-scroll">{passageParagraphs.map((paragraph, index) => { const match = paragraph.match(/^([A-Z])\)\s*([\s\S]*)$/); return match ? <p className="passage-paragraph" key={`${match[1]}-${index}`}><b>{match[1]}</b><span>{match[2]}</span></p> : index === 0 && question.sectionKey === "matching" ? <h3 key={paragraph}>{paragraph}</h3> : <p key={`${index}-${paragraph.slice(0, 20)}`}>{paragraph}</p>; })}</div><footer><span>{question.sectionKey === "matching" ? "建议先读题干，再按关键词定位段落" : "仔细阅读原文，答案可从文中推断"}</span><button onClick={(event) => { event.preventDefault(); document.querySelector(`#question-stem-${question.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>去做题 ↓</button></footer></details> : null}
              {question.transcript ? <details className="transcript-panel"><summary><span>查看听力原文</span><small>建议完成作答后再展开</small></summary><p>{question.transcript}</p></details> : null}
              </div>
              <div className="answer-column">
              <h2 id={`question-stem-${question.id}`}>{questionBank.length ? question.stem : questionBankError || question.stem}</h2>
              {question.answerMode === "self-check" ? <div className="writing-answer"><div><span>你的作答</span><small>{writtenAnswer.trim() ? writtenAnswer.trim().split(/\s+/).length : 0} 词</small></div><textarea value={writtenAnswer} disabled={revealed} onChange={(event) => setWrittenAnswer(event.target.value)} placeholder={question.sectionKey === "translation" ? "在这里输入你的英文译文……" : "在这里完成作文……"} /></div> : <div className={`options ${question.options.length > 8 ? "dense" : ""}`}>
                {question.options.map((option) => {
                  const state = revealed ? option.label === question.answer ? "correct" : selected === option.label ? "wrong" : "" : selected === option.label ? "selected" : "";
                  return <button key={option.label} className={state} aria-pressed={selected === option.label} onClick={() => !revealed && setSelected(option.label)}><b>{option.label}</b><span>{option.content}</span>{revealed && option.label === question.answer ? <i>✓</i> : null}</button>;
                })}
              </div>}
              {revealed ? <div className={`explanation ${question.answerMode === "self-check" || selected === question.answer ? "right" : "needs-work"}`}><div><b>{question.answerMode === "self-check" ? "已完成作答 · 对照自评" : selected === question.answer ? "回答正确" : `正确答案 ${question.answer}`}</b><span>{question.answerMode === "self-check" || selected === question.answer ? "+1 今日进度" : "已自动加入错题复习队列"}</span></div><p>{question.explanation}</p>{question.answerMode === "self-check" && question.answer !== "完成自评" ? <section className="reference-answer"><h3>参考作答</h3><p>{question.answer}</p><small>此为参考表达，不是唯一答案；请按内容、结构与语言准确性自评。</small></section> : null}</div> : null}
              </div>
              </div>
            </div>
            <div className="question-footer"><span>{question.answerMode === "self-check" ? "完成作答后对照参考要点自评" : `选择一个答案后提交 · 今日还差 ${Math.max(0, targets.questions - questionDone)} 题`}</span>{revealed ? <button className="primary" onClick={nextQuestion}>{isLastQuestion ? "完成本组" : questionDone >= targets.questions ? "查看今日结果" : "下一题"} <i>→</i></button> : <button className="primary" disabled={question.answerMode === "self-check" ? writtenAnswer.trim().length < 8 : !selected} onClick={submitAnswer}>{question.answerMode === "self-check" ? "完成并查看参考" : "提交答案"}</button>}</div>
            </>}
          </article>

        </section>
        <section className="learn-inline-guide" aria-labelledby="practice-guide-title"><h2 id="practice-guide-title">先看一题完整讲解，再继续刷题</h2><p>仔细阅读的正确答案要能回到原文定位。本站用一篇自编短文示范如何找因果线索、检查否定词，并逐项排除干扰选项；无需注册即可阅读。</p><a href="/learn/reading">阅读原创例题与解析 →</a></section>
        </> : null}

        {view === "vocabulary" ?
        <section className="vocabulary-section" id="vocabulary">
          <div className="section-head vocabulary-head"><div><span>DAILY VOCABULARY · 今日背词</span><h2>今日背词计划</h2><p>选择顺序背或随机背；背过的词随时回看，不怕学完就忘。</p></div><div className="vocabulary-head-stats"><span><b>{wordBankTotal ? wordBankTotal.toLocaleString() : "—"}</b><small>词库总量</small></span><span><b>{lifetimeWordTotal.toLocaleString()}</b><small>累计学习次数</small></span><span><b>{wordDone}</b><small>今日学习次数</small></span><span><b>{wordMastery}%</b><small>今日自评熟悉率</small></span></div></div>
          <WordHistory key={storageScope} signedIn={signedIn} storageKey={studyStorageKey(storageScope, "word-history")} legacyKey={studyStorageKey(storageScope, "wrong-words")} disabled={!authReady || !hydrated || cloudSyncing || wordSubmitting} />
          <div className="vocabulary-layout">
            <article className={`word-card word-card-featured${wordBrowseIndex !== null ? " word-card-browsing" : ""}`} data-learning-mode={wordBrowseIndex !== null ? "browse" : "study"}>
              <div className="card-title"><div><span>{wordBrowseIndex !== null ? "BROWSE ONLY · 仅浏览" : focusedWord ? "FOCUSED REVIEW" : wordSessionFinished ? "DAILY FINISH" : `${exam} · COMPLETE WORD BANK`}</span><h3>{wordBrowseIndex !== null ? "浏览单词 · 不计进度" : focusedWord ? "复习这个词" : wordSessionFinished ? "今日背词已完成" : "当前单词"}</h3></div><div className="word-card-actions">{word ? <button className={favorites.includes(word.id) ? "active" : ""} onClick={() => toggleFavorite(word.id, "word")}>{favorites.includes(word.id) ? "♥ 已收藏" : "♡ 收藏单词"}</button> : null}<b>{Math.min(wordDone, targets.words)}/{targets.words}</b></div></div>
              <div className="word-mode-toolbar"><div><span>{wordBrowseIndex !== null ? "浏览顺序" : "背诵顺序"}</span><small>{wordBrowseIndex !== null ? "当前仅浏览；退出浏览后才会记录学习。" : wordMode === "random" ? "词库已打散，每个词仍会正常记录" : "按词库顺序学习，切换后继续上次位置"}</small></div><div role="group" aria-label="选择单词背诵顺序"><button className={wordMode === "sequential" ? "active" : ""} aria-pressed={wordMode === "sequential"} onClick={() => changeWordMode("sequential")}><i>→</i>顺序背</button><button className={wordMode === "random" ? "active" : ""} aria-pressed={wordMode === "random"} onClick={() => changeWordMode("random")}><i>⌘</i>随机背</button></div></div>
              {wordBrowseIndex !== null ? <WordBrowseNotice finished={wordSessionFinished} onResume={closeFocusedWord} /> : null}
              {wordFocusLoading ? <div className="word-state" role="status"><span className="word-loader" /><b>正在定位你要复习的单词</b></div>
                : wordFocusError ? <div className="word-state"><b>{wordFocusError}</b><a href="/favorites?category=words">查看收藏记录</a><button onClick={closeFocusedWord}>返回日常背词</button></div>
                : !focusedWord && wordBrowseIndex === null && wordSessionFinished ? <div className="word-finished"><span>✓</span><h2>今天的 {wordDone} 个词，收工</h2><p>记住 <b>{wordStats.known}</b> 个 · 还不熟 <b>{wordStats.again}</b> 个 · 自评熟悉率 <b>{wordMastery}%</b></p><small>学习结果已记录；自评不等于考试能力评估。</small><button onClick={extendWordSession} disabled={targets.words >= 200}>再加练 10 个</button></div>
                : !focusedWord && wordBankLoading ? <div className="word-state" role="status"><span className="word-loader" /><b>正在打开 {exam === "CET-4" ? "四级" : "六级"}词库</b><small>接着上次位置继续</small></div>
                : !word && wordBatchLoading ? <div className="word-state" role="status"><span className="word-loader" /><b>正在准备下一批单词</b></div>
                : !focusedWord && (wordBankError || !word) ? <div className="word-state"><b>{wordBankError || wordBatchError || "本轮词库已完成"}</b><small>当前学习进度不会丢失</small><button onClick={() => setWordBankReload((value) => value + 1)}>重新加载词库</button></div>
                : word ? <div className="word-stage word-recall">
                  <small>{wordBrowseIndex !== null ? "浏览模式 · 不计入已背，不改变学习进度" : focusedWord ? "定向复习 · 不改变日常背词位置" : `${exam === "CET-4" ? "四级" : "六级"}大纲词汇 · ${wordMode === "random" ? "随机顺序" : "顺序学习"} · 共 ${wordBankTotal.toLocaleString()} 词`}</small>
                  <h2>{word.word}</h2><p>{word.phonetic} <button aria-label={`朗读 ${word.word}`} onClick={speakWord}>▷</button></p>
                  <div className="word-recall-meaning" aria-live="polite">{wordMeaningVisible ? <strong>{word.meaning}</strong> : <span>先在心里回忆一下，这个词是什么意思？</span>}</div>
                  {wordMeaningVisible ? wordBrowseIndex !== null ? <button className="word-reveal-button" onClick={() => setRevealedWordId(null)}>隐藏释义</button> : <div className="word-rating-actions"><button disabled={wordSubmitting || cloudSyncing} onClick={() => markWord("again")}>还不熟 · 稍后复习</button><button disabled={wordSubmitting || cloudSyncing} onClick={() => markWord("known")}>记住了 →</button></div> : <button className="word-reveal-button" onClick={() => setRevealedWordId(word.id)}>查看释义 <span aria-hidden="true">↓</span></button>}
                  <footer><span>{wordBrowseIndex !== null ? "浏览中 · 学习进度未变" : focusedWord ? "复习巩固" : `今日第 ${wordDone + 1} 个`}</span><span>{wordBatchLoading ? "下一批准备中…" : `累计学习 ${lifetimeWordTotal.toLocaleString()} 次`}</span></footer>
                  {wordBrowseIndex !== null ? <WordResumeButton finished={wordSessionFinished} onResume={closeFocusedWord} /> : focusedWord ? <button className="word-return" onClick={closeFocusedWord}>返回日常背词</button> : null}
                </div> : null}
              {!focusedWord && !wordFocusLoading && !wordFocusError ? <nav className="word-browse-controls" aria-label="切换单词，仅浏览不计入背词进度"><button type="button" disabled={wordSubmitting || wordBankLoading || wordPreviousLoading || (displayedWordIndex <= 0 && wordStartCursor <= 0) || !hydrated} onClick={() => browseDailyWord(-1)}><span>← 上一个</span><small>仅浏览</small></button><p className="word-browse-controls-note">{wordPreviousLoading ? "正在读取前面的单词…" : wordBatchLoading ? "正在准备后续单词…" : wordBrowseIndex !== null ? "浏览不会计入学习，点击上方按钮继续背词" : "点击前后切换会进入浏览模式，不计入已背"}</p><button type="button" disabled={wordSubmitting || wordBankLoading || wordPreviousLoading || displayedWordIndex >= words.length - 1 || !hydrated} onClick={() => browseDailyWord(1)}><span>下一个 →</span><small>仅浏览</small></button>{wordBatchError ? <button type="button" onClick={() => setWordBatchError("")}>重试加载后续单词</button> : null}</nav> : null}
            </article>
            <aside className="vocabulary-overview"><header><span>复习入口</span><b>{wrongWordItems.length + favoriteWordRecords.length}<small> 个词</small></b></header><p className="vocabulary-overview-copy">背完当前词后，从这里回看不熟词和重点收藏。</p><div className="vocabulary-book-links"><button onClick={() => openCollection("wrong", "words")}><i>↺</i><span><b>打开错词本</b><small>{wrongWordItems.length} 个词等待复习</small></span><strong>→</strong></button><button onClick={() => openCollection("favorites", "words")}><i>♥</i><span><b>收藏单词</b><small>{favoriteWordRecords.length} 个重点词</small></span><strong>→</strong></button></div>{wrongWordItems.length ? <div className="recent-wrong-words"><span>最近错词</span>{wrongWordItems.slice(-3).reverse().map((item) => <button key={item.wordId} onClick={() => reviewSavedWord(item)}><b>{item.word}</b><small>{item.meaning}</small></button>)}</div> : <p className="word-book-empty">点击“还不熟”后，单词会自动出现在这里。</p>}</aside>
          </div>
        </section>
        : null}

        {view === "vocabulary" ? <section className="learn-inline-guide" aria-labelledby="vocabulary-guide-title"><h2 id="vocabulary-guide-title">背词不只是记中文释义</h2><p>同一个中文意思可能对应不同的英文搭配。先在句子中回忆词义，再用 maintain、retain、sustain 的原创例句检查自己的理解。</p><a href="/learn/vocabulary">看词义辨析与复习方法 →</a></section> : null}

        {view === "practice" ?
        <section className="insights">
          <article><span className="insight-index">01</span><div><small>SMART REVIEW</small><h3>待复习错题</h3><p>{reviewTotal ? `当前有 ${reviewTotal} 项题目或词汇待复习，已经按类型整理。` : "暂时没有错题，可以继续完成一组新题。"}</p><button onClick={() => reviewTotal ? openCollection("wrong", wrongQuestionItems.length ? "questions" : "words") : startMixedPractice()}>{reviewTotal ? "打开错题本" : "开始一组新题"} <span>→</span></button></div></article>
          <article><span className="insight-index">02</span><div><small>MIXED PRACTICE</small><h3>混合题型训练</h3><p>随机练习六大题型，检查每种题型的掌握情况。</p><button onClick={startMixedPractice}>开始混合训练 <span>→</span></button></div></article>
          <article><span className="insight-index">03</span><div><small>WEAKNESS MAP</small><h3>薄弱题型练习</h3><p>建议优先练习「{summaryData.weakest.label}」，让各题型的练习量更均衡。</p><button onClick={practiceWeakestSection}>练习薄弱题型 <span>→</span></button></div></article>
        </section>
        : null}

        {view === "review" || view === "favorites" ?
        <section className="collections-section" id="review">
          <div className="collections-head"><div><span>MY STUDY BOOKS · 学习本</span><h2>{collectionBook === "wrong" ? "错题本" : "收藏本"}</h2><p>{collectionBook === "wrong" ? "查看答错的题目和不熟悉的单词。" : "查看你收藏的题目和单词。"}</p></div><div className="collection-book-switch"><button className={collectionBook === "wrong" ? "active" : ""} onClick={() => openCollection("wrong", collectionCategory)}><span>↺</span><b>错题本</b><small>{reviewTotal} 项</small></button><button className={collectionBook === "favorites" ? "active" : ""} onClick={() => openCollection("favorites", collectionCategory)}><span>♥</span><b>收藏本</b><small>{favorites.length} 项</small></button></div></div>
          <div className="collection-tabs" role="tablist" aria-label={collectionBook === "wrong" ? "错题本分类" : "收藏本分类"}><button className={collectionCategory === "questions" ? "active" : ""} onClick={() => setCollectionCategory("questions")}>题目 <b>{collectionBook === "wrong" ? wrongQuestionItems.length : favoriteQuestionRecords.length}</b></button><button className={collectionCategory === "words" ? "active" : ""} onClick={() => setCollectionCategory("words")}>词汇 <b>{collectionBook === "wrong" ? wrongWordItems.length : favoriteWordRecords.length}</b></button></div>
          <div className="collection-content">
            {collectionBook === "wrong" ? <div className="review-filter" aria-label="复习安排"><button aria-pressed={reviewFilter === "due"} onClick={() => setReviewFilter("due")}>到期复习 <b>{reviewTotal}</b></button><button aria-pressed={reviewFilter === "all"} onClick={() => setReviewFilter("all")}>全部记录 <b>{wrongQuestionItems.length + wrongWordItems.length}</b></button><span>先回忆，再展开答案。</span></div> : null}
            {collectionBook === "wrong" && collectionCategory === "questions" ? visibleReviewQuestions.length ? <div className="collection-card-grid">{visibleReviewQuestions.map((item) => <article className="saved-question-card" key={item.questionId}>
              <header><span>{item.exam} · {displayPracticeText(item.setTitle)}</span><b>错 {item.wrongCount} 次</b></header><h3>{item.stem}</h3>
              <small className="review-schedule">{reviewTime(item.nextReviewAt) <= reviewNow ? "已到复习时间" : `下次复习：${new Date(reviewTime(item.nextReviewAt)).toLocaleDateString("zh-CN", {timeZone:"Asia/Shanghai", month:"long", day:"numeric"})}`}</small>
              <details className="review-answer"><summary>查看原答案与解析</summary><b>答案：{item.answer}</b><p>{item.explanation}</p></details>
              <footer><button onClick={() => toggleFavorite(item.questionId, "question", { targetId:item.questionId, targetType:"question", title:item.stem, subtitle:item.setTitle, detail:item.explanation })}>{favorites.includes(item.questionId) ? "♥ 已收藏" : "♡ 加入收藏"}</button><button onClick={() => openSavedQuestion(item.questionId)}>重新做这题 →</button></footer>
            </article>)}</div> : <div className="collection-empty"><span>✓</span><h3>{wrongQuestionItems.length ? "今天到期的错题已复习完" : "暂无错题"}</h3><p>{wrongQuestionItems.length ? "未来安排仍保留在全部记录里，到时间再来巩固。" : "选择题答错后会自动加入错题本。先练习，再回顾。"}</p>{wrongQuestionItems.length ? <button onClick={() => setReviewFilter("all")}>查看全部记录</button> : <button onClick={startMixedPractice}>开始刷题</button>}</div> : null}
            {collectionBook === "wrong" && collectionCategory === "words" ? visibleReviewWords.length ? <div className="collection-card-grid word-collection-grid">{visibleReviewWords.map((item) => <article className="saved-word-card" key={item.wordId}>
              <header><span>{item.exam}</span><b>不熟 {item.wrongCount} 次</b></header><h3>{item.word}</h3><em>{item.phonetic}</em>
              <small className="review-schedule">{reviewTime(item.nextReviewAt) <= reviewNow ? "已到复习时间" : `下次复习：${new Date(reviewTime(item.nextReviewAt)).toLocaleDateString("zh-CN", {timeZone:"Asia/Shanghai", month:"long", day:"numeric"})}`}</small>
              <details className="review-answer"><summary>查看释义</summary><p>{item.meaning}</p></details><div className="word-mastery"><i><b style={{ width: `${item.mastery}%` }} /></i><span>复习进度 {item.mastery}%</span></div>
              <footer><button onClick={() => toggleFavorite(item.wordId, "word", { targetId:item.wordId, targetType:"word", title:item.word, subtitle:item.phonetic, detail:item.meaning })}>{favorites.includes(item.wordId) ? "♥ 已收藏" : "♡ 收藏单词"}</button><button onClick={() => reviewSavedWord(item)}>现在复习 →</button></footer>
            </article>)}</div> : <div className="collection-empty"><span>✓</span><h3>{wrongWordItems.length ? "今天到期的单词已复习完" : "暂无错词"}</h3><p>{wrongWordItems.length ? "你的错词仍保存在全部记录里，下一次再巩固。" : "背词时选择“还不熟”，这里会为你安排复习。"}</p>{wrongWordItems.length ? <button onClick={() => setReviewFilter("all")}>查看全部记录</button> : <a href="/vocabulary">开始背词 →</a>}</div> : null}
            {collectionBook === "favorites" ? ((collectionCategory === "questions" ? favoriteQuestionRecords : favoriteWordRecords).length ? <div className={`collection-card-grid ${collectionCategory === "words" ? "word-collection-grid" : ""}`}>{(collectionCategory === "questions" ? favoriteQuestionRecords : favoriteWordRecords).map((item) => <article className={`favorite-record-card ${item.targetType}`} key={`${item.targetType}-${item.targetId}`}><header><span>{item.targetType === "question" ? "收藏题目" : "收藏单词"}</span><button aria-label="取消收藏" onClick={() => toggleFavorite(item.targetId, item.targetType)}>♥</button></header><h3>{item.title}</h3><em>{displayPracticeText(item.subtitle)}</em><p>{item.detail}</p><footer><button onClick={() => item.targetType === "question" ? openSavedQuestion(item.targetId) : reviewSavedWord(item)}>{item.targetType === "question" ? "去刷这题 →" : "复习单词 →"}</button></footer></article>)}</div> : <div className="collection-empty"><span>♡</span><h3>暂无收藏内容</h3><p>{collectionCategory === "questions" ? "刷题时点击题目右上角的收藏按钮。" : "背词时点击“收藏单词”。"}</p><button onClick={() => router.push(collectionCategory === "words" ? "/vocabulary" : "/practice")}>{collectionCategory === "words" ? "去背词" : "去刷题"}</button></div>) : null}
          </div>
        </section>
        : null}

        {view === "summary" ? <>
        <a className="my-learning-back" href="/me">← 返回我的</a>
        <nav className="data-page-switch" aria-label="学习数据页面"><a className="active" href="/summary">刷题总结</a><a href="/heatmap">学习记录</a></nav>
        <section className="summary-section" id="summary">
          <div className="section-head summary-head"><div><span>LEARNING REVIEW · 学习复盘</span><h2>刷题总结</h2><p>查看练习数量和题型分布。正确率只统计客观题，写作与翻译自评不计入。</p></div><div className="summary-range" aria-label="总结时间范围"><button className={summaryRange === 7 ? "active" : ""} onClick={() => setSummaryRange(7)}>近 7 天</button><button className={summaryRange === 30 ? "active" : ""} onClick={() => setSummaryRange(30)}>近 30 天</button></div></div>
          <div className="summary-metrics">
            <article><span>刷题</span><b>{summaryData.total.questions}</b><small>道题 · {summaryData.activeDays} 天有学习</small></article>
            <article><span>正确率</span><b>{summaryData.judged ? `${summaryData.accuracy}%` : "—"}</b><small>{summaryData.judged ? `${summaryData.total.correct} 对 / ${summaryData.total.wrong} 错` : "完成可判分题后显示"}</small></article>
            <article><span>背词</span><b>{summaryData.total.words}</b><small>记住 {summaryData.total.known} · 待复习 {summaryData.total.again}</small></article>
            <article><span>专注时长</span><b>{Math.round(summaryData.total.durationSeconds / 60)}</b><small>分钟 · 连续 {streakDays} 天</small></article>
          </div>
          <div className="summary-grid">
            <article className="trend-card"><header><div><span>学习节奏</span><b>{summaryRange} 天学习分布</b></div><small>点击日期查看当天明细</small></header><div className={`trend-bars range-${summaryRange}`}>{summaryData.trend.map((item) => <button key={item.key} title={`${chineseDate(item.key)} · ${item.value} 个学习动作`} aria-label={`${chineseDate(item.key)}，${item.value} 个学习动作`} onClick={() => router.push(`/heatmap?date=${item.key}`)}><i style={{ height: `${Math.max(item.value ? 9 : 2, item.value / summaryData.maxTrend * 100)}%` }} /><span>{summaryRange === 7 ? new Date(`${item.key}T12:00:00+08:00`).toLocaleDateString("zh-CN", { weekday: "short" }) : ""}</span></button>)}</div></article>
            <article className="section-analysis"><header><div><span>题型结构</span><b>六大专项覆盖</b></div><small>练习量</small></header><div>{summaryData.sectionValues.map((item) => <p key={item.key}><span>{item.icon} {item.label}</span><i><b style={{ width: `${item.value / summaryData.maxSection * 100}%` }} /></i><strong>{item.value}</strong></p>)}</div><footer><span>练得最多：<b>{summaryData.strongest.value ? summaryData.strongest.label : "暂无"}</b></span><span>练习较少：<b>{summaryData.weakest.label}</b></span></footer></article>
          </div>
        </section>
        </> : null}

        {view === "heatmap" ? <>
        <a className="my-learning-back" href="/me">← 返回我的</a>
        <nav className="data-page-switch" aria-label="学习数据页面"><a href="/summary">刷题总结</a><a className="active" href="/heatmap">学习记录</a></nav>
        <section className="heat-section" id="heatmap">
          <div className="section-head"><div><span>365-DAY STUDY RECORD · 学习日历</span><h2>全年学习记录</h2><p>点击任意日期，查看当天的刷题数、正确率、背词数和学习时长。</p></div><div className="heat-stats"><p><b>{streakDays}</b><small>连续天数</small></p><p><b>{totalActivity}</b><small>累计学习动作</small></p><p><b>{formatStudyDuration(activityDetails[today]?.durationSeconds ?? 0)}</b><small>今日专注</small></p></div></div>
          <div className="heat-layout"><div className="heat-card"><div className="weekday" aria-hidden="true"><span>一</span><span>三</span><span>五</span><span>日</span></div><div ref={heatmapScrollRef} className="heatmap-scroll" role="region" aria-label="全年学习热力图，可横向滚动"><div className="heatmap">{heatmapWeeks.map((week, weekIndex) => <div className="heat-week" key={`week-${weekIndex}`}>{week.map((day, dayIndex) => day ? <button key={day.key} className={`level-${day.level} ${selectedActivityDate === day.key ? "selected" : ""}`} title={`${chineseDate(day.key)} · ${day.amount} 个学习动作`} aria-label={`${chineseDate(day.key)}，${day.amount} 个学习动作`} aria-pressed={selectedActivityDate === day.key} onClick={() => setSelectedActivityDate(day.key)} /> : <i className="heat-spacer" key={`spacer-${dayIndex}`} aria-hidden="true" />)}</div>)}</div></div><div className="legend">少 <i /><i className="level-1" /><i className="level-2" /><i className="level-3" /><i className="level-4" /> 多</div><div className="horizontal-scroll-controls heat-scroll-controls"><button type="button" aria-label="查看更早日期" onClick={() => nudgeHorizontal(heatmapScrollRef.current, -1)}>←</button><small>左右滑动查看全年 365 天</small><button type="button" aria-label="查看最近日期" onClick={() => nudgeHorizontal(heatmapScrollRef.current, 1)}>→</button></div>{totalActivity === 0 ? <p className="heat-empty-note">完成第一道题或第一个单词后，今天的方块就会亮起来。</p> : null}</div>
            <aside className="day-detail"><header><div><span>{selectedActivityDate === today ? "今天" : "学习记录"}</span><h3>{chineseDate(selectedActivityDate)}</h3></div><b>{formatStudyDuration(selectedActivity.durationSeconds)}</b></header><div className="day-detail-metrics"><span><b>{selectedActivity.questions}</b><small>刷题</small></span><span><b>{selectedActivity.words}</b><small>背词</small></span><span><b>{selectedJudged ? `${Math.round(selectedActivity.correct / selectedJudged * 100)}%` : "—"}</b><small>正确率</small></span></div><div className="day-detail-list"><p><span>题型重点</span><b>{(selectedActivity.sections[selectedTopSection.key] ?? 0) ? `${selectedTopSection.label} · ${selectedActivity.sections[selectedTopSection.key]} 题` : "暂无专项记录"}</b></p><p><span>单词状态</span><b>{selectedActivity.words ? `记住 ${selectedActivity.known} · 不熟 ${selectedActivity.again}` : "当天没有背词"}</b></p><p><span>学习内容</span><b>{(activity[selectedActivityDate] ?? 0) ? `${activity[selectedActivityDate]} 个学习动作` : "当天还没有打卡"}</b></p></div><small>{selectedActivity.durationSeconds ? "时长按每道题和每个单词的实际停留时间累计" : "旧记录没有用时字段；从本次升级后开始精确统计"}</small></aside>
          </div>
        </section>
        </> : null}

      </main>

      <footer className="site-footer">
        <div><a href="/"><span>通</span><b>CET通</b></a><p>独立的四六级学习工具，不代表考试主办或官方机构。原创练习由 AI 生成并用于学习辅助，请以官方考试信息为准。</p></div>
        <nav aria-label="服务与隐私"><a href="/terms">用户协议</a><a href="/privacy">隐私政策</a><a href="/refund">支持与说明</a><button onClick={copyQQGroup}>QQ群 730715477</button><a href="mailto:support@cettong.com">联系客服</a></nav>
        <small>© 2026 CET通 · www.cettong.com</small>
      </footer>

      <nav className="mobile-nav" aria-label="主要功能">
        <a className={view === "home" ? "active" : ""} aria-current={view === "home" ? "page" : undefined} href="/"><span aria-hidden="true">⌂</span>学习</a>
        <a className={view === "practice" ? "active" : ""} aria-current={view === "practice" ? "page" : undefined} href={`/practice?exam=${exam}`}><span aria-hidden="true">✎</span>刷题</a>
        <a className={view === "vocabulary" ? "active" : ""} aria-current={view === "vocabulary" ? "page" : undefined} href={`/vocabulary?exam=${exam}`}><span aria-hidden="true">Aa</span>背词</a>
        <a className={view === "learn" ? "active" : ""} aria-current={view === "learn" ? "page" : undefined} href="/learn"><span aria-hidden="true">▤</span>指南</a>
        <a className={view === "review" ? "active" : ""} aria-current={view === "review" ? "page" : undefined} href="/review"><span aria-hidden="true">↺</span>复习</a>
        <a className={view === "message-wall" ? "active" : ""} aria-current={view === "message-wall" ? "page" : undefined} href="/message-wall"><span aria-hidden="true">▧</span>留言墙</a>
        <a className={["me", "summary", "heatmap", "favorites"].includes(view) ? "active" : ""} aria-current={["me", "summary", "heatmap", "favorites"].includes(view) ? "page" : undefined} href="/me"><span aria-hidden="true">◎</span>我的</a>
      </nav>


      {authOpen ? <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && closeAuthDialog()}><section className="auth-modal wechat-auth-modal" role="dialog" aria-modal="true" aria-label={`登录${PLATFORM_ACCOUNT.name}`}>
        <button className="close" onClick={closeAuthDialog} aria-label="关闭账号窗口">×</button>
        <header><span>YUZERO ACCOUNT · 煜零科技</span><h2>{wechatStage === "setup" ? `创建${PLATFORM_ACCOUNT.name}` : wechatStage === "recovered" ? `${PLATFORM_ACCOUNT.name}已找回` : `登录${PLATFORM_ACCOUNT.name}`}</h2><p>用户名和密码由你设置；公众号只用于身份验证和安全找回。同一账号可用于煜零科技旗下所有产品。</p></header>
        <div className="auth-tabs auth-method-tabs" aria-label="登录方式"><button type="button" aria-pressed={authMethod === "password"} className={authMethod === "password" ? "active" : ""} onClick={() => { setAuthMethod("password"); resetWechatAuthState(); }}>用户名密码</button><button type="button" aria-pressed={authMethod === "wechat"} className={authMethod === "wechat" ? "active" : ""} onClick={() => { setAuthMethod("wechat"); resetWechatAuthState(); }}>公众号验证 / 找回</button></div>
        <form onSubmit={submitAccountAuth}>
          {authMethod === "wechat" ? <>
            {wechatStage === "code" ? <>
              <div className="wechat-flow-tabs"><button type="button" className={wechatFlow === "login" ? "active" : ""} onClick={() => switchWechatFlow("login")}>注册 / 验证登录</button><button type="button" className={wechatFlow === "recover" ? "active" : ""} onClick={() => switchWechatFlow("recover")}>找回账号密码</button></div>
              <div className="wechat-auth-card">
                <img src="/community/cettong-wechat.jpg" alt="煜零科技微信公众号二维码" />
                <div><span>{wechatFlow === "login" ? `获取${PLATFORM_ACCOUNT.loginCommand}` : "获取找回码"}</span><h3>微信扫码关注「煜零科技」</h3><ol><li>进入公众号的 CET通 服务</li><li>发送 <code>{wechatFlow === "login" ? PLATFORM_ACCOUNT.loginCommand : PLATFORM_ACCOUNT.recoveryCommand}</code></li><li>6 位验证码 10 分钟有效，只能使用一次</li></ol></div>
              </div>
              <label><span>{wechatFlow === "login" ? PLATFORM_ACCOUNT.loginCommand : "找回码"}</span><input className="wechat-code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={wechatCode} onChange={(event) => setWechatCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="输入 6 位验证码" required /></label>
              {wechatFlow === "recover" ? <><div className="recovery-note">验证成功后会显示绑定的用户名；原密码无法读取，你需要在这里设置一个新密码。</div><label><span>设置新密码</span><input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={recoveryForm.newPassword} onChange={(event) => setRecoveryForm((value) => ({ ...value, newPassword: event.target.value }))} placeholder="8–128 个字符" required /></label><label><span>再次输入新密码</span><input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={recoveryForm.confirmPassword} onChange={(event) => setRecoveryForm((value) => ({ ...value, confirmPassword: event.target.value }))} required /></label></> : null}
            </> : wechatStage === "setup" ? <>
              <div className="auth-success-banner" role="status"><b>✓</b><span>{PLATFORM_ACCOUNT.name}身份验证成功，请设置用户名和密码</span></div>
              <div className="auth-setup-heading"><h3>{wechatFlow === "recover" ? "补全原账号" : "完成注册"}</h3><p>设置后，下次可以直接使用用户名和密码登录。</p></div>
              <label><span>用户名</span><input autoComplete="username" minLength={2} maxLength={20} value={registrationForm.username} onChange={(event) => setRegistrationForm((value) => ({ ...value, username: event.target.value }))} placeholder="2–20 位中文、字母、数字或下划线" required /></label>
              <label><span>密码</span><div className="password-field"><input type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={registrationForm.password} onChange={(event) => setRegistrationForm((value) => ({ ...value, password: event.target.value }))} placeholder="8–128 个字符" required /><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "隐藏" : "显示"}</button></div></label>
              <label><span>确认密码</span><input type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={registrationForm.confirmPassword} onChange={(event) => setRegistrationForm((value) => ({ ...value, confirmPassword: event.target.value }))} placeholder="请再次输入密码" required /></label>
              <label className="auth-agreement"><input type="checkbox" checked={authAgreement} onChange={(event) => setAuthAgreement(event.target.checked)} /><span>我已阅读并同意 <a href="/terms" target="_blank" rel="noreferrer">用户协议</a> 和 <a href="/privacy" target="_blank" rel="noreferrer">隐私政策</a></span></label>
              <button type="button" className="auth-secondary-action" onClick={() => resetWechatAuthState()}>重新获取验证码</button>
            </> : <>
              <div className="auth-success-banner" role="status"><b>✓</b><span>{PLATFORM_ACCOUNT.name}身份验证成功，新密码已经生效</span></div>
              <div className="recovered-account-card"><span>你的{PLATFORM_ACCOUNT.name}</span><strong>{recoveredIdentifier || auth.current?.user.displayName}</strong><small>已为你登录；新账号请使用用户名，原账号也可继续使用邮箱和新密码。</small></div>
            </>}
          </> : <>
            <div className="legacy-account-note"><b>已有{PLATFORM_ACCOUNT.name}</b><span>新账号使用用户名；以前注册的 CET通 邮箱账号仍可正常登录。没有账号时，请切换到“公众号验证 / 找回”。</span></div>
            <label><span>用户名 / 原邮箱</span><input type="text" autoComplete="username" value={authForm.identifier} onChange={(event) => setAuthForm((value) => ({ ...value, identifier: event.target.value }))} placeholder="新账号输入用户名，原账号可输入邮箱" required /></label>
            <label><span>密码</span><div className="password-field"><input type={showPassword ? "text" : "password"} autoComplete="current-password" minLength={8} maxLength={128} value={authForm.password} onChange={(event) => setAuthForm((value) => ({ ...value, password: event.target.value }))} placeholder="至少 8 个字符" required /><button type="button" aria-label={showPassword ? "隐藏密码" : "显示密码"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "隐藏" : "显示"}</button></div></label>
          </>}
          {authError ? <div className="auth-error" role="alert">{authError}</div> : null}
          <button className="auth-submit" disabled={authSubmitting || (authMethod === "wechat" && wechatStage === "setup" && !authAgreement)}>{authSubmitting ? "正在处理…" : authMethod === "password" ? `登录${PLATFORM_ACCOUNT.name}` : wechatStage === "setup" ? "完成注册" : wechatStage === "recovered" ? "进入 CET通" : wechatFlow === "recover" ? "找回账号并重置密码" : `验证${PLATFORM_ACCOUNT.loginCommand}`}</button>
        </form>
        <small>{authMethod === "wechat" ? `${PLATFORM_ACCOUNT.loginCommand}只用于确认公众号身份；验证后由你自己设置用户名和密码。` : "忘记用户名或密码？切换到“公众号验证 / 找回”，选择“找回账号密码”。"}</small>
      </section></div> : null}

      {accountOpen && auth.current ? <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAccountOpen(false)}><section className="account-modal">
        <button className="close" onClick={() => setAccountOpen(false)} aria-label="关闭个人账号">×</button>
        <div className="account-avatar member">{auth.current.user.displayName.slice(0, 1)}</div>
        <small>YUZERO ACCOUNT</small><h2>{auth.current.user.displayName}</h2><p>{PLATFORM_ACCOUNT.name}已登录。错题、收藏、刷题、背词记录和全年热力图都会同步到这个账号。</p>
        <div className="account-status"><span><b>{auth.current.username ? `用户名：${auth.current.username}` : "原邮箱账号"}</b><small>{auth.current.wechatLinked ? "煜零科技公众号已绑定，可安全找回账号和密码" : "尚未绑定公众号，建议现在绑定"}</small></span><i>{auth.current.wechatLinked ? "已绑定" : "待绑定"}</i></div>
        {packActive ? <a className="account-upgrade" href={examPackUrl} target="_blank" rel="noopener noreferrer">考前速通包 ↗</a> : <button className="account-upgrade" type="button" aria-haspopup="dialog" aria-controls="wechat-appreciation-dialog" onClick={() => { setAccountOpen(false); openAppreciation(); }}>♡ 自愿支持 CET通</button>}
        <div className="account-security-actions"><button disabled={auth.current.wechatLinked} onClick={openWechatBinding}>{auth.current.wechatLinked ? "公众号已绑定" : "绑定公众号"}</button>{auth.current.hasPassword ? <button onClick={openPasswordChange}>修改密码</button> : null}<button className="danger" onClick={openAccountDeletion}>注销账号</button></div>
        <div className="account-legal"><a href="/privacy">隐私与账号说明</a><a href="mailto:support@cettong.com">需要帮助</a></div>
        <button className="account-logout" onClick={logoutAccount}>退出登录</button>
      </section></div> : null}

      {wechatBindOpen ? <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setWechatBindOpen(false)}><section className="auth-modal wechat-bind-modal" role="dialog" aria-modal="true" aria-label="绑定微信公众号">
        <button className="close" onClick={() => setWechatBindOpen(false)} aria-label="关闭绑定窗口">×</button>
        <header><span>WECHAT BINDING · 账号安全</span><h2>绑定煜零科技公众号 · {PLATFORM_ACCOUNT.shortName}</h2><p>绑定后忘记用户名或密码，也可以通过公众号验证身份并重置。</p></header>
        <div className="wechat-auth-card compact"><img src="/community/cettong-wechat.jpg" alt="煜零科技微信公众号二维码" /><div><h3>扫码关注后发送“{PLATFORM_ACCOUNT.loginCommand}”</h3><p>把公众号回复的 6 位验证码填到下方。</p></div></div>
        <form onSubmit={submitWechatBinding}><label><span>{PLATFORM_ACCOUNT.loginCommand}</span><input className="wechat-code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={wechatBindCode} onChange={(event) => setWechatBindCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="输入 6 位验证码" required /></label>{wechatBindError ? <div className="auth-error" role="alert">{wechatBindError}</div> : null}<button className="auth-submit" disabled={wechatBindSubmitting}>{wechatBindSubmitting ? "正在绑定…" : "确认绑定公众号"}</button></form>
      </section></div> : null}

      {passwordOpen ? <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setPasswordOpen(false)}><section className="auth-modal account-action-modal" role="dialog" aria-modal="true" aria-label="修改密码">
        <button className="close" onClick={() => setPasswordOpen(false)} aria-label="关闭修改密码窗口">×</button>
        <header><span>ACCOUNT SECURITY · 账号安全</span><h2>修改密码</h2><p>修改成功后，所有设备都会退出登录，请使用新密码重新登录。</p></header>
        <form onSubmit={submitPasswordChange}>
          <label><span>当前密码</span><input type="password" autoComplete="current-password" minLength={8} maxLength={128} value={passwordForm.currentPassword} onChange={(event) => setPasswordForm((value) => ({ ...value, currentPassword: event.target.value }))} required /></label>
          <label><span>新密码</span><input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={passwordForm.newPassword} onChange={(event) => setPasswordForm((value) => ({ ...value, newPassword: event.target.value }))} placeholder="8–128 个字符" required /></label>
          <label><span>再次输入新密码</span><input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={passwordForm.confirmPassword} onChange={(event) => setPasswordForm((value) => ({ ...value, confirmPassword: event.target.value }))} required /></label>
          {passwordError ? <div className="auth-error" role="alert">{passwordError}</div> : null}
          <button className="auth-submit" disabled={passwordSubmitting}>{passwordSubmitting ? "正在修改…" : "确认修改密码"}</button>
        </form>
      </section></div> : null}

      {accountDeleteOpen ? <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAccountDeleteOpen(false)}><section className="auth-modal account-action-modal danger-modal" role="dialog" aria-modal="true" aria-label="注销账号">
        <button className="close" onClick={() => setAccountDeleteOpen(false)} aria-label="关闭注销账号窗口">×</button>
        <header><span>DANGER ZONE · 不可恢复</span><h2>永久注销账号</h2><p>注销后，学习记录、热力图、错题和收藏都会永久删除，无法恢复。</p></header>
        <div className="account-danger-note">此操作无法撤销。请完成身份验证，并在下方输入“注销账号”。</div>
        <form onSubmit={submitAccountDeletion}>
          {auth.current?.hasPassword ? <label><span>当前密码</span><input type="password" autoComplete="current-password" minLength={8} maxLength={128} value={accountDeleteForm.password} onChange={(event) => setAccountDeleteForm((value) => ({ ...value, password: event.target.value }))} required /></label> : <label><span>公众号身份验证码</span><input className="wechat-code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={accountDeleteForm.verificationCode} onChange={(event) => setAccountDeleteForm((value) => ({ ...value, verificationCode: event.target.value.replace(/\D/g, "").slice(0, 6) }))} placeholder={`先在公众号发送“${PLATFORM_ACCOUNT.recoveryCommand}”`} required /></label>}
          <label><span>确认文字</span><input value={accountDeleteForm.confirmation} onChange={(event) => setAccountDeleteForm((value) => ({ ...value, confirmation: event.target.value }))} placeholder="请输入：注销账号" required /></label>
          {accountDeleteError ? <div className="auth-error" role="alert">{accountDeleteError}</div> : null}
          <button className="danger-submit" disabled={accountDeleteSubmitting || accountDeleteForm.confirmation !== "注销账号"}>{accountDeleteSubmitting ? "正在注销…" : "永久注销我的账号"}</button>
        </form>
      </section></div> : null}


      {planOpen ? <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setPlanOpen(false)}><section className="plan-modal"><button className="close" onClick={() => setPlanOpen(false)}>×</button><span>DAILY STUDY PLAN</span><h2>设定你每天的刷题量</h2><p>目标会同步到今日进度、六题型分配和全年热力图。可随备考阶段随时调整。</p><div className="target-fields"><label>每天刷题<input type="number" min="5" max="200" value={draftTargets.questions} onChange={(event) => setDraftTargets((value) => ({ ...value, questions: Number(event.target.value) }))} /><small>道 / 天</small></label><label>每天背词<input type="number" min="5" max="200" value={draftTargets.words} onChange={(event) => setDraftTargets((value) => ({ ...value, words: Number(event.target.value) }))} /><small>词 / 天</small></label></div><div className="plan-preview">{practiceSections.map((item, index) => <span key={item.key}><i>{item.icon}</i>{item.label}<b>{Math.floor(draftTargets.questions / 6) + (index < draftTargets.questions % 6 ? 1 : 0)} 题</b></span>)}</div><button className="save-plan" onClick={saveStudyPlan}>保存每日计划</button></section></div> : null}
      {wordCompleteOpen ? <div className="modal-backdrop"><section className="word-complete-modal"><span className="complete-mark">✓</span><small>DAILY WORD TARGET REACHED</small><h2>今天的 {targets.words} 个词已达标</h2><p>这轮记住 <b>{wordStats.known}</b> 个，还不熟 <b>{wordStats.again}</b> 个，当前自评熟悉率 <b>{wordMastery}%</b>。</p><div className="word-complete-stats"><span><b>{wordDone}</b><small>今日已背</small></span><span><b>{wordStats.known}</b><small>记住了</small></span><span><b>{wordStats.again}</b><small>待复习</small></span></div><div className="word-complete-actions"><button onClick={finishWordSession}>Finish · 完成今日背词</button><button onClick={extendWordSession} disabled={targets.words >= 200}>再加练 10 个 →</button></div><em>{auth.current ? "选择结果会同步到你的账号" : "当前记录保存在本机，登录后可跨设备同步"}</em></section></div> : null}
      {!packActive && <AppreciationDialog dialogRef={appreciationDialogRef} />}

      {notice ? <div className="toast">{notice}</div> : null}
    </div>
  );
}

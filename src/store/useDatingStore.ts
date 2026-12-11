import { create } from 'zustand';
import { AI_PROFILES_SEED, LOCKED_LIKES_SEED } from '../data/aiProfilesSeed';
import { generateAIChatResponse } from '../services/aiChatService';
import { fetchProfilesFromGoogleSheet } from '../services/googleSheetsService';
import {
  GiftItem,
  InterestFilter,
  LLMWebhookConfig,
  Match,
  Message,
  Profile,
  UserRegistrationProfile,
} from '../types/dating';

interface DatingState {
  // Perfil do Usuário Cadastrado
  userProfile: UserRegistrationProfile;

  // Navegação principal (Discovery | Curtidas Bloqueadas VIP | Chat)
  activeTab: 'discovery' | 'likes' | 'chat';
  selectedMatchId: string | null;

  // Plano VIP (para visualizar a lista de Matches Bloqueados estilo Tinder Gold)
  hasVipPlan: boolean;
  lockedLikes: Profile[];

  // Carteira de Moedas (1 moeda = R$ 4,00)
  coinsBalance: number;

  // Controle de Modal de Planos & Moedas
  walletModalTab: 'plans' | 'coins' | null;

  // Fila de perfis e histórico de swipes
  profilesQueue: Profile[];
  swipedHistory: { profile: Profile; direction: 'left' | 'right' }[];

  // Matches ativos (instantâneos ou desbloqueados) e modal de novo match
  matches: Match[];
  latestMatchedProfile: Profile | null;
  aiMatchProbability: number;

  // Algoritmo natural de Match & Score comportamental
  firstInstantMatchTarget: number; // Sorteado entre 3 e 7 likes
  viewedProfileIds: string[];
  consecutiveRightSwipes: number;
  lastSwipeAt: number;

  // Mensagens e status de digitação (2-3s delay)
  messagesByMatchId: Record<string, Message[]>;
  typingByMatchId: Record<string, boolean>;

  // Configuração de Webhook / LLM (OpenAI ou endpoint customizado)
  webhookConfig: LLMWebhookConfig;

  // Integração direta com Google Sheets
  catalogProfiles: Profile[];
  catalogLockedLikes: Profile[];
  sheetUrl: string;
  sheetSyncStatus: 'idle' | 'loading' | 'success' | 'error';
  sheetSyncMessage: string | null;
  sheetLastSyncedCount: number;

  // Actions
  markProfileViewed: (profileId: string) => void;
  syncProfilesFromSheet: (url?: string) => Promise<void>;
  setSheetUrl: (url: string) => void;
  completeRegistration: (data: Omit<UserRegistrationProfile, 'isRegistered'>) => void;
  enterWithoutRegistration: () => void;
  reopenRegistration: () => void;
  setActiveTab: (tab: 'discovery' | 'likes' | 'chat') => void;
  selectMatchChat: (matchId: string | null) => void;
  openWalletModal: (tab: 'plans' | 'coins') => void;
  closeWalletModal: () => void;
  subscribeVipPlan: () => void;
  toggleVipPlanForTest: () => void;
  depositCoins: (coinsAmount: number) => void;
  unlockAndMatchProfile: (profileId: string) => void;
  swipeProfile: (profileId: string, direction: 'left' | 'right') => void;
  rewindLastSwipe: () => void;
  resetDiscoveryQueue: () => void;
  dismissMatchModal: () => void;
  openChatFromMatchModal: (profileId: string) => void;
  sendMessage: (matchId: string, text: string) => Promise<void>;
  sendGiftInChat: (matchId: string, gift: GiftItem) => Promise<boolean>;
  updateWebhookConfig: (config: Partial<LLMWebhookConfig>) => void;
}

const formatTimeNow = () =>
  new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const pickInstantMatchTarget = () => 3 + Math.floor(Math.random() * 5); // entre 3 e 7 likes

function filterProfilesByPreferences(
  catalog: Profile[],
  interestedIn: InterestFilter,
  searchRadiusKm: number
): Profile[] {
  const byGender = catalog.filter((p) =>
    interestedIn === 'todos' ? true : p.gender === interestedIn
  );
  const byRadius = byGender.filter((p) => p.distance <= searchRadiusKm);
  return byRadius.length > 0 ? byRadius : byGender;
}

const STORAGE_SHEET_KEY = 'maktub_google_sheets_url';
const getInitialSheetUrl = (): string => {
  const envUrl = import.meta.env.VITE_GOOGLE_SHEETS_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.trim();
  if (typeof window !== 'undefined') {
    return window.localStorage.getItem(STORAGE_SHEET_KEY) || '';
  }
  return '';
};

const initialSeedMatchProfile = AI_PROFILES_SEED[6]; // Valentina Ríos (1.2km)
const initialMatchId = `match-${initialSeedMatchProfile.id}`;

/**
 * Agenda a primeira mensagem do perfil com ritmo natural:
 * - Match Instantâneo: ~70% de chance de mandar mensagem rápida (4 a 9 segundos)
 * - Match Tardio / Desbloqueado VIP: ~60% de chance de mandar mensagem após 1 a 2 minutos
 *   (os demais esperam o usuário tomar a iniciativa)
 */
function scheduleFirstAiMessage(
  matchId: string,
  profile: Profile,
  isInstantMatch: boolean,
  get: () => DatingState,
  set: (
    partial:
      | DatingState
      | Partial<DatingState>
      | ((state: DatingState) => DatingState | Partial<DatingState>)
  ) => void
) {
  const initiativeChance = isInstantMatch ? 0.7 : 0.6;
  if (Math.random() > initiativeChance) {
    return;
  }

  const waitBeforeTypingMs = isInstantMatch
    ? Math.floor(4000 + Math.random() * 5000) // 4s a 9s
    : Math.floor(60000 + Math.random() * 60000); // 1 min a 2 min

  setTimeout(() => {
    const currentMessages = get().messagesByMatchId[matchId] || [];
    const stillMatched = get().matches.some((m) => m.id === matchId);
    if (!stillMatched || currentMessages.length > 0) return;

    // Mostra "digitando..." por 2.5s antes de enviar
    set((s) => ({
      typingByMatchId: { ...s.typingByMatchId, [matchId]: true },
    }));

    setTimeout(() => {
      const latestMessages = get().messagesByMatchId[matchId] || [];
      if (latestMessages.length > 0) {
        set((s) => ({
          typingByMatchId: { ...s.typingByMatchId, [matchId]: false },
        }));
        return;
      }

      const openingPool = profile.ai_persona?.openingMessages || [
        `Oi! Que bom que demos match ✨`,
      ];
      const openingText =
        openingPool[Math.floor(Math.random() * openingPool.length)];

      const openingMsg: Message = {
        id: `msg-ai-open-${Date.now()}`,
        matchId,
        senderId: profile.id,
        text: openingText,
        timestamp: formatTimeNow(),
        status: 'delivered',
        source: 'mock_ai',
      };

      const isViewingThisChat =
        get().activeTab === 'chat' && get().selectedMatchId === matchId;

      set((s) => ({
        typingByMatchId: { ...s.typingByMatchId, [matchId]: false },
        messagesByMatchId: {
          ...s.messagesByMatchId,
          [matchId]: [openingMsg],
        },
        matches: s.matches.map((m) =>
          m.id === matchId
            ? {
                ...m,
                unreadCount: isViewingThisChat ? 0 : m.unreadCount + 1,
              }
            : m
        ),
      }));
    }, 2500);
  }, waitBeforeTypingMs);
}

export const useDatingStore = create<DatingState>((set, get) => ({
  userProfile: {
    name: '',
    age: 26,
    photos: [],
    city: '',
    coordinates: null,
    searchRadiusKm: 25,
    interestedIn: 'mulher',
    isRegistered: false,
  },

  activeTab: 'discovery',
  selectedMatchId: null,

  // Começa sem o plano ativo para que o usuário possa ver os matches bloqueados com blur e testar a contratação
  hasVipPlan: false,
  lockedLikes: [...LOCKED_LIKES_SEED],

  // Saldo inicial de 6 moedas (equivale a R$ 24,00) para testar envio de Bombom (2) ou Flores (4) imediatamente
  coinsBalance: 6,
  walletModalTab: null,

  profilesQueue: AI_PROFILES_SEED.slice(0, 6),
  swipedHistory: [],

  matches: [
    {
      id: initialMatchId,
      profile: initialSeedMatchProfile,
      matchedAt: 'Agora mesmo',
      unreadCount: 1,
      hasInteracted: true,
    },
  ],
  latestMatchedProfile: null,
  aiMatchProbability: 0.22,

  firstInstantMatchTarget: pickInstantMatchTarget(),
  viewedProfileIds: [],
  consecutiveRightSwipes: 0,
  lastSwipeAt: 0,

  messagesByMatchId: {
    [initialMatchId]: [
      {
        id: 'msg-seed-1',
        matchId: initialMatchId,
        senderId: initialSeedMatchProfile.id,
        text:
          initialSeedMatchProfile.ai_persona?.openingMessages[0] ||
          'Oi! Adorei nosso match ✨',
        timestamp: formatTimeNow(),
        status: 'delivered',
        source: 'mock_ai',
      },
    ],
  },
  typingByMatchId: {},

  webhookConfig: {
    enabled: false,
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
    apiKey: '',
    model: 'gpt-4o-mini',
  },

  catalogProfiles: [...AI_PROFILES_SEED],
  catalogLockedLikes: [...LOCKED_LIKES_SEED],
  sheetUrl: getInitialSheetUrl(),
  sheetSyncStatus: 'idle',
  sheetSyncMessage: null,
  sheetLastSyncedCount: 0,

  markProfileViewed: (profileId) =>
    set((state) => ({
      viewedProfileIds: state.viewedProfileIds.includes(profileId)
        ? state.viewedProfileIds
        : [...state.viewedProfileIds, profileId],
    })),

  setSheetUrl: (url) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_SHEET_KEY, url.trim());
    }
    set({ sheetUrl: url });
  },

  syncProfilesFromSheet: async (customUrl) => {
    const targetUrl = (customUrl ?? get().sheetUrl).trim();
    if (!targetUrl) {
      set({
        sheetSyncStatus: 'error',
        sheetSyncMessage: 'Cole o link da planilha do Google Sheets primeiro.',
      });
      return;
    }

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_SHEET_KEY, targetUrl);
    }

    set({
      sheetUrl: targetUrl,
      sheetSyncStatus: 'loading',
      sheetSyncMessage: 'Sincronizando perfis com o Google Sheets...',
    });

    try {
      const result = await fetchProfilesFromGoogleSheet(targetUrl);
      const state = get();
      const discoveryCatalog =
        result.discoveryProfiles.length > 0
          ? result.discoveryProfiles
          : result.lockedProfiles;

      const filteredDiscovery = state.userProfile.isRegistered
        ? filterProfilesByPreferences(
            discoveryCatalog,
            state.userProfile.interestedIn,
            state.userProfile.searchRadiusKm
          )
        : discoveryCatalog;

      const filteredLocked =
        result.lockedProfiles.length > 0
          ? result.lockedProfiles
          : state.catalogLockedLikes;

      set({
        catalogProfiles: discoveryCatalog,
        catalogLockedLikes: filteredLocked,
        profilesQueue: filteredDiscovery,
        lockedLikes: filteredLocked,
        swipedHistory: [],
        sheetSyncStatus: 'success',
        sheetLastSyncedCount: result.totalLoaded,
        sheetSyncMessage: `${result.totalLoaded} perfis carregados do Google Sheets!`,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erro ao ler planilha do Google Sheets.';
      set({
        sheetSyncStatus: 'error',
        sheetSyncMessage: message,
      });
    }
  },

  completeRegistration: (data) => {
    const { catalogProfiles, catalogLockedLikes } = get();
    const filteredQueue = filterProfilesByPreferences(
      catalogProfiles,
      data.interestedIn,
      data.searchRadiusKm
    );

    const seedMatchCandidate =
      filteredQueue[filteredQueue.length - 1] || catalogProfiles[0];
    const seedMatchId = `match-${seedMatchCandidate.id}`;
    const queueWithoutSeedMatch = filteredQueue.filter(
      (p) => p.id !== seedMatchCandidate.id
    );

    const filteredLocked = catalogLockedLikes.filter((p) =>
      data.interestedIn === 'todos' ? true : p.gender === data.interestedIn
    );

    set({
      userProfile: {
        ...data,
        isRegistered: true,
      },
      activeTab: 'discovery',
      selectedMatchId: null,
      lockedLikes:
        filteredLocked.length > 0 ? filteredLocked : [...catalogLockedLikes],
      profilesQueue:
        queueWithoutSeedMatch.length > 0
          ? queueWithoutSeedMatch
          : filteredQueue,
      swipedHistory: [],
      matches: [
        {
          id: seedMatchId,
          profile: seedMatchCandidate,
          matchedAt: 'Agora mesmo',
          unreadCount: 1,
          hasInteracted: true,
        },
      ],
      messagesByMatchId: {
        [seedMatchId]: [
          {
            id: `msg-seed-${Date.now()}`,
            matchId: seedMatchId,
            senderId: seedMatchCandidate.id,
            text:
              seedMatchCandidate.ai_persona?.openingMessages[0] ||
              `Oi ${data.name}! Que bom que demos match ✨`,
            timestamp: formatTimeNow(),
            status: 'delivered',
            source: 'mock_ai',
          },
        ],
      },
    });
  },

  enterWithoutRegistration: () => {
    const demoPhoto =
      'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=800&q=85';

    set((state) => ({
      userProfile: {
        name: state.userProfile.name || 'Visitante',
        age: state.userProfile.age || 26,
        photos:
          state.userProfile.photos.length > 0
            ? state.userProfile.photos
            : [demoPhoto],
        city: state.userProfile.city || 'São Paulo, SP',
        coordinates: state.userProfile.coordinates || {
          lat: -23.5505,
          lng: -46.6333,
        },
        searchRadiusKm: state.userProfile.searchRadiusKm || 50,
        interestedIn: state.userProfile.interestedIn || 'todos',
        isRegistered: true,
      },
      activeTab: 'discovery',
      selectedMatchId: null,
      profilesQueue: state.catalogProfiles.filter(
        (p) => p.id !== initialSeedMatchProfile.id
      ),
    }));
  },

  reopenRegistration: () =>
    set((state) => ({
      userProfile: {
        ...state.userProfile,
        isRegistered: false,
      },
    })),

  setActiveTab: (tab) =>
    set({
      activeTab: tab,
      selectedMatchId: tab !== 'chat' ? null : get().selectedMatchId,
    }),

  selectMatchChat: (matchId) => {
    if (!matchId) {
      set({ selectedMatchId: null });
      return;
    }
    set((state) => ({
      activeTab: 'chat',
      selectedMatchId: matchId,
      matches: state.matches.map((m) =>
        m.id === matchId ? { ...m, unreadCount: 0 } : m
      ),
    }));
  },

  openWalletModal: (tab) => set({ walletModalTab: tab }),
  closeWalletModal: () => set({ walletModalTab: null }),

  subscribeVipPlan: () =>
    set({
      hasVipPlan: true,
      walletModalTab: null,
    }),

  toggleVipPlanForTest: () =>
    set((state) => ({
      hasVipPlan: !state.hasVipPlan,
    })),

  depositCoins: (coinsAmount) =>
    set((state) => ({
      coinsBalance: state.coinsBalance + coinsAmount,
    })),

  unlockAndMatchProfile: (profileId) => {
    const state = get();
    if (!state.hasVipPlan) {
      set({ walletModalTab: 'plans' });
      return;
    }

    const targetProfile = state.lockedLikes.find((p) => p.id === profileId);
    if (!targetProfile) return;

    const matchId = `match-${targetProfile.id}`;
    const alreadyMatched = state.matches.some((m) => m.id === matchId);

    const newMatch: Match = {
      id: matchId,
      profile: targetProfile,
      matchedAt: 'Desbloqueado VIP',
      unreadCount: 0,
      hasInteracted: false,
    };

    set({
      lockedLikes: state.lockedLikes.filter((p) => p.id !== profileId),
      matches: alreadyMatched ? state.matches : [newMatch, ...state.matches],
      latestMatchedProfile: targetProfile,
      messagesByMatchId: {
        ...state.messagesByMatchId,
        [matchId]: state.messagesByMatchId[matchId] || [],
      },
    });

    if (targetProfile.is_ai && !alreadyMatched) {
      scheduleFirstAiMessage(matchId, targetProfile, false, get, set);
    }
  },

  swipeProfile: (profileId, direction) => {
    const state = get();
    const targetProfile = state.profilesQueue.find((p) => p.id === profileId);
    if (!targetProfile) return;

    const now = Date.now();
    const isFastSwipe = state.lastSwipeAt > 0 && now - state.lastSwipeAt < 1400;
    const remainingQueue = state.profilesQueue.filter((p) => p.id !== profileId);
    const updatedHistory = [
      ...state.swipedHistory,
      { profile: targetProfile, direction },
    ];

    if (direction === 'left') {
      set({
        profilesQueue: remainingQueue,
        swipedHistory: updatedHistory,
        consecutiveRightSwipes: 0,
        lastSwipeAt: now,
      });
      return;
    }

    const newConsecutiveRights = state.consecutiveRightSwipes + 1;
    const currentRightIndex =
      state.swipedHistory.filter((h) => h.direction === 'right').length + 1;

    // Score comportamental (anti mass-liking + bônus se abriu a foto para ler bio/gostos)
    const hasViewedProfile = state.viewedProfileIds.includes(targetProfile.id);
    const isMassLiking = newConsecutiveRights >= 4 && isFastSwipe;

    // 4 destinos possíveis para cada Like:
    // 1) 'instant' -> Match Instantâneo (garantido entre o 3º e 7º like; depois ~20% ajustado pelo score)
    // 2) 'delayed' -> Match Tardio assíncrono (aparece 15-45s depois enquanto navega)
    // 3) 'vip_locked' -> Vai para a lista de Curtidas Bloqueadas (Plano Gold)
    // 4) 'none' -> Vácuo natural (não deu match)
    let outcome: 'instant' | 'delayed' | 'vip_locked' | 'none' = 'none';

    if (currentRightIndex === state.firstInstantMatchTarget) {
      outcome = 'instant';
    } else if (currentRightIndex < state.firstInstantMatchTarget) {
      // Antes de atingir o alvo (3º ao 7º like), sorteia apenas entre Tardio, VIP ou Sem Match
      const roll = Math.random();
      if (roll < 0.24) {
        outcome = 'delayed';
      } else if (roll < 0.48) {
        outcome = 'vip_locked';
      } else {
        outcome = 'none';
      }
    } else {
      // Após o primeiro match instantâneo, usa probabilidades realistas
      let instantChance = targetProfile.matchRate ?? state.aiMatchProbability;
      if (hasViewedProfile) instantChance += 0.14; // Bônus por ler o perfil
      if (targetProfile.distance <= 4) instantChance += 0.06; // Bônus por proximidade
      if (isMassLiking) instantChance *= 0.45; // Penalidade por sair dando Like sem olhar
      instantChance = Math.min(0.55, Math.max(0.08, instantChance));

      const delayedChance = isMassLiking ? 0.12 : 0.22;
      const vipChance = 0.2;

      const roll = Math.random();
      if (roll < instantChance) {
        outcome = 'instant';
      } else if (roll < instantChance + delayedChance) {
        outcome = 'delayed';
      } else if (roll < instantChance + delayedChance + vipChance) {
        outcome = 'vip_locked';
      } else {
        outcome = 'none';
      }
    }

    if (outcome === 'none') {
      set({
        profilesQueue: remainingQueue,
        swipedHistory: updatedHistory,
        consecutiveRightSwipes: newConsecutiveRights,
        lastSwipeAt: now,
      });
      return;
    }

    if (outcome === 'vip_locked') {
      const alreadyInLocked = state.lockedLikes.some(
        (p) => p.id === targetProfile.id
      );
      set({
        profilesQueue: remainingQueue,
        swipedHistory: updatedHistory,
        consecutiveRightSwipes: newConsecutiveRights,
        lastSwipeAt: now,
        lockedLikes: alreadyInLocked
          ? state.lockedLikes
          : [targetProfile, ...state.lockedLikes],
      });
      return;
    }

    if (outcome === 'delayed') {
      set({
        profilesQueue: remainingQueue,
        swipedHistory: updatedHistory,
        consecutiveRightSwipes: newConsecutiveRights,
        lastSwipeAt: now,
      });

      // Match Tardio: surge de forma orgânica entre 15 e 45 segundos depois
      const delayedMatchMs = Math.floor(15000 + Math.random() * 30000);
      setTimeout(() => {
        const currentState = get();
        const matchId = `match-${targetProfile.id}`;
        if (currentState.matches.some((m) => m.id === matchId)) return;

        const delayedMatch: Match = {
          id: matchId,
          profile: targetProfile,
          matchedAt: 'Agora',
          unreadCount: 0,
          hasInteracted: false,
        };

        set((s) => ({
          matches: [delayedMatch, ...s.matches],
          // Só abre o modal se não houver outro modal de match aberto no momento
          latestMatchedProfile: s.latestMatchedProfile ?? targetProfile,
          messagesByMatchId: {
            ...s.messagesByMatchId,
            [matchId]: s.messagesByMatchId[matchId] || [],
          },
        }));

        if (targetProfile.is_ai) {
          scheduleFirstAiMessage(matchId, targetProfile, false, get, set);
        }
      }, delayedMatchMs);

      return;
    }

    // Outcome === 'instant'
    const matchId = `match-${targetProfile.id}`;
    const alreadyMatched = state.matches.some((m) => m.id === matchId);

    const newMatch: Match = {
      id: matchId,
      profile: targetProfile,
      matchedAt: 'Agora',
      unreadCount: 0,
      hasInteracted: false,
    };

    set({
      profilesQueue: remainingQueue,
      swipedHistory: updatedHistory,
      consecutiveRightSwipes: newConsecutiveRights,
      lastSwipeAt: now,
      matches: alreadyMatched ? state.matches : [newMatch, ...state.matches],
      latestMatchedProfile: targetProfile,
      messagesByMatchId: {
        ...state.messagesByMatchId,
        [matchId]: state.messagesByMatchId[matchId] || [],
      },
    });

    if (targetProfile.is_ai && !alreadyMatched) {
      scheduleFirstAiMessage(matchId, targetProfile, true, get, set);
    }
  },

  rewindLastSwipe: () => {
    const state = get();
    if (state.swipedHistory.length === 0) return;

    const lastEntry = state.swipedHistory[state.swipedHistory.length - 1];
    set({
      profilesQueue: [lastEntry.profile, ...state.profilesQueue],
      swipedHistory: state.swipedHistory.slice(0, -1),
    });
  },

  resetDiscoveryQueue: () => {
    const { userProfile, matches, catalogProfiles } = get();
    const filtered = filterProfilesByPreferences(
      catalogProfiles,
      userProfile.interestedIn,
      userProfile.searchRadiusKm
    );
    const matchedIds = new Set(matches.map((m) => m.profile.id));
    const unseen = filtered.filter((p) => !matchedIds.has(p.id));
    set({
      profilesQueue: unseen.length > 0 ? unseen : [...filtered],
      swipedHistory: [],
    });
  },

  dismissMatchModal: () => set({ latestMatchedProfile: null }),

  openChatFromMatchModal: (profileId) => {
    const matchId = `match-${profileId}`;
    set((state) => ({
      latestMatchedProfile: null,
      activeTab: 'chat',
      selectedMatchId: matchId,
      matches: state.matches.map((m) =>
        m.id === matchId ? { ...m, unreadCount: 0 } : m
      ),
    }));
  },

  sendMessage: async (matchId, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const state = get();
    const match = state.matches.find((m) => m.id === matchId);
    if (!match) return;

    const userMsg: Message = {
      id: `msg-user-${Date.now()}`,
      matchId,
      senderId: 'user',
      text: trimmed,
      timestamp: formatTimeNow(),
      status: 'read',
      source: 'user',
    };

    const existingHistory = state.messagesByMatchId[matchId] || [];
    const updatedHistory = [...existingHistory, userMsg];

    set((s) => ({
      messagesByMatchId: {
        ...s.messagesByMatchId,
        [matchId]: updatedHistory,
      },
      matches: s.matches.map((m) =>
        m.id === matchId ? { ...m, hasInteracted: true, unreadCount: 0 } : m
      ),
    }));

    if (match.profile.is_ai) {
      set((s) => ({
        typingByMatchId: { ...s.typingByMatchId, [matchId]: true },
      }));

      const aiResponse = await generateAIChatResponse(
        match.profile,
        trimmed,
        updatedHistory,
        get().webhookConfig
      );

      if (aiResponse) {
        const aiMessage: Message = {
          id: `msg-ai-${Date.now()}`,
          matchId,
          senderId: match.profile.id,
          text: aiResponse.replyText,
          timestamp: formatTimeNow(),
          status: 'delivered',
          source: aiResponse.source,
        };

        const isStillViewingChat =
          get().activeTab === 'chat' && get().selectedMatchId === matchId;

        set((s) => ({
          typingByMatchId: { ...s.typingByMatchId, [matchId]: false },
          messagesByMatchId: {
            ...s.messagesByMatchId,
            [matchId]: [...(s.messagesByMatchId[matchId] || []), aiMessage],
          },
          matches: s.matches.map((m) =>
            m.id === matchId
              ? {
                  ...m,
                  hasInteracted: true,
                  unreadCount: isStillViewingChat ? 0 : m.unreadCount + 1,
                }
              : m
          ),
        }));
      } else {
        set((s) => ({
          typingByMatchId: { ...s.typingByMatchId, [matchId]: false },
        }));
      }
    }
  },

  sendGiftInChat: async (matchId, gift) => {
    const state = get();
    if (state.coinsBalance < gift.coins) {
      set({ walletModalTab: 'coins' });
      return false;
    }

    const match = state.matches.find((m) => m.id === matchId);
    if (!match) return false;

    const giftMsg: Message = {
      id: `msg-gift-${Date.now()}`,
      matchId,
      senderId: 'user',
      text: `Enviou um presente: ${gift.emoji} ${gift.name}`,
      timestamp: formatTimeNow(),
      status: 'read',
      source: 'user',
      gift,
    };

    const existingHistory = state.messagesByMatchId[matchId] || [];
    const updatedHistory = [...existingHistory, giftMsg];

    set((s) => ({
      coinsBalance: s.coinsBalance - gift.coins,
      messagesByMatchId: {
        ...s.messagesByMatchId,
        [matchId]: updatedHistory,
      },
      matches: s.matches.map((m) =>
        m.id === matchId ? { ...m, hasInteracted: true, unreadCount: 0 } : m
      ),
    }));

    if (match.profile.is_ai) {
      set((s) => ({
        typingByMatchId: { ...s.typingByMatchId, [matchId]: true },
      }));

      const aiResponse = await generateAIChatResponse(
        match.profile,
        giftMsg.text,
        updatedHistory,
        get().webhookConfig,
        gift
      );

      if (aiResponse) {
        const aiMessage: Message = {
          id: `msg-ai-gift-${Date.now()}`,
          matchId,
          senderId: match.profile.id,
          text: aiResponse.replyText,
          timestamp: formatTimeNow(),
          status: 'delivered',
          source: aiResponse.source,
        };

        const isStillViewingChat =
          get().activeTab === 'chat' && get().selectedMatchId === matchId;

        set((s) => ({
          typingByMatchId: { ...s.typingByMatchId, [matchId]: false },
          messagesByMatchId: {
            ...s.messagesByMatchId,
            [matchId]: [...(s.messagesByMatchId[matchId] || []), aiMessage],
          },
          matches: s.matches.map((m) =>
            m.id === matchId
              ? {
                  ...m,
                  hasInteracted: true,
                  unreadCount: isStillViewingChat ? 0 : m.unreadCount + 1,
                }
              : m
          ),
        }));
      }
    }

    return true;
  },

  updateWebhookConfig: (config) =>
    set((state) => ({
      webhookConfig: { ...state.webhookConfig, ...config },
    })),
}));

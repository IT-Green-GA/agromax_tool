import { create } from 'zustand';
import type { Slide, SlideSubdialog, SourceInfo } from '@/lib/agents/agromax-slides';

interface Idea {
  title: string;
  caption_idea: string;
}

interface SlidesMeta {
  post_title: string;
  post_description?: string;
  hashtags: string[];
  call_to_action: string;
  sources: SourceInfo[];
}

interface IGPostState {
  // Input
  prompt: string;
  numIdeas: number;
  postType: 'carrusel' | 'imagen';

  // Ideas
  ideas: Idea[];
  selectedIdea: number | null;
  loading: boolean;

  // Slides
  slides: Slide[] | null;
  slidesMeta: SlidesMeta | null;
  loadingSlides: boolean;
  ideaRegistered: boolean;

  // UI
  activeTab: 'generador' | 'historial';
  showDebug: boolean;
  rawLog: any;

  // History
  history: any[];
  loadingHistory: boolean;

  // Transcription source
  useTranscription: boolean;
  availableLessons: Array<{ id: string; title: string; module_title: string; course_title: string; transcription_preview: string; transcription_length: number; }>;
  selectedLessonId: string | null;
  selectedTranscription: string | null;
  loadingLessons: boolean;

  // Actions
  setPrompt: (prompt: string) => void;
  setNumIdeas: (n: number) => void;
  setPostType: (type: 'carrusel' | 'imagen') => void;
  setIdeas: (ideas: Idea[]) => void;
  setSelectedIdea: (idx: number | null) => void;
  setLoading: (loading: boolean) => void;
  setSlides: (slides: Slide[] | null) => void;
  setSlidesMeta: (meta: SlidesMeta | null) => void;
  setLoadingSlides: (loading: boolean) => void;
  setIdeaRegistered: (registered: boolean) => void;
  setActiveTab: (tab: 'generador' | 'historial') => void;
  setShowDebug: (show: boolean) => void;
  setRawLog: (log: any) => void;
  setHistory: (history: any[]) => void;
  setLoadingHistory: (loading: boolean) => void;
  setUseTranscription: (use: boolean) => void;
  setAvailableLessons: (lessons: Array<{ id: string; title: string; module_title: string; course_title: string; transcription_preview: string; transcription_length: number; }>) => void;
  setSelectedLessonId: (id: string | null) => void;
  setSelectedTranscription: (text: string | null) => void;
  setLoadingLessons: (loading: boolean) => void;

  // Reset solo lo que se necesita al generar nuevas ideas
  resetForNewGeneration: () => void;
}

export const useIGPostStore = create<IGPostState>((set) => ({
  // Defaults (mismos que los useState actuales)
  prompt: '',
  numIdeas: 5,
  postType: 'carrusel',
  ideas: [],
  selectedIdea: null,
  loading: false,
  slides: null,
  slidesMeta: null,
  loadingSlides: false,
  ideaRegistered: false,
  activeTab: 'generador',
  showDebug: false,
  rawLog: null,
  history: [],
  loadingHistory: false,
  useTranscription: false,
  availableLessons: [],
  selectedLessonId: null,
  selectedTranscription: null,
  loadingLessons: false,

  // Setters simples
  setPrompt: (prompt) => set({ prompt }),
  setNumIdeas: (numIdeas) => set({ numIdeas }),
  setPostType: (postType) => set({ postType }),
  setIdeas: (ideas) => set({ ideas }),
  setSelectedIdea: (selectedIdea) => set({ selectedIdea }),
  setLoading: (loading) => set({ loading }),
  setSlides: (slides) => set({ slides }),
  setSlidesMeta: (slidesMeta) => set({ slidesMeta }),
  setLoadingSlides: (loadingSlides) => set({ loadingSlides }),
  setIdeaRegistered: (ideaRegistered) => set({ ideaRegistered }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setShowDebug: (showDebug) => set({ showDebug }),
  setRawLog: (rawLog) => set({ rawLog }),
  setHistory: (history) => set({ history }),
  setLoadingHistory: (loadingHistory) => set({ loadingHistory }),
  setUseTranscription: (useTranscription) => set({ useTranscription }),
  setAvailableLessons: (availableLessons) => set({ availableLessons }),
  setSelectedLessonId: (selectedLessonId) => set({ selectedLessonId }),
  setSelectedTranscription: (selectedTranscription) => set({ selectedTranscription }),
  setLoadingLessons: (loadingLessons) => set({ loadingLessons }),

  resetForNewGeneration: () => set({
    ideas: [],
    rawLog: null,
    selectedIdea: null,
    slides: null,
    slidesMeta: null,
    ideaRegistered: false,
  }),
}));

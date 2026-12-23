export type MusicGenre =
  | 'Afrobeats'
  | 'Amapiano'
  | 'Pop'
  | 'Hip Hop'
  | 'R&B'
  | 'Lo-Fi'
  | 'Acoustic'
  | 'Electronic'
  | 'Gospel'
  | 'Chill';

export type MusicMood =
  | 'Upbeat'
  | 'Chill'
  | 'Romantic'
  | 'Energetic'
  | 'Party'
  | 'Reflective'
  | 'Focus'
  | 'Inspirational';

export type StoryMusicStickerStyle = 'vinyl' | 'tag' | 'waveform';

export interface AttachedMusicTrack {
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl: string;
  audioUrl: string;
  clipStartSeconds: number;
  clipDurationSeconds: number;
  stickerStyle?: StoryMusicStickerStyle;
  genre?: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  genre: MusicGenre;
  mood?: MusicMood;
  durationSeconds: number;
  bpm?: number;
  coverUrl: string;
  audioUrl: string;
  clipStartSeconds?: number;
  clipDurationSeconds?: number;
  isTrending?: boolean;
  isFeatured?: boolean;
  playCount: number;
  uploadedBy?: string;
  uploaderName?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MusicFilterOptions {
  query?: string;
  genre?: MusicGenre | 'All';
  mood?: MusicMood | 'All';
  onlyTrending?: boolean;
  sortBy?: 'trending' | 'plays' | 'latest' | 'title';
}

export interface MusicUploadPayload {
  title: string;
  artist: string;
  album?: string;
  genre: MusicGenre;
  mood?: MusicMood;
  durationSeconds: number;
  bpm?: number;
  coverUrl: string;
  audioUrl: string;
  clipStartSeconds?: number;
  isFeatured?: boolean;
}

export const MUSIC_GENRES: MusicGenre[] = [
  'Afrobeats',
  'Amapiano',
  'Pop',
  'Hip Hop',
  'R&B',
  'Lo-Fi',
  'Acoustic',
  'Electronic',
  'Gospel',
  'Chill',
];

export const MUSIC_MOODS: MusicMood[] = [
  'Upbeat',
  'Chill',
  'Romantic',
  'Energetic',
  'Party',
  'Reflective',
  'Focus',
  'Inspirational',
];

export const DEFAULT_STORY_CLIP_DURATION = 15;
export const DEFAULT_POST_CLIP_DURATION = 30;

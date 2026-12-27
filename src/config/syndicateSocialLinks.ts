import type { Ionicons } from '@expo/vector-icons';

export type SyndicateSocialLink = {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Null until a verified, genuinely-confirmed official URL is supplied.
   * Never guess or invent one here - an unverified URL is worse than no
   * link at all. The component hides any entry whose url is null. */
  url: string | null;
};

// No official RON1N Syndicate social URL has been verified as of this
// sprint. Every entry below is intentionally url: null so the component
// renders nothing until a real, confirmed link is added - this list is
// the single place to add one later.
export const SYNDICATE_SOCIAL_LINKS: SyndicateSocialLink[] = [
  { id: 'x', label: 'X (Twitter)', icon: 'logo-twitter', url: null },
  { id: 'discord', label: 'Discord', icon: 'logo-discord', url: null },
  { id: 'telegram', label: 'Telegram', icon: 'paper-plane-outline', url: null },
  { id: 'website', label: 'Website', icon: 'globe-outline', url: null },
];

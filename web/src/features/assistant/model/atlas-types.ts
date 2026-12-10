export interface AtlasConversation {
  id: string;
  tripId: string | null;
  archived: boolean;
  updatedAt: string;
  compactedUntilMessageId: number;
}

/** An archived conversation of a scope; `preview` is its first traveler message. */
export interface ArchivedConversation {
  id: string;
  tripId: string | null;
  updatedAt: string;
  preview: string;
  messageCount: number;
}

export interface ArchivedConversationPage {
  items: ArchivedConversation[];
  total: number;
  page: number;
  size: number;
}

export interface QuestionBlock {
  type: 'question';
  text: string;
  mode: 'single' | 'multi';
  choices: { id: string; label: string }[];
  allowFreeText?: boolean;
}

export interface PlaceOption {
  placeId: string;
  displayName: string;
  formattedAddress?: string | null;
  /** Why the place fits the request, at most 300 characters; absent in older turns. */
  note?: string | null;
}

export interface OptionsBlock {
  type: 'options';
  text?: string;
  /** single: one pick answers at once, as for a stay; absent in older turns means multi. */
  mode?: 'single' | 'multi';
  options: PlaceOption[];
}

export type ProposalAction =
  | 'createTrip'
  | 'updateTrip'
  | 'deleteTrip'
  | 'addTraveler'
  | 'updateTraveler'
  | 'removeTraveler'
  | 'reuseTraveler'
  | 'removeSavedTraveler'
  | 'createActivity'
  | 'updateActivity'
  | 'deleteActivity'
  | 'createExpense'
  | 'updateExpense'
  | 'deleteExpense'
  | 'moveActivities'
  | 'updateProfile';

export type ProposalItemStatus =
  'pending' | 'confirmed' | 'rejected' | 'unavailable' | 'superseded';

export type JsonRecord = Record<string, unknown>;

export interface ProposalItem {
  id: string;
  status: ProposalItemStatus;
  preview: {
    command: { action: ProposalAction; args?: JsonRecord };
    before?: JsonRecord | null;
    after?: JsonRecord | null;
  };
  tripId?: string;
}

export interface ProposalBlock {
  type: 'proposal';
  id: string;
  revision: number;
  items: ProposalItem[];
}

export interface SourcesBlock {
  type: 'sources';
  sources: { title: string; url: string }[];
  /** Provider HTML shown only in the live reply; never stored. */
  searchSuggestions?: string[];
}

export interface LodgingBlock {
  type: 'lodging';
  area: string;
  arrival: string;
  departure: string;
  adults: number;
  children: number;
  rooms: number;
  queriedAt: string;
  portuguese?: boolean;
  options: LodgingOffer[];
}

export interface LodgingOffer {
  id: string;
  name: string;
  location: string | null;
  distanceKm?: number | null;
  /** Provider photo, stars, rating, and amenities; absent in older turns. */
  imageUrl?: string | null;
  stars?: number | null;
  reviewRating?: number | null;
  reviewCount?: number | null;
  amenities?: string[];
  advertiser: string;
  currency: string;
  perNight: string | null;
  perStay: string | null;
  conditions: string[];
  url: string;
}

export type ReplyBlock = QuestionBlock | OptionsBlock | ProposalBlock | SourcesBlock | LodgingBlock;

export type TurnStatus = 'pending' | 'completed' | 'failed';

export interface AtlasTurn {
  id: number;
  clientMessageId: string;
  question: string;
  answer: string | null;
  status: TurnStatus;
  createdAt: string;
  blocks: ReplyBlock[];
}

export interface AtlasHistoryPage {
  items: AtlasTurn[];
  total: number;
  page: number;
  size: number;
  compactedUntilMessageId: number;
}

export interface AtlasFocus {
  date?: string;
  activityId?: string;
}

/** fast answers sooner; deep uses slower models that reason more. */
export type AtlasMode = 'fast' | 'deep';

export type AtlasSendBody = { mode?: AtlasMode } & (
  | {
      clientMessageId: string;
      text?: string;
      choice?: { turnId: number; ids: string[] };
      focus?: AtlasFocus;
    }
  | { afterDecisionId: string }
);

export interface ProposalDecisionBody {
  decisionId: string;
  revision: number;
  action: 'confirm' | 'reject';
  itemIds: string[];
  acceptOverlaps: boolean;
}

export type UsageOperation = 'CLASSIFY' | 'PLAN' | 'SEARCH' | 'REPLY' | 'COMPACT';

/** A failure category only; the API never sends provider text. */
export type UsageFailure = 'TRUNCATED' | 'TIMEOUT' | 'PROVIDER' | 'INVALID_PLAN';

/** `estimatedCostUsd` is an estimate from configured rates, null when a call has no rate. */
export interface OperationUsage {
  operation: UsageOperation;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
  latencyMs: number;
  searches: number;
  failure: UsageFailure | null;
  estimatedCostUsd: number | null;
}

/** One turn, or one manual compaction (`messageId` and `status` null). */
export interface TurnUsage {
  messageId: number | null;
  status: 'pending' | 'completed' | 'failed' | null;
  createdAt: string;
  failure: UsageFailure | null;
  latencyMs: number;
  estimatedCostUsd: number | null;
  operations: OperationUsage[];
}

export interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  searches: number;
  latencyMs: number;
  estimatedCostUsd: number | null;
  models: string[];
}

/** `turns` come newest first. */
export interface ConversationUsage {
  totals: UsageTotals;
  turns: TurnUsage[];
}

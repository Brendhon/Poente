export interface AtlasConversation {
  id: string;
  tripId: string | null;
  archived: boolean;
  updatedAt: string;
  compactedUntilMessageId: number;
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
}

export interface OptionsBlock {
  type: 'options';
  text?: string;
  options: PlaceOption[];
}

export type ProposalAction =
  | 'createTrip'
  | 'updateTrip'
  | 'deleteTrip'
  | 'createActivity'
  | 'updateActivity'
  | 'deleteActivity'
  | 'moveActivities'
  | 'updateProfile';

export type ProposalItemStatus = 'pending' | 'confirmed' | 'rejected' | 'unavailable';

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

export type ReplyBlock = QuestionBlock | OptionsBlock | ProposalBlock | SourcesBlock;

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

export interface AtlasSendBody {
  clientMessageId: string;
  text?: string;
  choice?: { turnId: number; ids: string[] };
  focus?: AtlasFocus;
}

export interface ProposalDecisionBody {
  decisionId: string;
  revision: number;
  action: 'confirm' | 'reject';
  itemIds: string[];
  acceptOverlaps: boolean;
}

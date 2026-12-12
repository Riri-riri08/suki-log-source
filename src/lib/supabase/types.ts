// supabase/migrations/*.sql に合わせて手書きしている。
// 自動生成する場合: supabase gen types typescript --project-id <id> > このファイル

export type PlatformKind = "youtube" | "x" | "instagram" | "tiktok" | "website";
export type AccountStatus = "active" | "unsupported";
export type AccountRelation = "self" | "affiliation";
export type TabKind = "collection" | "single";
export type TabType = "人物" | "グループ" | "作品" | "ゲーム" | "チーム" | "クリエイター";
export type TabFanScope = "collection" | "self";
export type PostOrigin = "official" | "fan";
export type MilestoneSource = "manual" | "wikidata";
export type EventSource = "manual" | "ai_extracted" | "official_post" | "fan_post";

export interface Database {
  public: {
    Tables: {
      tabs: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          kind: TabKind;
          type: TabType;
          color: string;
          child_noun: string | null;
          parent_id: string | null;
          fan_posts_enabled: boolean;
          fan_scope: TabFanScope;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          kind?: TabKind;
          type?: TabType;
          color: string;
          child_noun?: string | null;
          parent_id?: string | null;
          fan_posts_enabled?: boolean;
          fan_scope?: TabFanScope;
          sort_order?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["tabs"]["Insert"]>;
        Relationships: [];
      };
      official_accounts: {
        Row: {
          id: string;
          tab_id: string;
          platform: PlatformKind;
          external_ref: string;
          display_name: string | null;
          avatar_url: string | null;
          status: AccountStatus;
          relation: AccountRelation;
          enabled: boolean;
          last_fetched_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tab_id: string;
          platform: PlatformKind;
          external_ref: string;
          display_name?: string | null;
          avatar_url?: string | null;
          status?: AccountStatus;
          relation?: AccountRelation;
          enabled?: boolean;
          last_fetched_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["official_accounts"]["Insert"]>;
        Relationships: [];
      };
      posts: {
        Row: {
          id: string;
          official_account_id: string | null;
          tab_id: string;
          platform: PlatformKind;
          external_id: string;
          origin: PostOrigin;
          author_name: string | null;
          content_text: string | null;
          media_url: string | null;
          permalink: string | null;
          posted_at: string;
          created_at: string;
          schedule_checked: boolean;
          feed_visible: boolean;
        };
        Insert: {
          id?: string;
          official_account_id?: string | null;
          tab_id: string;
          platform: PlatformKind;
          external_id: string;
          origin?: PostOrigin;
          author_name?: string | null;
          content_text?: string | null;
          media_url?: string | null;
          permalink?: string | null;
          posted_at: string;
          created_at?: string;
          schedule_checked?: boolean;
          feed_visible?: boolean;
        };
        Update: Partial<Database["public"]["Tables"]["posts"]["Insert"]>;
        Relationships: [];
      };
      api_usage: {
        Row: {
          platform: PlatformKind;
          month: string;
          reads_used: number;
        };
        Insert: {
          platform: PlatformKind;
          month: string;
          reads_used?: number;
        };
        Update: Partial<Database["public"]["Tables"]["api_usage"]["Insert"]>;
        Relationships: [];
      };
      tab_milestones: {
        Row: {
          id: string;
          tab_id: string;
          name: string;
          month: number;
          day: number;
          source: MilestoneSource;
          created_at: string;
        };
        Insert: {
          id?: string;
          tab_id: string;
          name: string;
          month: number;
          day: number;
          source?: MilestoneSource;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["tab_milestones"]["Insert"]>;
        Relationships: [];
      };
      app_settings: {
        Row: {
          user_id: string;
          fan_posts_enabled: boolean;
          notify_official: boolean;
          notify_fan: boolean;
          notify_anniversary: boolean;
          notifications_seen_at: string | null;
        };
        Insert: {
          user_id: string;
          fan_posts_enabled?: boolean;
          notify_official?: boolean;
          notify_fan?: boolean;
          notify_anniversary?: boolean;
          notifications_seen_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["app_settings"]["Insert"]>;
        Relationships: [];
      };
      saved_posts: {
        Row: {
          user_id: string;
          post_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          post_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["saved_posts"]["Insert"]>;
        Relationships: [];
      };
      tab_events: {
        Row: {
          id: string;
          tab_id: string;
          post_id: string | null;
          official_account_id: string | null;
          name: string;
          event_date: string;
          event_date_end: string | null;
          event_time: string | null;
          release_name: string | null;
          url: string | null;
          source: EventSource;
          created_at: string;
        };
        Insert: {
          id?: string;
          tab_id: string;
          post_id?: string | null;
          official_account_id?: string | null;
          name: string;
          event_date: string;
          event_date_end?: string | null;
          event_time?: string | null;
          release_name?: string | null;
          url?: string | null;
          source?: EventSource;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["tab_events"]["Insert"]>;
        Relationships: [];
      };
      vision_usage: {
        Row: {
          month: string;
          analyses_used: number;
        };
        Insert: {
          month: string;
          analyses_used?: number;
        };
        Update: Partial<Database["public"]["Tables"]["vision_usage"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

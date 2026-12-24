export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          custom_heading: string | null
          longest_streak: number
          reminder_missed_sent_on: string | null
          reminder_prompt_dismissed: boolean
          reminder_sent_on: string | null
          reminder_time: string | null
          reminder_timezone: string | null
          streak_days: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          custom_heading?: string | null
          longest_streak?: number
          reminder_missed_sent_on?: string | null
          reminder_prompt_dismissed?: boolean
          reminder_sent_on?: string | null
          reminder_time?: string | null
          reminder_timezone?: string | null
          streak_days?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          custom_heading?: string | null
          longest_streak?: number
          reminder_missed_sent_on?: string | null
          reminder_prompt_dismissed?: boolean
          reminder_sent_on?: string | null
          reminder_time?: string | null
          reminder_timezone?: string | null
          streak_days?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exercises: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          rep_range: string
          sets: number
          user_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          rep_range?: string
          sets?: number
          user_id?: string
          workout_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          rep_range?: string
          sets?: number
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercises_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          ai_summary: string | null
          ai_summary_created_at: string | null
          content: string
          created_at: string
          entry_date: string
          id: string
          mood: string | null
          photos: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          ai_summary_created_at?: string | null
          content?: string
          created_at?: string
          entry_date: string
          id?: string
          mood?: string | null
          photos?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          ai_summary?: string | null
          ai_summary_created_at?: string | null
          content?: string
          created_at?: string
          entry_date?: string
          id?: string
          mood?: string | null
          photos?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mood_playlists: {
        Row: {
          exclude_defaults: boolean
          mood: string
          playback_mode: string
          selected_ids: string[]
          songs: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          exclude_defaults?: boolean
          mood: string
          playback_mode?: string
          selected_ids?: string[]
          songs?: NonNullable<Json>
          user_id?: string
        }
        Update: {
          exclude_defaults?: boolean
          mood?: string
          playback_mode?: string
          selected_ids?: string[]
          songs?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          created_at: string
          done_exercise_ids: string[]
          finished_at: string | null
          id: string
          split_id: string
          started_at: string
          user_id: string
          workout_id: string
          workout_snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_exercise_ids?: string[]
          finished_at?: string | null
          id?: string
          split_id: string
          started_at?: string
          user_id?: string
          workout_id: string
          workout_snapshot?: Json | null
        }
        Update: {
          created_at?: string
          done_exercise_ids?: string[]
          finished_at?: string | null
          id?: string
          split_id?: string
          started_at?: string
          user_id?: string
          workout_id?: string
          workout_snapshot?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "sessions_split_id_fkey"
            columns: ["split_id"]
            isOneToOne: false
            referencedRelation: "splits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      set_logs: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          reps: number | null
          session_id: string
          set_number: number
          user_id: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          reps?: number | null
          session_id: string
          set_number: number
          user_id?: string
          weight?: number | null
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          reps?: number | null
          session_id?: string
          set_number?: number
          user_id?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "set_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_splits: {
        Row: {
          created_at: string
          share_code: string
          snapshot: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          share_code: string
          snapshot: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          share_code?: string
          snapshot?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      splits: {
        Row: {
          created_at: string
          id: string
          loop: boolean
          name: string
          share_code: string | null
          start_date: string
          sync_common_exercises: boolean
          training_days: number[]
          user_id: string
          working_days: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          loop?: boolean
          name: string
          share_code?: string | null
          start_date?: string
          sync_common_exercises?: boolean
          training_days?: number[]
          user_id?: string
          working_days?: number
        }
        Update: {
          created_at?: string
          id?: string
          loop?: boolean
          name?: string
          share_code?: string | null
          start_date?: string
          sync_common_exercises?: boolean
          training_days?: number[]
          user_id?: string
          working_days?: number
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          created_at: string
          sync_common_exercises: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          sync_common_exercises?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          sync_common_exercises?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workouts: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          split_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          split_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          split_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_split_id_fkey"
            columns: ["split_id"]
            isOneToOne: false
            referencedRelation: "splits"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      import_split: {
        Args: { _code: string; _start_date?: string }
        Returns: string
      }
      share_split: { Args: { _split_id: string }; Returns: string }
      split_snapshot: { Args: { _split_id: string }; Returns: Json }
      workout_snapshot: { Args: { _workout_id: string }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      script_drafts: {
        Row: {
          account: string
          basic_info: string
          category: string
          duration: number
          id: string
          input: NonNullable<Json>
          narration: string
          owner_id: string
          quality_check: string
          template_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account?: string
          basic_info?: string
          category?: string
          duration?: number
          id?: string
          input?: NonNullable<Json>
          narration?: string
          owner_id?: string
          quality_check?: string
          template_id?: string
          title: string
          updated_at?: string
        }
        Update: {
          account?: string
          basic_info?: string
          category?: string
          duration?: number
          id?: string
          input?: NonNullable<Json>
          narration?: string
          owner_id?: string
          quality_check?: string
          template_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      script_knowledge: {
        Row: {
          brand_exposure: string
          created_at: string
          id: string
          improvements: string
          original_text: string
          owner_id: string
          primary_type: string
          quality_issues: string
          reference_status: string
          secondary_type: string
          sequence: string
          tags: string[]
          template_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          brand_exposure?: string
          created_at?: string
          id?: string
          improvements?: string
          original_text?: string
          owner_id?: string
          primary_type?: string
          quality_issues?: string
          reference_status?: string
          secondary_type?: string
          sequence?: string
          tags?: string[]
          template_id?: string
          title: string
        }
        Update: {
          brand_exposure?: string
          created_at?: string
          id?: string
          improvements?: string
          original_text?: string
          owner_id?: string
          primary_type?: string
          quality_issues?: string
          reference_status?: string
          secondary_type?: string
          sequence?: string
          tags?: string[]
          template_id?: string
          title?: string
        }
        Relationships: []
      }
      script_request_log: {
        Row: {
          id: string
          owner_id: string
          requested_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          owner_id?: string
          requested_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          requested_at?: string
        }
        Relationships: []
      }
      script_rules: {
        Row: {
          content: string
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          content: string
          id: string
          kind: string
        }
        Update: {
          content?: string
          id?: string
          kind?: string
        }
        Relationships: []
      }
      script_templates: {
        Row: {
          case_numbers: string
          category: string
          checks: string
          conditions: string
          created_at: string
          id: string
          materials: string
          name: string
          owner_id: string | null
          structure: string
        }
        ComputedFields: never
        Insert: {
          case_numbers?: string
          category: string
          checks?: string
          conditions?: string
          created_at?: string
          id: string
          materials?: string
          name: string
          owner_id?: string | null
          structure?: string
        }
        Update: {
          case_numbers?: string
          category?: string
          checks?: string
          conditions?: string
          created_at?: string
          id?: string
          materials?: string
          name?: string
          owner_id?: string | null
          structure?: string
        }
        Relationships: []
      }
      script_versions: {
        Row: {
          basic_info: string
          created_at: string
          draft_id: string
          id: string
          narration: string
          owner_id: string
          quality_check: string
        }
        ComputedFields: never
        Insert: {
          basic_info?: string
          created_at?: string
          draft_id: string
          id?: string
          narration?: string
          owner_id?: string
          quality_check?: string
        }
        Update: {
          basic_info?: string
          created_at?: string
          draft_id?: string
          id?: string
          narration?: string
          owner_id?: string
          quality_check?: string
        }
        Relationships: [
          {
            foreignKeyName: "script_versions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "script_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_script_quota: { Args: Record<PropertyKey, never>; Returns: Json }
      save_script_draft: {
        Args: {
          p_account: string
          p_basic_info: string
          p_category: string
          p_draft_id: string
          p_duration: number
          p_input: Json
          p_narration: string
          p_quality_check: string
          p_template_id: string
          p_title: string
        }
        Returns: {
          account: string
          basic_info: string
          category: string
          duration: number
          id: string
          input: NonNullable<Json>
          narration: string
          owner_id: string
          quality_check: string
          template_id: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "script_drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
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

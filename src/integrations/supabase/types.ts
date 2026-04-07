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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      analytics_snapshots: {
        Row: {
          campaign_id: string
          conversion_rate: number | null
          conversions: number | null
          created_at: string
          date: string
          id: string
          leads_discovered: number | null
          leads_qualified: number | null
          messages_sent: number | null
          replies_received: number | null
          response_rate: number | null
        }
        Insert: {
          campaign_id: string
          conversion_rate?: number | null
          conversions?: number | null
          created_at?: string
          date?: string
          id?: string
          leads_discovered?: number | null
          leads_qualified?: number | null
          messages_sent?: number | null
          replies_received?: number | null
          response_rate?: number | null
        }
        Update: {
          campaign_id?: string
          conversion_rate?: number | null
          conversions?: number | null
          created_at?: string
          date?: string
          id?: string
          leads_discovered?: number | null
          leads_qualified?: number | null
          messages_sent?: number | null
          replies_received?: number | null
          response_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "analytics_snapshots_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          created_at: string
          id: string
          logo_url: string | null
          name: string
          signup_target: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          logo_url?: string | null
          name: string
          signup_target?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          logo_url?: string | null
          name?: string
          signup_target?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      campaigns: {
        Row: {
          brand_id: string
          created_at: string
          created_by: string | null
          daily_limit: number
          end_date: string | null
          icp_definition: string | null
          id: string
          name: string
          platform: Database["public"]["Enums"]["platform_type"]
          signup_target: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["campaign_status"]
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          created_by?: string | null
          daily_limit?: number
          end_date?: string | null
          icp_definition?: string | null
          id?: string
          name: string
          platform: Database["public"]["Enums"]["platform_type"]
          signup_target?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["campaign_status"]
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          created_by?: string | null
          daily_limit?: number
          end_date?: string | null
          icp_definition?: string | null
          id?: string
          name?: string
          platform?: Database["public"]["Enums"]["platform_type"]
          signup_target?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["campaign_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          archived_reason: string | null
          assigned_to: string | null
          brand_id: string
          campaign_id: string
          company_name: string | null
          converted_date: string | null
          created_at: string
          discovery_date: string
          full_name: string | null
          handle: string | null
          id: string
          last_contact_date: string | null
          messages_sent_count: number | null
          next_followup_date: string | null
          notes: string | null
          platform: Database["public"]["Enums"]["platform_type"]
          reply_received: boolean | null
          score: number | null
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          archived_reason?: string | null
          assigned_to?: string | null
          brand_id: string
          campaign_id: string
          company_name?: string | null
          converted_date?: string | null
          created_at?: string
          discovery_date?: string
          full_name?: string | null
          handle?: string | null
          id?: string
          last_contact_date?: string | null
          messages_sent_count?: number | null
          next_followup_date?: string | null
          notes?: string | null
          platform: Database["public"]["Enums"]["platform_type"]
          reply_received?: boolean | null
          score?: number | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          archived_reason?: string | null
          assigned_to?: string | null
          brand_id?: string
          campaign_id?: string
          company_name?: string | null
          converted_date?: string | null
          created_at?: string
          discovery_date?: string
          full_name?: string | null
          handle?: string | null
          id?: string
          last_contact_date?: string | null
          messages_sent_count?: number | null
          next_followup_date?: string | null
          notes?: string | null
          platform?: Database["public"]["Enums"]["platform_type"]
          reply_received?: boolean | null
          score?: number | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      messages_log: {
        Row: {
          created_at: string
          id: string
          lead_id: string
          reply_content: string | null
          sent_at: string | null
          sent_by: string | null
          status: Database["public"]["Enums"]["message_status"]
          template_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          lead_id: string
          reply_content?: string | null
          sent_at?: string | null
          sent_by?: string | null
          status?: Database["public"]["Enums"]["message_status"]
          template_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          lead_id?: string
          reply_content?: string | null
          sent_at?: string | null
          sent_by?: string | null
          status?: Database["public"]["Enums"]["message_status"]
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_log_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_log_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      outreach_accounts: {
        Row: {
          brand_id: string
          created_at: string
          credentials_encrypted: string | null
          handle: string
          id: string
          platform: Database["public"]["Enums"]["platform_type"]
          status: string
          updated_at: string
        }
        Insert: {
          brand_id: string
          created_at?: string
          credentials_encrypted?: string | null
          handle: string
          id?: string
          platform: Database["public"]["Enums"]["platform_type"]
          status?: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          created_at?: string
          credentials_encrypted?: string | null
          handle?: string
          id?: string
          platform?: Database["public"]["Enums"]["platform_type"]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outreach_accounts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      templates: {
        Row: {
          active: boolean | null
          approved_at: string | null
          approved_by: string | null
          body: string
          campaign_id: string
          created_at: string
          cta: string | null
          id: string
          subject: string | null
          template_type: Database["public"]["Enums"]["template_type"]
          updated_at: string
          variant: string | null
        }
        Insert: {
          active?: boolean | null
          approved_at?: string | null
          approved_by?: string | null
          body: string
          campaign_id: string
          created_at?: string
          cta?: string | null
          id?: string
          subject?: string | null
          template_type?: Database["public"]["Enums"]["template_type"]
          updated_at?: string
          variant?: string | null
        }
        Update: {
          active?: boolean | null
          approved_at?: string | null
          approved_by?: string | null
          body?: string
          campaign_id?: string
          created_at?: string
          cta?: string | null
          id?: string
          subject?: string | null
          template_type?: Database["public"]["Enums"]["template_type"]
          updated_at?: string
          variant?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "templates_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "growth_manager" | "operator"
      campaign_status: "draft" | "active" | "paused" | "completed"
      lead_status:
        | "DISC"
        | "QUAL"
        | "HREV"
        | "OUTD"
        | "RPLD"
        | "DEMO"
        | "CONV"
        | "NORSP"
        | "ARCH"
      message_status: "queued" | "sent" | "delivered" | "replied" | "failed"
      platform_type: "instagram" | "tiktok" | "linkedin" | "email" | "whatsapp"
      template_type: "day1" | "day3" | "day7"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "growth_manager", "operator"],
      campaign_status: ["draft", "active", "paused", "completed"],
      lead_status: [
        "DISC",
        "QUAL",
        "HREV",
        "OUTD",
        "RPLD",
        "DEMO",
        "CONV",
        "NORSP",
        "ARCH",
      ],
      message_status: ["queued", "sent", "delivered", "replied", "failed"],
      platform_type: ["instagram", "tiktok", "linkedin", "email", "whatsapp"],
      template_type: ["day1", "day3", "day7"],
    },
  },
} as const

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
      apple_wallet_registrations: {
        Row: {
          card_id: string
          created_at: string
          device_library_identifier: string
          id: string
          pass_type_identifier: string
          push_token: string
          serial_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          device_library_identifier: string
          id?: string
          pass_type_identifier: string
          push_token: string
          serial_number: string
          updated_at?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          device_library_identifier?: string
          id?: string
          pass_type_identifier?: string
          push_token?: string
          serial_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "apple_wallet_registrations_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "loyalty_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_sessions: {
        Row: {
          created_at: string
          customer_id: string
          expires_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_sessions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          last_seen_at: string | null
          locale: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          last_seen_at?: string | null
          locale?: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          last_seen_at?: string | null
          locale?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_cards: {
        Row: {
          apple_wallet_auth_token: string | null
          apple_wallet_serial_number: string | null
          created_at: string
          customer_id: string | null
          google_wallet_object_id: string | null
          id: string
          last_visit_at: string | null
          merchant_id: string
          rewards_available: number
          rewards_redeemed: number
          stamps_count: number
          status: string
          token: string
          total_stamps_lifetime: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apple_wallet_auth_token?: string | null
          apple_wallet_serial_number?: string | null
          created_at?: string
          customer_id?: string | null
          google_wallet_object_id?: string | null
          id?: string
          last_visit_at?: string | null
          merchant_id: string
          rewards_available?: number
          rewards_redeemed?: number
          stamps_count?: number
          status?: string
          token?: string
          total_stamps_lifetime?: number
          updated_at?: string
        }
        Update: {
          apple_wallet_auth_token?: string | null
          apple_wallet_serial_number?: string | null
          created_at?: string
          customer_id?: string | null
          google_wallet_object_id?: string | null
          id?: string
          last_visit_at?: string | null
          merchant_id?: string
          rewards_available?: number
          rewards_redeemed?: number
          stamps_count?: number
          status?: string
          token?: string
          total_stamps_lifetime?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_cards_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_cards_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_members: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          merchant_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          merchant_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          merchant_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_members_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_payments: {
        Row: {
          amount_cents: number
          created_at: string
          created_by: string | null
          currency: string
          id: string
          merchant_id: string
          note: string | null
          paid_at: string | null
          period_end: string | null
          period_start: string | null
          reference: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          merchant_id: string
          note?: string | null
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          merchant_id?: string
          note?: string | null
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchant_payments_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      merchant_secrets: {
        Row: {
          merchant_id: string
          qr_secret: string
          rotated_at: string
        }
        ComputedFields: never
        Insert: {
          merchant_id: string
          qr_secret?: string
          rotated_at?: string
        }
        Update: {
          merchant_id?: string
          qr_secret?: string
          rotated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchant_secrets_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: true
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      merchants: {
        Row: {
          accent_color: string
          address: string | null
          apple_pass_type_id: string | null
          category: string | null
          city: string | null
          country: string
          created_at: string
          google_review_url: string | null
          google_wallet_class_id: string | null
          id: string
          logo_url: string | null
          name: string
          phone: string | null
          postal_code: string | null
          primary_color: string
          reward_description: string | null
          reward_title: string
          slug: string
          stamp_target: number
          status: string
          text_color: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          address?: string | null
          apple_pass_type_id?: string | null
          category?: string | null
          city?: string | null
          country?: string
          created_at?: string
          google_review_url?: string | null
          google_wallet_class_id?: string | null
          id?: string
          logo_url?: string | null
          name: string
          phone?: string | null
          postal_code?: string | null
          primary_color?: string
          reward_description?: string | null
          reward_title?: string
          slug: string
          stamp_target?: number
          status?: string
          text_color?: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          accent_color?: string
          address?: string | null
          apple_pass_type_id?: string | null
          category?: string | null
          city?: string | null
          country?: string
          created_at?: string
          google_review_url?: string | null
          google_wallet_class_id?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          postal_code?: string | null
          primary_color?: string
          reward_description?: string | null
          reward_title?: string
          slug?: string
          stamp_target?: number
          status?: string
          text_color?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      passkey_credentials: {
        Row: {
          backed_up: boolean
          counter: number
          created_at: string
          credential_id: string
          customer_id: string
          device_type: string | null
          friendly_name: string | null
          id: string
          last_used_at: string | null
          public_key: string
          transports: string[] | null
        }
        ComputedFields: never
        Insert: {
          backed_up?: boolean
          counter?: number
          created_at?: string
          credential_id: string
          customer_id: string
          device_type?: string | null
          friendly_name?: string | null
          id?: string
          last_used_at?: string | null
          public_key: string
          transports?: string[] | null
        }
        Update: {
          backed_up?: boolean
          counter?: number
          created_at?: string
          credential_id?: string
          customer_id?: string
          device_type?: string | null
          friendly_name?: string | null
          id?: string
          last_used_at?: string | null
          public_key?: string
          transports?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "passkey_credentials_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_platform_admin: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_platform_admin?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_platform_admin?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      stamp_events: {
        Row: {
          actor_user_id: string | null
          card_id: string
          created_at: string
          event_type: string
          id: string
          idempotency_key: string | null
          merchant_id: string
          note: string | null
          rewards_after: number
          rewards_delta: number
          source: string
          stamps_after: number
          stamps_delta: number
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          card_id: string
          created_at?: string
          event_type: string
          id?: string
          idempotency_key?: string | null
          merchant_id: string
          note?: string | null
          rewards_after: number
          rewards_delta?: number
          source?: string
          stamps_after: number
          stamps_delta?: number
        }
        Update: {
          actor_user_id?: string | null
          card_id?: string
          created_at?: string
          event_type?: string
          id?: string
          idempotency_key?: string | null
          merchant_id?: string
          note?: string | null
          rewards_after?: number
          rewards_delta?: number
          source?: string
          stamps_after?: number
          stamps_delta?: number
        }
        Relationships: [
          {
            foreignKeyName: "stamp_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_events_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "loyalty_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stamp_events_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: false
            referencedRelation: "merchants"
            referencedColumns: ["id"]
          },
        ]
      }
      webauthn_challenges: {
        Row: {
          challenge: string
          created_at: string
          customer_id: string | null
          expires_at: string
          id: string
          metadata: NonNullable<Json>
          purpose: string
          rp_id: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          challenge: string
          created_at?: string
          customer_id?: string | null
          expires_at?: string
          id?: string
          metadata?: NonNullable<Json>
          purpose: string
          rp_id?: string | null
          used_at?: string | null
        }
        Update: {
          challenge?: string
          created_at?: string
          customer_id?: string | null
          expires_at?: string
          id?: string
          metadata?: NonNullable<Json>
          purpose?: string
          rp_id?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "webauthn_challenges_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_stamp_event: {
        Args: {
          p_amount?: number
          p_card_id: string
          p_event_type: string
          p_idempotency_key?: string
          p_note?: string
          p_source?: string
        }
        Returns: Json
      }
      cleanup_expired_auth_records: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      is_merchant_member: {
        Args: { p_merchant_id: string; p_roles?: string[] }
        Returns: boolean
      }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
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

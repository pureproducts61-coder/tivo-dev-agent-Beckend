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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_constitution: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          notes: string | null
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          updated_at?: string
          version: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      ai_variables: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_secret: boolean
          key: string
          updated_at: string
          user_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_secret?: boolean
          key: string
          updated_at?: string
          user_id: string
          value?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_secret?: boolean
          key?: string
          updated_at?: string
          user_id?: string
          value?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor: string
          created_at: string
          details: NonNullable<Json>
          id: string
          ip: string | null
          target: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          ip?: string | null
          target?: string | null
          tenant_id?: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          ip?: string | null
          target?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      backup_runs: {
        Row: {
          created_at: string
          destination: string | null
          error: string | null
          id: string
          payload: NonNullable<Json>
          size_bytes: number | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination?: string | null
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          size_bytes?: number | null
          status?: string
          tenant_id?: string
        }
        Update: {
          created_at?: string
          destination?: string | null
          error?: string | null
          id?: string
          payload?: NonNullable<Json>
          size_bytes?: number | null
          status?: string
          tenant_id?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cost_tracking: {
        Row: {
          cost_usd: number
          created_at: string
          id: string
          metadata: NonNullable<Json>
          model: string | null
          provider: string
          tenant_id: string
          tokens_in: number
          tokens_out: number
        }
        ComputedFields: never
        Insert: {
          cost_usd?: number
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          model?: string | null
          provider: string
          tenant_id?: string
          tokens_in?: number
          tokens_out?: number
        }
        Update: {
          cost_usd?: number
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          model?: string | null
          provider?: string
          tenant_id?: string
          tokens_in?: number
          tokens_out?: number
        }
        Relationships: []
      }
      credential_history: {
        Row: {
          action: string
          actor: string
          created_at: string
          id: string
          key_name: string
          new_preview: string | null
          notes: string | null
          old_preview: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string
          created_at?: string
          id?: string
          key_name: string
          new_preview?: string | null
          notes?: string | null
          old_preview?: string | null
          tenant_id?: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          id?: string
          key_name?: string
          new_preview?: string | null
          notes?: string | null
          old_preview?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      email_commands: {
        Row: {
          body: string | null
          created_at: string
          from_email: string
          id: string
          parsed_action: string | null
          processed_at: string | null
          response: string | null
          status: string
          subject: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          from_email: string
          id?: string
          parsed_action?: string | null
          processed_at?: string | null
          response?: string | null
          status?: string
          subject?: string | null
          tenant_id?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          from_email?: string
          id?: string
          parsed_action?: string | null
          processed_at?: string | null
          response?: string | null
          status?: string
          subject?: string | null
          tenant_id?: string
        }
        Relationships: []
      }
      execution_events: {
        Row: {
          capability: string | null
          conversation_id: string | null
          created_at: string
          id: string
          message: string | null
          meta: NonNullable<Json>
          project_id: string | null
          runtime: string | null
          task_id: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          capability?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          message?: string | null
          meta?: NonNullable<Json>
          project_id?: string | null
          runtime?: string | null
          task_id?: string | null
          type: string
          user_id?: string
        }
        Update: {
          capability?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          message?: string | null
          meta?: NonNullable<Json>
          project_id?: string | null
          runtime?: string | null
          task_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "execution_events_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "execution_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      job_queue: {
        Row: {
          attempts: number
          claimed_by: string | null
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          kind: string
          max_attempts: number
          payload: NonNullable<Json>
          priority: number
          result: Json | null
          started_at: string | null
          status: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_by?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          kind: string
          max_attempts?: number
          payload?: NonNullable<Json>
          priority?: number
          result?: Json | null
          started_at?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          claimed_by?: string | null
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          kind?: string
          max_attempts?: number
          payload?: NonNullable<Json>
          priority?: number
          result?: Json | null
          started_at?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      kill_switch_state: {
        Row: {
          daily_budget_usd: number
          external_apis_enabled: boolean
          id: string
          monthly_budget_usd: number
          public_login_enabled: boolean
          reason: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          daily_budget_usd?: number
          external_apis_enabled?: boolean
          id?: string
          monthly_budget_usd?: number
          public_login_enabled?: boolean
          reason?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          daily_budget_usd?: number
          external_apis_enabled?: boolean
          id?: string
          monthly_budget_usd?: number
          public_login_enabled?: boolean
          reason?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      memory_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          tenant_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          tenant_id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      model_registry: {
        Row: {
          architecture: string | null
          capabilities: string[]
          checksum: string | null
          context_window: number | null
          created_at: string
          description: string | null
          display_name: string | null
          download_url: string | null
          format: string | null
          id: string
          installed: boolean
          is_active: boolean
          metadata: NonNullable<Json>
          model_identifier: string | null
          name: string
          parameter_size: string | null
          platforms: string[]
          provider: string
          quantization: string | null
          recommended_ram_mb: number | null
          required_ram_mb: number | null
          size_bytes: number | null
          source_kind: string
          source_url: string | null
          status: string
          storage_path: string | null
          supported_runtimes: string[]
          tenant_id: string
          updated_at: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          architecture?: string | null
          capabilities?: string[]
          checksum?: string | null
          context_window?: number | null
          created_at?: string
          description?: string | null
          display_name?: string | null
          download_url?: string | null
          format?: string | null
          id?: string
          installed?: boolean
          is_active?: boolean
          metadata?: NonNullable<Json>
          model_identifier?: string | null
          name: string
          parameter_size?: string | null
          platforms?: string[]
          provider: string
          quantization?: string | null
          recommended_ram_mb?: number | null
          required_ram_mb?: number | null
          size_bytes?: number | null
          source_kind?: string
          source_url?: string | null
          status?: string
          storage_path?: string | null
          supported_runtimes?: string[]
          tenant_id?: string
          updated_at?: string
          version?: string | null
        }
        Update: {
          architecture?: string | null
          capabilities?: string[]
          checksum?: string | null
          context_window?: number | null
          created_at?: string
          description?: string | null
          display_name?: string | null
          download_url?: string | null
          format?: string | null
          id?: string
          installed?: boolean
          is_active?: boolean
          metadata?: NonNullable<Json>
          model_identifier?: string | null
          name?: string
          parameter_size?: string | null
          platforms?: string[]
          provider?: string
          quantization?: string | null
          recommended_ram_mb?: number | null
          required_ram_mb?: number | null
          size_bytes?: number | null
          source_kind?: string
          source_url?: string | null
          status?: string
          storage_path?: string | null
          supported_runtimes?: string[]
          tenant_id?: string
          updated_at?: string
          version?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          level: string
          message: string
          metadata: NonNullable<Json>
          read_at: string | null
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level?: string
          message?: string
          metadata?: NonNullable<Json>
          read_at?: string | null
          tenant_id?: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          message?: string
          metadata?: NonNullable<Json>
          read_at?: string | null
          tenant_id?: string
          title?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          id: string
          payment_method: string
          reviewed_at: string | null
          status: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          id?: string
          payment_method?: string
          reviewed_at?: string | null
          status?: string
          transaction_id: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          id?: string
          payment_method?: string
          reviewed_at?: string | null
          status?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          credits: number
          display_name: string | null
          id: string
          is_blocked: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits?: number
          display_name?: string | null
          id?: string
          is_blocked?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          credits?: number
          display_name?: string | null
          id?: string
          is_blocked?: boolean
          user_id?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          build_metadata: Json | null
          build_status: string | null
          created_at: string
          description: string | null
          files: Json | null
          id: string
          installer_url: string | null
          last_build_log: string | null
          name: string
          public_url: string | null
          repo_url: string | null
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
          version_history: Json | null
        }
        ComputedFields: never
        Insert: {
          build_metadata?: Json | null
          build_status?: string | null
          created_at?: string
          description?: string | null
          files?: Json | null
          id?: string
          installer_url?: string | null
          last_build_log?: string | null
          name: string
          public_url?: string | null
          repo_url?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id: string
          version_history?: Json | null
        }
        Update: {
          build_metadata?: Json | null
          build_status?: string | null
          created_at?: string
          description?: string | null
          files?: Json | null
          id?: string
          installer_url?: string | null
          last_build_log?: string | null
          name?: string
          public_url?: string | null
          repo_url?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
          version_history?: Json | null
        }
        Relationships: []
      }
      proposed_changes: {
        Row: {
          applied_at: string | null
          change_type: string
          created_at: string
          description: string
          id: string
          payload: NonNullable<Json>
          reviewed_at: string | null
          reviewed_by: string | null
          risk_level: string
          rollback_data: Json | null
          status: string
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          change_type?: string
          created_at?: string
          description?: string
          id?: string
          payload?: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_level?: string
          rollback_data?: Json | null
          status?: string
          tenant_id?: string
          title: string
        }
        Update: {
          applied_at?: string | null
          change_type?: string
          created_at?: string
          description?: string
          id?: string
          payload?: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_level?: string
          rollback_data?: Json | null
          status?: string
          tenant_id?: string
          title?: string
        }
        Relationships: []
      }
      runtime_connections: {
        Row: {
          auth_type: string
          capabilities: string[]
          created_at: string
          credential_key: string | null
          enabled: boolean
          endpoint: string
          id: string
          metadata: NonNullable<Json>
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_type?: string
          capabilities?: string[]
          created_at?: string
          credential_key?: string | null
          enabled?: boolean
          endpoint: string
          id?: string
          metadata?: NonNullable<Json>
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          auth_type?: string
          capabilities?: string[]
          created_at?: string
          credential_key?: string | null
          enabled?: boolean
          endpoint?: string
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      security_events: {
        Row: {
          blocked: boolean
          created_at: string
          id: string
          payload: NonNullable<Json>
          severity: string
          source_ip: string | null
          tenant_id: string
          threat_type: string
        }
        ComputedFields: never
        Insert: {
          blocked?: boolean
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          severity?: string
          source_ip?: string | null
          tenant_id?: string
          threat_type: string
        }
        Update: {
          blocked?: boolean
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          severity?: string
          source_ip?: string | null
          tenant_id?: string
          threat_type?: string
        }
        Relationships: []
      }
      system_credentials: {
        Row: {
          created_at: string
          description: string
          id: string
          is_active: boolean
          key_name: string
          tenant_id: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          key_name: string
          tenant_id?: string
          updated_at?: string
          value?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          key_name?: string
          tenant_id?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      system_map: {
        Row: {
          id: string
          kind: string
          metadata: NonNullable<Json>
          name: string
          path: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          metadata?: NonNullable<Json>
          name: string
          path?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          id?: string
          kind?: string
          metadata?: NonNullable<Json>
          name?: string
          path?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_memory: {
        Row: {
          content: string
          created_at: string
          embedding: Json | null
          id: string
          importance: number
          kind: string
          metadata: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          embedding?: Json | null
          id?: string
          importance?: number
          kind?: string
          metadata?: NonNullable<Json>
          tenant_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          embedding?: Json | null
          id?: string
          importance?: number
          kind?: string
          metadata?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: []
      }
      system_snapshots: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          label: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          label: string
          tenant_id?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          label?: string
          tenant_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      super_admin_set_profile_flags: {
        Args: { _credits?: number; _is_blocked?: boolean; _user_id: string }
        Returns: {
          created_at: string
          credits: number
          display_name: string | null
          id: string
          is_blocked: boolean
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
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

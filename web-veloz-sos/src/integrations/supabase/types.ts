/* eslint-disable */
// AUTO-GENERATED — DO NOT EDIT
// Run migrations to regenerate.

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
      county_payments: {
        Row: {
          amount: number
          county_tenant_id: string
          created_at: string
          for_month: string
          id: string
          label: string
          received_date: string
          recorded_by: string | null
          reference: string | null
          state_tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          county_tenant_id: string
          created_at?: string
          for_month: string
          id?: string
          label?: string
          received_date?: string
          recorded_by?: string | null
          reference?: string | null
          state_tenant_id: string
        }
        Update: {
          amount?: number
          county_tenant_id?: string
          created_at?: string
          for_month?: string
          id?: string
          label?: string
          received_date?: string
          recorded_by?: string | null
          reference?: string | null
          state_tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "county_payments_county_tenant_id_fkey"
            columns: ["county_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "county_payments_state_tenant_id_fkey"
            columns: ["state_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dispatches: {
        Row: {
          accepted_at: string | null
          created_at: string
          expires_at: string
          id: string
          incident_id: string
          round: number
          status: string
          token: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          incident_id: string
          round?: number
          status?: string
          token?: string
          vendor_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          incident_id?: string
          round?: number
          status?: string
          token?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispatches_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispatches_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          amount: number
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          description: string
          id: string
          incident_id: string
          part_photo_path: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          incident_id: string
          part_photo_path?: string | null
          vendor_id?: string | null
        }
        Update: {
          amount?: number
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          incident_id?: string
          part_photo_path?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estimates_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      incident_logs: {
        Row: {
          actor: string | null
          created_at: string
          id: string
          incident_id: string
          message: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          id?: string
          incident_id: string
          message: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          id?: string
          incident_id?: string
          message?: string
        }
        Relationships: [
          {
            foreignKeyName: "incident_logs_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
        ]
      }
      incidents: {
        Row: {
          accuracy_m: number | null
          assigned_patrol_id: string | null
          assigned_vendor_id: string | null
          captured_at: string | null
          cleared_at: string | null
          client_id: string | null
          created_at: string
          dispatch_fee_amount: number | null
          dispatch_fee_status: string
          driver_id: string | null
          driver_name: string | null
          driver_phone: string | null
          driver_tier: string | null
          eta_at: string | null
          gps_verified: boolean
          has_trailer: boolean | null
          heading_deg: number | null
          highway: string | null
          id: string
          issue_type: string | null
          lat: number | null
          lng: number | null
          milepost: string | null
          phone_verified: boolean
          speed_mps: number | null
          status: string
          stripe_payment_intent_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy_m?: number | null
          assigned_patrol_id?: string | null
          assigned_vendor_id?: string | null
          captured_at?: string | null
          cleared_at?: string | null
          client_id?: string | null
          created_at?: string
          dispatch_fee_amount?: number | null
          dispatch_fee_status?: string
          driver_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          driver_tier?: string | null
          eta_at?: string | null
          gps_verified?: boolean
          has_trailer?: boolean | null
          heading_deg?: number | null
          highway?: string | null
          id?: string
          issue_type?: string | null
          lat?: number | null
          lng?: number | null
          milepost?: string | null
          phone_verified?: boolean
          speed_mps?: number | null
          status?: string
          stripe_payment_intent_id?: string | null
          tenant_id: string
        }
        Update: {
          accuracy_m?: number | null
          assigned_patrol_id?: string | null
          assigned_vendor_id?: string | null
          captured_at?: string | null
          cleared_at?: string | null
          client_id?: string | null
          created_at?: string
          dispatch_fee_amount?: number | null
          dispatch_fee_status?: string
          driver_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          driver_tier?: string | null
          eta_at?: string | null
          gps_verified?: boolean
          has_trailer?: boolean | null
          heading_deg?: number | null
          highway?: string | null
          id?: string
          issue_type?: string | null
          lat?: number | null
          lng?: number | null
          milepost?: string | null
          phone_verified?: boolean
          speed_mps?: number | null
          status?: string
          stripe_payment_intent_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "incidents_assigned_patrol_id_fkey"
            columns: ["assigned_patrol_id"]
            isOneToOne: false
            referencedRelation: "patrol_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidents_assigned_vendor_id_fkey"
            columns: ["assigned_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidents_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          id: string
          role: string
          tenant_id: string | null
          token: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          expires_at?: string
          id?: string
          role: string
          tenant_id?: string | null
          token?: string
          vendor_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          id?: string
          role?: string
          tenant_id?: string | null
          token?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      mutual_aid_events: {
        Row: {
          active: boolean
          county_tenant_ids: string[]
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          reason: string
          starts_at: string
          state_tenant_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          county_tenant_ids: string[]
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          reason: string
          starts_at?: string
          state_tenant_id: string
        }
        Update: {
          active?: boolean
          county_tenant_ids?: string[]
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          reason?: string
          starts_at?: string
          state_tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mutual_aid_events_state_tenant_id_fkey"
            columns: ["state_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      mutual_aid_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          event_id: string
          from_tenant_id: string
          id: string
          incident_id: string | null
          patrol_unit_id: string
          status: string
          to_tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          event_id: string
          from_tenant_id: string
          id?: string
          incident_id?: string | null
          patrol_unit_id: string
          status?: string
          to_tenant_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          event_id?: string
          from_tenant_id?: string
          id?: string
          incident_id?: string | null
          patrol_unit_id?: string
          status?: string
          to_tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mutual_aid_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "mutual_aid_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mutual_aid_requests_from_tenant_id_fkey"
            columns: ["from_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mutual_aid_requests_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mutual_aid_requests_patrol_unit_id_fkey"
            columns: ["patrol_unit_id"]
            isOneToOne: false
            referencedRelation: "patrol_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mutual_aid_requests_to_tenant_id_fkey"
            columns: ["to_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      patrol_units: {
        Row: {
          area_label: string | null
          created_at: string
          driver_id: string | null
          id: string
          lat: number | null
          lng: number | null
          name: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          area_label?: string | null
          created_at?: string
          driver_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          status?: string
          tenant_id: string
        }
        Update: {
          area_label?: string | null
          created_at?: string
          driver_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "patrol_units_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patrol_units_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          email_verified: boolean
          full_name: string | null
          has_trailer_default: boolean
          id: string
          patrol_unit_id: string | null
          phone: string | null
          role: string
          tenant_id: string | null
          truck_class: string | null
          vehicle_type: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          email_verified?: boolean
          full_name?: string | null
          has_trailer_default?: boolean
          id: string
          patrol_unit_id?: string | null
          phone?: string | null
          role: string
          tenant_id?: string | null
          truck_class?: string | null
          vehicle_type?: string | null
          vendor_id?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          email_verified?: boolean
          full_name?: string | null
          has_trailer_default?: boolean
          id?: string
          patrol_unit_id?: string | null
          phone?: string | null
          role?: string
          tenant_id?: string | null
          truck_class?: string | null
          vehicle_type?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_patrol_fk"
            columns: ["patrol_unit_id"]
            isOneToOne: false
            referencedRelation: "patrol_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_vendor_fk"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_entries: {
        Row: {
          created_at: string
          id: string
          position: number
          tenant_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          position: number
          tenant_id: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          tenant_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotation_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_entries_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          base_monthly: number | null
          billing_type: string | null
          card_brand: string | null
          card_last4: string | null
          corridor_bounds: Json | null
          created_at: string
          default_payment_method: string | null
          flat_monthly: number | null
          id: string
          label: string | null
          monthly_sub_rate: number
          name: string
          parent_tenant_id: string | null
          payment_terms_days: number
          per_county_fee_veloz: number | null
          po_number: string | null
          setup_fee: number
          setup_fee_invoiced: boolean
          state_code: string | null
          status: string
          stripe_customer_id: string | null
          tenant_type: string
          vesn_overflow_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          base_monthly?: number | null
          billing_type?: string | null
          card_brand?: string | null
          card_last4?: string | null
          corridor_bounds?: Json | null
          created_at?: string
          default_payment_method?: string | null
          flat_monthly?: number | null
          id?: string
          label?: string | null
          monthly_sub_rate?: number
          name: string
          parent_tenant_id?: string | null
          payment_terms_days?: number
          per_county_fee_veloz?: number | null
          po_number?: string | null
          setup_fee?: number
          setup_fee_invoiced?: boolean
          state_code?: string | null
          status?: string
          stripe_customer_id?: string | null
          tenant_type: string
          vesn_overflow_enabled?: boolean
        }
        Update: {
          base_monthly?: number | null
          billing_type?: string | null
          card_brand?: string | null
          card_last4?: string | null
          corridor_bounds?: Json | null
          created_at?: string
          default_payment_method?: string | null
          flat_monthly?: number | null
          id?: string
          label?: string | null
          monthly_sub_rate?: number
          name?: string
          parent_tenant_id?: string | null
          payment_terms_days?: number
          per_county_fee_veloz?: number | null
          po_number?: string | null
          setup_fee?: number
          setup_fee_invoiced?: boolean
          state_code?: string | null
          status?: string
          stripe_customer_id?: string | null
          tenant_type?: string
          vesn_overflow_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tenants_parent_tenant_id_fkey"
            columns: ["parent_tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      velozos_messages: {
        Row: {
          body: string | null
          channel: string
          created_at: string
          dispatch_id: string | null
          id: string
          incident_id: string
          kind: string
          payload: NonNullable<Json>
          recipient_label: string | null
          sender_label: string | null
          sender_profile_id: string | null
          sms_status: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          channel?: string
          created_at?: string
          dispatch_id?: string | null
          id?: string
          incident_id: string
          kind?: string
          payload?: NonNullable<Json>
          recipient_label?: string | null
          sender_label?: string | null
          sender_profile_id?: string | null
          sms_status?: string
          vendor_id?: string | null
        }
        Update: {
          body?: string | null
          channel?: string
          created_at?: string
          dispatch_id?: string | null
          id?: string
          incident_id?: string
          kind?: string
          payload?: NonNullable<Json>
          recipient_label?: string | null
          sender_label?: string | null
          sender_profile_id?: string | null
          sms_status?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "velozos_messages_dispatch_id_fkey"
            columns: ["dispatch_id"]
            isOneToOne: false
            referencedRelation: "dispatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "velozos_messages_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "velozos_messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "velozos_messages_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          incident_id: string
          method: string
          paid_at: string | null
          recorded_by: string
          reference: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          incident_id: string
          method: string
          paid_at?: string | null
          recorded_by?: string
          reference?: string | null
          vendor_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          incident_id?: string
          method?: string
          paid_at?: string | null
          recorded_by?: string
          reference?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_payments_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_payments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_submissions: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          hq_note: string | null
          id: string
          identity_confirmed: boolean
          identity_note: string | null
          private_token: string
          status: string
          updated_at: string
          vendor_id: string | null
          vesn_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          hq_note?: string | null
          id?: string
          identity_confirmed?: boolean
          identity_note?: string | null
          private_token?: string
          status?: string
          updated_at?: string
          vendor_id?: string | null
          vesn_id?: string | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          hq_note?: string | null
          id?: string
          identity_confirmed?: boolean
          identity_note?: string | null
          private_token?: string
          status?: string
          updated_at?: string
          vendor_id?: string | null
          vesn_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_submissions_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          auto_liability_1m: boolean
          can_tow_attached_trailer: boolean
          city: string | null
          coi_expiry: string | null
          coi_path: string | null
          company_name: string
          coverage_radius_miles: number
          created_at: string
          general_liability_1m: boolean
          id: string
          identity_confirmed: boolean
          identity_note: string | null
          lat: number | null
          lng: number | null
          locked_rate_card: Json | null
          onhook_cargo_100k: boolean | null
          phone: string | null
          service_types: string[]
          sms_consent: boolean
          sms_opt_out: boolean
          state: string | null
          status: string
          updated_at: string
          vehicle_tier: string
          vesn_id: string | null
          w9_path: string | null
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          auto_liability_1m?: boolean
          can_tow_attached_trailer?: boolean
          city?: string | null
          coi_expiry?: string | null
          coi_path?: string | null
          company_name: string
          coverage_radius_miles?: number
          created_at?: string
          general_liability_1m?: boolean
          id?: string
          identity_confirmed?: boolean
          identity_note?: string | null
          lat?: number | null
          lng?: number | null
          locked_rate_card?: Json | null
          onhook_cargo_100k?: boolean | null
          phone?: string | null
          service_types?: string[]
          sms_consent?: boolean
          sms_opt_out?: boolean
          state?: string | null
          status?: string
          updated_at?: string
          vehicle_tier?: string
          vesn_id?: string | null
          w9_path?: string | null
          zip?: string | null
        }
        Update: {
          auto_liability_1m?: boolean
          can_tow_attached_trailer?: boolean
          city?: string | null
          coi_expiry?: string | null
          coi_path?: string | null
          company_name?: string
          coverage_radius_miles?: number
          created_at?: string
          general_liability_1m?: boolean
          id?: string
          identity_confirmed?: boolean
          identity_note?: string | null
          lat?: number | null
          lng?: number | null
          locked_rate_card?: Json | null
          onhook_cargo_100k?: boolean | null
          phone?: string | null
          service_types?: string[]
          sms_consent?: boolean
          sms_opt_out?: boolean
          state?: string | null
          status?: string
          updated_at?: string
          vehicle_tier?: string
          vesn_id?: string | null
          w9_path?: string | null
          zip?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_dispatch: {
        Args: { p_eta: string; p_token: string }
        Returns: string
      }
      can_see_tenant: { Args: { t: string }; Returns: boolean }
      cur_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string | null
          email: string | null
          email_verified: boolean
          full_name: string | null
          has_trailer_default: boolean
          id: string
          patrol_unit_id: string | null
          phone: string | null
          role: string
          tenant_id: string | null
          truck_class: string | null
          vehicle_type: string | null
          vendor_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cur_role: { Args: Record<PropertyKey, never>; Returns: string }
      cur_tenant: { Args: Record<PropertyKey, never>; Returns: string }
      in_active_aid_with: { Args: { other_tenant: string }; Returns: boolean }
      is_super: { Args: Record<PropertyKey, never>; Returns: boolean }
      log_incident: {
        Args: { p_actor: string; p_incident: string; p_msg: string }
        Returns: undefined
      }
      state_tenant_id_check: { Args: { eid: string }; Returns: boolean }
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

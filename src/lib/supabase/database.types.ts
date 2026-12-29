export type AppRole =
  | "super_admin"
  | "admin"
  | "manager"
  | "employee"
  | "accountant"
  | "client";

export type ProfileStatus = "invited" | "active" | "suspended";
export type ConnectChannel =
  | "website"
  | "whatsapp"
  | "email"
  | "facebook"
  | "instagram"
  | "telegram";
export type ConnectConversationStatus =
  | "open"
  | "waiting"
  | "pending"
  | "resolved"
  | "archived";
export type ConnectAiMode = "ai_only" | "ai_first" | "human_only" | "paused";
export type ConnectMessageSender =
  | "visitor"
  | "agent"
  | "assistant"
  | "system"
  | "internal_note";
export type ConnectWorkspaceMemberRole =
  | "owner"
  | "supervisor"
  | "agent"
  | "viewer";
export type ClientCompanyStatus = "lead" | "active" | "paused" | "ended";
export type ServiceCategory =
  | "customer_care"
  | "customer_experience"
  | "business_operations"
  | "quality_assurance"
  | "digital_ai"
  | "bookkeeping";
export type SubscriptionStatus = "active" | "paused" | "ended";
export type ProjectStatus =
  | "planned"
  | "active"
  | "on_hold"
  | "completed"
  | "cancelled";
export type ProjectSpaceStageKey =
  | "planning"
  | "design"
  | "development"
  | "testing"
  | "launch";
export type ProjectSpaceStageStatus =
  | "not_started"
  | "in_progress"
  | "awaiting_approval"
  | "approved";
export type ProjectSpaceThreadType = "comment" | "change_request";
export type ProjectSpaceThreadStatus =
  | "open"
  | "reviewing"
  | "accepted"
  | "declined"
  | "completed"
  | "closed";
export type TaskStatus = "todo" | "in_progress" | "in_review" | "done";
export type WorkPriority = "low" | "normal" | "high" | "urgent";
export type WorkRequestStatus =
  | "new"
  | "reviewing"
  | "accepted"
  | "declined"
  | "converted";
export type TicketPriority = WorkPriority;
export type TicketCategory = "billing" | "access" | "technical" | "service" | "other";
export type TicketStatus =
  | "open"
  | "in_progress"
  | "waiting_on_client"
  | "resolved"
  | "closed";
export type QuotationStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "declined"
  | "expired";
export type InvoiceStatus =
  | "draft"
  | "sent"
  | "partial"
  | "paid"
  | "void";
export type CrmLeadStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "proposal_sent"
  | "negotiation"
  | "won"
  | "lost";
export type CrmLeadSource =
  | "website"
  | "referral"
  | "linkedin"
  | "email"
  | "phone"
  | "event"
  | "other"
  | "manual";
export type CrmOpportunityStage =
  | "new"
  | "contacted"
  | "discovery"
  | "qualified"
  | "proposal"
  | "quotation_sent"
  | "negotiation"
  | "contract_sent"
  | "won"
  | "lost";
export type CrmActivityType =
  | "call"
  | "email"
  | "meeting"
  | "note"
  | "follow_up"
  | "other";
export type CrmContractStatus =
  | "draft"
  | "internal_review"
  | "approved"
  | "sent"
  | "awaiting_signature"
  | "signed"
  | "active"
  | "expiring"
  | "renewed"
  | "suspended"
  | "terminated";
export type CrmBillingCycle =
  | "one_time"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "yearly";
export type BankAccountType =
  | "checking"
  | "savings"
  | "credit_card"
  | "cash"
  | "other";
export type BankTransactionCategory =
  | "client_payment"
  | "supplier_payment"
  | "transfer"
  | "bank_fee"
  | "interest"
  | "payroll"
  | "tax"
  | "other";
export type LeaveRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";
export type ApprovalRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";
export type HrJobOpeningStatus = "draft" | "open" | "on_hold" | "closed";
export type HrCandidateStage =
  | "applied"
  | "screening"
  | "interview"
  | "offer"
  | "hired"
  | "rejected"
  | "withdrawn";
export type HrOnboardingCategory =
  | "general"
  | "it"
  | "hr"
  | "finance"
  | "compliance";
export type HrReviewStatus = "draft" | "submitted" | "acknowledged";
export type OfficeAssetStatus =
  | "in_stock"
  | "assigned"
  | "in_repair"
  | "retired";
export type OfficeAssetCategory =
  | "equipment"
  | "furniture"
  | "vehicle"
  | "device"
  | "other";
export type OfficeMeetingStatus = "scheduled" | "completed" | "cancelled";
export type OfficeRsvp = "pending" | "accepted" | "declined";
export type OfficePolicyCategory =
  | "general"
  | "hr"
  | "finance"
  | "security"
  | "it"
  | "compliance"
  | "announcement";
export type OfficePolicyStatus = "draft" | "published" | "archived";
export type PurchaseRequestStatus =
  | "draft"
  | "submitted"
  | "pending_manager"
  | "pending_finance"
  | "approved"
  | "rejected"
  | "ordered"
  | "received"
  | "closed";
export type PurchaseUrgency = "low" | "normal" | "high" | "urgent";
export type SupplierBillStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "partially_paid"
  | "paid"
  | "void";
export type SupplierPaymentMethod =
  | "bank_transfer"
  | "card"
  | "mobile_money"
  | "cash"
  | "cheque"
  | "other";
export type SupplierStatus = "active" | "inactive";
export type FinanceBudgetStatus = "draft" | "approved" | "closed";
export type NotificationType =
  | "ticket_created"
  | "ticket_updated"
  | "ticket_comment"
  | "work_request_created"
  | "work_request_updated"
  | "chat_message"
  | "assignment"
  | "invoice_issued"
  | "document_available";
export type EmailAttemptStatus =
  | "not_configured"
  | "queued"
  | "sent"
  | "failed";
export type EmailAttemptTemplateType =
  | "ticket_created"
  | "ticket_updated"
  | "ticket_comment"
  | "work_request_created"
  | "work_request_updated"
  | "chat_message"
  | "test_email"
  | "manual_staff_email";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      connect_assignments: {
        Row: {
          id: string;
          workspace_id: string;
          conversation_id: string;
          assigned_to: string | null;
          assigned_by: string | null;
          assigned_at: string;
          ended_at: string | null;
          note: string | null;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          conversation_id: string;
          assigned_to?: string | null;
          assigned_by?: string | null;
          assigned_at?: string;
          ended_at?: string | null;
          note?: string | null;
        };
        Update: {
          assigned_to?: string | null;
          ended_at?: string | null;
          note?: string | null;
        };
        Relationships: [];
      };
      connect_widget_sessions: {
        Row: {
          id: string;
          workspace_id: string;
          widget_id: string;
          visitor_id: string;
          token_hash: string;
          last_seen_at: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          widget_id: string;
          visitor_id: string;
          token_hash: string;
          last_seen_at?: string;
          expires_at: string;
          created_at?: string;
        };
        Update: {
          last_seen_at?: string;
          expires_at?: string;
        };
        Relationships: [];
      };
      connect_audit_logs: {
        Row: {
          id: string;
          workspace_id: string | null;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id?: string | null;
          actor_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      connect_conversations: {
        Row: {
          id: string;
          workspace_id: string;
          widget_id: string | null;
          visitor_id: string | null;
          channel: ConnectChannel;
          status: ConnectConversationStatus;
          ai_mode: ConnectAiMode;
          priority: number;
          subject: string | null;
          customer_name: string | null;
          customer_email: string | null;
          customer_phone: string | null;
          assigned_to: string | null;
          last_message_at: string | null;
          last_message_preview: string | null;
          first_response_at: string | null;
          resolved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          widget_id?: string | null;
          visitor_id?: string | null;
          channel?: ConnectChannel;
          status?: ConnectConversationStatus;
          ai_mode?: ConnectAiMode;
          priority?: number;
          subject?: string | null;
          customer_name?: string | null;
          customer_email?: string | null;
          customer_phone?: string | null;
          assigned_to?: string | null;
          last_message_at?: string | null;
          last_message_preview?: string | null;
          first_response_at?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: ConnectConversationStatus;
          priority?: number;
          ai_mode?: ConnectAiMode;
          assigned_to?: string | null;
          customer_name?: string | null;
          customer_email?: string | null;
        };
        Relationships: [];
      };
      connect_messages: {
        Row: {
          id: string;
          workspace_id: string;
          conversation_id: string;
          sender_type: ConnectMessageSender;
          sender_id: string | null;
          content: string;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          conversation_id: string;
          sender_type: ConnectMessageSender;
          sender_id?: string | null;
          content: string;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      connect_typing_indicators: {
        Row: {
          workspace_id: string;
          conversation_id: string;
          profile_id: string;
          expires_at: string;
          updated_at: string;
        };
        Insert: {
          workspace_id: string;
          conversation_id: string;
          profile_id: string;
          expires_at: string;
          updated_at?: string;
        };
        Update: {
          expires_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      connect_visitors: {
        Row: {
          id: string;
          workspace_id: string;
          visitor_key: string;
          full_name: string | null;
          email: string | null;
          phone: string | null;
          first_seen_at: string;
          last_seen_at: string;
          initial_url: string | null;
          referrer_url: string | null;
          user_agent: string | null;
          country_code: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          visitor_key: string;
          full_name?: string | null;
          email?: string | null;
          phone?: string | null;
          first_seen_at?: string;
          last_seen_at?: string;
          initial_url?: string | null;
          referrer_url?: string | null;
          user_agent?: string | null;
          country_code?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string | null;
          email?: string | null;
          phone?: string | null;
          last_seen_at?: string;
          metadata?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      connect_widget_domains: {
        Row: {
          id: string;
          workspace_id: string;
          widget_id: string;
          domain: string;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          widget_id: string;
          domain: string;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          domain?: string;
          active?: boolean;
        };
        Relationships: [];
      };
      connect_widgets: {
        Row: {
          id: string;
          workspace_id: string;
          public_id: string;
          name: string;
          active: boolean;
          public_config: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          public_id?: string;
          name: string;
          active?: boolean;
          public_config?: Json;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          active?: boolean;
          public_config?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      connect_workspace_members: {
        Row: {
          id: string;
          workspace_id: string;
          profile_id: string;
          member_role: ConnectWorkspaceMemberRole;
          active: boolean;
          capacity: number;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          profile_id: string;
          member_role?: ConnectWorkspaceMemberRole;
          active?: boolean;
          capacity?: number;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          member_role?: ConnectWorkspaceMemberRole;
          active?: boolean;
          capacity?: number;
        };
        Relationships: [];
      };
      connect_workspaces: {
        Row: {
          id: string;
          client_id: string | null;
          name: string;
          is_internal: boolean;
          active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id?: string | null;
          name: string;
          is_internal?: boolean;
          active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      departments: {
        Row: {
          id: string;
          name: string;
          address: string;
          audience: "client_facing" | "internal" | "public";
          is_restricted: boolean;
          description: string | null;
          active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          address: string;
          audience: "client_facing" | "internal" | "public";
          is_restricted?: boolean;
          description?: string | null;
          active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          address?: string;
          audience?: "client_facing" | "internal" | "public";
          is_restricted?: boolean;
          description?: string | null;
          active?: boolean;
          created_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      crm_leads: {
        Row: {
          id: string;
          company_name: string;
          contact_name: string | null;
          email: string | null;
          phone: string | null;
          website: string | null;
          country: string | null;
          source: CrmLeadSource;
          status: CrmLeadStatus;
          estimated_value_usd: number | null;
          assigned_to: string | null;
          notes: string | null;
          converted_client_id: string | null;
          lost_reason: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_name: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          website?: string | null;
          country?: string | null;
          source?: CrmLeadSource;
          status?: CrmLeadStatus;
          estimated_value_usd?: number | null;
          assigned_to?: string | null;
          notes?: string | null;
          converted_client_id?: string | null;
          lost_reason?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          company_name?: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          website?: string | null;
          country?: string | null;
          source?: CrmLeadSource;
          status?: CrmLeadStatus;
          estimated_value_usd?: number | null;
          assigned_to?: string | null;
          notes?: string | null;
          converted_client_id?: string | null;
          lost_reason?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      crm_opportunities: {
        Row: {
          id: string;
          name: string;
          lead_id: string | null;
          client_id: string | null;
          stage: CrmOpportunityStage;
          expected_value: number | null;
          currency: string;
          probability: number | null;
          expected_close_date: string | null;
          assigned_to: string | null;
          next_action: string | null;
          follow_up_date: string | null;
          lost_reason: string | null;
          notes: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          lead_id?: string | null;
          client_id?: string | null;
          stage?: CrmOpportunityStage;
          expected_value?: number | null;
          currency?: string;
          probability?: number | null;
          expected_close_date?: string | null;
          assigned_to?: string | null;
          next_action?: string | null;
          follow_up_date?: string | null;
          lost_reason?: string | null;
          notes?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          lead_id?: string | null;
          client_id?: string | null;
          stage?: CrmOpportunityStage;
          expected_value?: number | null;
          currency?: string;
          probability?: number | null;
          expected_close_date?: string | null;
          assigned_to?: string | null;
          next_action?: string | null;
          follow_up_date?: string | null;
          lost_reason?: string | null;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      crm_activities: {
        Row: {
          id: string;
          lead_id: string | null;
          opportunity_id: string | null;
          client_id: string | null;
          activity_type: CrmActivityType;
          subject: string;
          body: string;
          occurred_at: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          lead_id?: string | null;
          opportunity_id?: string | null;
          client_id?: string | null;
          activity_type: CrmActivityType;
          subject: string;
          body?: string;
          occurred_at?: string;
          created_by: string;
          created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      crm_contracts: {
        Row: {
          id: string;
          contract_number: string;
          title: string;
          client_id: string;
          lead_id: string | null;
          opportunity_id: string | null;
          version: number;
          status: CrmContractStatus;
          start_date: string | null;
          end_date: string | null;
          contract_value: number | null;
          currency: string;
          billing_cycle: CrmBillingCycle | null;
          signed_at: string | null;
          renewal_date: string | null;
          cancellation_notice_days: number | null;
          notes: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          contract_number: string;
          title: string;
          client_id: string;
          lead_id?: string | null;
          opportunity_id?: string | null;
          version?: number;
          status?: CrmContractStatus;
          start_date?: string | null;
          end_date?: string | null;
          contract_value?: number | null;
          currency?: string;
          billing_cycle?: CrmBillingCycle | null;
          signed_at?: string | null;
          renewal_date?: string | null;
          cancellation_notice_days?: number | null;
          notes?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          contract_number?: string;
          title?: string;
          client_id?: string;
          lead_id?: string | null;
          opportunity_id?: string | null;
          version?: number;
          status?: CrmContractStatus;
          start_date?: string | null;
          end_date?: string | null;
          contract_value?: number | null;
          currency?: string;
          billing_cycle?: CrmBillingCycle | null;
          signed_at?: string | null;
          renewal_date?: string | null;
          cancellation_notice_days?: number | null;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bank_accounts: {
        Row: {
          id: string;
          name: string;
          bank_name: string | null;
          account_number: string | null;
          account_type: BankAccountType;
          currency: string;
          opening_balance: number;
          opening_balance_date: string | null;
          current_balance: number;
          is_active: boolean;
          notes: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          bank_name?: string | null;
          account_number?: string | null;
          account_type?: BankAccountType;
          currency?: string;
          opening_balance?: number;
          opening_balance_date?: string | null;
          current_balance?: number;
          is_active?: boolean;
          notes?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          bank_name?: string | null;
          account_number?: string | null;
          account_type?: BankAccountType;
          currency?: string;
          opening_balance?: number;
          opening_balance_date?: string | null;
          is_active?: boolean;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bank_transactions: {
        Row: {
          id: string;
          bank_account_id: string;
          transaction_date: string;
          description: string;
          amount: number;
          category: BankTransactionCategory;
          reference: string | null;
          matched_invoice_id: string | null;
          matched_payment_id: string | null;
          is_reconciled: boolean;
          reconciled_at: string | null;
          reconciled_by: string | null;
          notes: string | null;
          import_batch_id: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          bank_account_id: string;
          transaction_date: string;
          description: string;
          amount: number;
          category?: BankTransactionCategory;
          reference?: string | null;
          matched_invoice_id?: string | null;
          matched_payment_id?: string | null;
          is_reconciled?: boolean;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          notes?: string | null;
          import_batch_id?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          bank_account_id?: string;
          transaction_date?: string;
          description?: string;
          amount?: number;
          category?: BankTransactionCategory;
          reference?: string | null;
          matched_invoice_id?: string | null;
          matched_payment_id?: string | null;
          is_reconciled?: boolean;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          notes?: string | null;
          import_batch_id?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bank_import_batches: {
        Row: {
          id: string;
          bank_account_id: string;
          file_name: string;
          row_count: number;
          imported_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          bank_account_id: string;
          file_name: string;
          row_count: number;
          imported_by: string;
          created_at?: string;
        };
        Update: {
          bank_account_id?: string;
          file_name?: string;
          row_count?: number;
          imported_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      ledger_accounts: {
        Row: {
          id: string;
          code: string;
          name: string;
          account_type: string;
          is_active: boolean;
          notes: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          account_type: string;
          is_active?: boolean;
          notes?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          name?: string;
          account_type?: string;
          is_active?: boolean;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      journal_entries: {
        Row: {
          id: string;
          entry_number: string;
          entry_date: string;
          description: string;
          reference: string | null;
          status: string;
          posted_by: string | null;
          posted_at: string | null;
          currency: string;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          entry_number?: string;
          entry_date: string;
          description: string;
          reference?: string | null;
          status?: string;
          posted_by?: string | null;
          posted_at?: string | null;
          currency?: string;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          entry_date?: string;
          description?: string;
          reference?: string | null;
          status?: string;
          posted_by?: string | null;
          posted_at?: string | null;
          currency?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      journal_lines: {
        Row: {
          id: string;
          journal_entry_id: string;
          ledger_account_id: string;
          debit: number;
          credit: number;
          memo: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          journal_entry_id: string;
          ledger_account_id: string;
          debit?: number;
          credit?: number;
          memo?: string | null;
          created_at?: string;
        };
        Update: {
          journal_entry_id?: string;
          ledger_account_id?: string;
          debit?: number;
          credit?: number;
          memo?: string | null;
        };
        Relationships: [];
      };
      leave_types: {
        Row: {
          id: string;
          name: string;
          is_paid: boolean;
          default_entitlement_days: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          is_paid?: boolean;
          default_entitlement_days?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          is_paid?: boolean;
          default_entitlement_days?: number | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      leave_requests: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          days: number;
          reason: string | null;
          status: LeaveRequestStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          days: number;
          reason?: string | null;
          status?: LeaveRequestStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          leave_type_id?: string;
          start_date?: string;
          end_date?: string;
          days?: number;
          reason?: string | null;
          status?: LeaveRequestStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      hr_job_openings: {
        Row: {
          id: string;
          title: string;
          department: string | null;
          description: string | null;
          status: HrJobOpeningStatus;
          hiring_manager_id: string | null;
          opened_at: string | null;
          closed_at: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          department?: string | null;
          description?: string | null;
          status?: HrJobOpeningStatus;
          hiring_manager_id?: string | null;
          opened_at?: string | null;
          closed_at?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          department?: string | null;
          description?: string | null;
          status?: HrJobOpeningStatus;
          hiring_manager_id?: string | null;
          opened_at?: string | null;
          closed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      hr_candidates: {
        Row: {
          id: string;
          job_opening_id: string | null;
          full_name: string;
          email: string | null;
          phone: string | null;
          position: string;
          source: string | null;
          stage: HrCandidateStage;
          stage_note: string | null;
          employee_id: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          job_opening_id?: string | null;
          full_name: string;
          email?: string | null;
          phone?: string | null;
          position: string;
          source?: string | null;
          stage?: HrCandidateStage;
          stage_note?: string | null;
          employee_id?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          job_opening_id?: string | null;
          full_name?: string;
          email?: string | null;
          phone?: string | null;
          position?: string;
          source?: string | null;
          stage?: HrCandidateStage;
          stage_note?: string | null;
          employee_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      hr_stage_contracts: {
        Row: {
          id: string;
          contract_number: string;
          contract_type:
            | "Internship / stage"
            | "Permanent / CDI"
            | "Fixed-term / CDD"
            | "Probation / trial"
            | "Consultancy / service"
            | "Part-time"
            | "Temporary / casual";
          employee_name: string;
          position: string;
          manager_id: string | null;
          start_date: string;
          end_date: string;
          monthly_allowance: number | null;
          currency: string;
          fields: Json;
          status: "draft" | "final";
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          contract_number: string;
          contract_type:
            | "Internship / stage"
            | "Permanent / CDI"
            | "Fixed-term / CDD"
            | "Probation / trial"
            | "Consultancy / service"
            | "Part-time"
            | "Temporary / casual";
          employee_name: string;
          position: string;
          manager_id?: string | null;
          start_date: string;
          end_date: string;
          monthly_allowance?: number | null;
          currency?: string;
          fields?: Json;
          status?: "draft" | "final";
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          contract_number?: string;
          contract_type?: 
            | "Internship / stage"
            | "Permanent / CDI"
            | "Fixed-term / CDD"
            | "Probation / trial"
            | "Consultancy / service"
            | "Part-time"
            | "Temporary / casual";
          employee_name?: string;
          position?: string;
          manager_id?: string | null;
          start_date?: string;
          end_date?: string;
          monthly_allowance?: number | null;
          currency?: string;
          fields?: Json;
          status?: "draft" | "final";
          updated_at?: string;
        };
        Relationships: [];
      };
      hr_onboarding_items: {
        Row: {
          id: string;
          employee_id: string;
          label: string;
          category: HrOnboardingCategory;
          is_done: boolean;
          is_required: boolean;
          due_date: string | null;
          completed_at: string | null;
          completed_by: string | null;
          sort_order: number;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          label: string;
          category?: HrOnboardingCategory;
          is_done?: boolean;
          is_required?: boolean;
          due_date?: string | null;
          completed_at?: string | null;
          completed_by?: string | null;
          sort_order?: number;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          label?: string;
          category?: HrOnboardingCategory;
          is_done?: boolean;
          is_required?: boolean;
          due_date?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      hr_performance_reviews: {
        Row: {
          id: string;
          employee_id: string;
          reviewer_id: string;
          review_period: string;
          rating: number | null;
          goals: string | null;
          strengths: string | null;
          improvements: string | null;
          status: HrReviewStatus;
          submitted_at: string | null;
          acknowledged_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          reviewer_id: string;
          review_period: string;
          rating?: number | null;
          goals?: string | null;
          strengths?: string | null;
          improvements?: string | null;
          status?: HrReviewStatus;
          submitted_at?: string | null;
          acknowledged_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          rating?: number | null;
          goals?: string | null;
          strengths?: string | null;
          improvements?: string | null;
          status?: HrReviewStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      office_assets: {
        Row: {
          id: string;
          name: string;
          category: OfficeAssetCategory;
          serial_number: string | null;
          status: OfficeAssetStatus;
          assigned_to: string | null;
          purchase_date: string | null;
          notes: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          category?: OfficeAssetCategory;
          serial_number?: string | null;
          status?: OfficeAssetStatus;
          assigned_to?: string | null;
          purchase_date?: string | null;
          notes?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          category?: OfficeAssetCategory;
          serial_number?: string | null;
          status?: OfficeAssetStatus;
          assigned_to?: string | null;
          purchase_date?: string | null;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      office_meetings: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          starts_at: string;
          ends_at: string;
          location: string | null;
          meeting_link: string | null;
          status: OfficeMeetingStatus;
          organizer_id: string;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          starts_at: string;
          ends_at: string;
          location?: string | null;
          meeting_link?: string | null;
          status?: OfficeMeetingStatus;
          organizer_id: string;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string | null;
          starts_at?: string;
          ends_at?: string;
          location?: string | null;
          meeting_link?: string | null;
          status?: OfficeMeetingStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      office_meeting_attendees: {
        Row: {
          id: string;
          meeting_id: string;
          profile_id: string;
          rsvp: OfficeRsvp;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          profile_id: string;
          rsvp?: OfficeRsvp;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          rsvp?: OfficeRsvp;
          note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      office_policies: {
        Row: {
          id: string;
          title: string;
          category: OfficePolicyCategory;
          body: string;
          version: number;
          effective_date: string;
          status: OfficePolicyStatus;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          category?: OfficePolicyCategory;
          body: string;
          version?: number;
          effective_date?: string;
          status?: OfficePolicyStatus;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          category?: OfficePolicyCategory;
          body?: string;
          version?: number;
          effective_date?: string;
          status?: OfficePolicyStatus;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      office_policy_acknowledgements: {
        Row: {
          id: string;
          policy_id: string;
          profile_id: string;
          policy_version: number;
          acknowledged_at: string;
        };
        Insert: {
          id?: string;
          policy_id: string;
          profile_id?: string;
          policy_version: number;
          acknowledged_at?: string;
        };
        Update: {
          acknowledged_at?: string;
        };
        Relationships: [];
      };
      purchasing_sequences: {
        Row: {
          document_type: string;
          prefix: string;
          current_number: number;
        };
        Insert: {
          document_type: string;
          prefix: string;
          current_number?: number;
        };
        Update: {
          prefix?: string;
          current_number?: number;
        };
        Relationships: [];
      };
      suppliers: {
        Row: {
          id: string;
          name: string;
          contact_name: string | null;
          email: string | null;
          phone: string | null;
          website: string | null;
          country: string | null;
          currency: string;
          payment_terms: string | null;
          status: SupplierStatus;
          notes: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          website?: string | null;
          country?: string | null;
          currency?: string;
          payment_terms?: string | null;
          status?: SupplierStatus;
          notes?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          website?: string | null;
          country?: string | null;
          currency?: string;
          payment_terms?: string | null;
          status?: SupplierStatus;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      supplier_payment_details: {
        Row: {
          supplier_id: string;
          bank_name: string | null;
          account_name: string | null;
          account_number: string | null;
          iban: string | null;
          swift_bic: string | null;
          notes: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          supplier_id: string;
          bank_name?: string | null;
          account_name?: string | null;
          account_number?: string | null;
          iban?: string | null;
          swift_bic?: string | null;
          notes?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          bank_name?: string | null;
          account_name?: string | null;
          account_number?: string | null;
          iban?: string | null;
          swift_bic?: string | null;
          notes?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_requests: {
        Row: {
          id: string;
          request_number: string;
          requester_id: string;
          department: string | null;
          description: string;
          quantity: number | null;
          estimated_cost: number | null;
          currency: string;
          business_reason: string;
          urgency: PurchaseUrgency;
          preferred_supplier_id: string | null;
          status: PurchaseRequestStatus;
          decided_by: string | null;
          decided_at: string | null;
          decision_note: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          request_number: string;
          requester_id: string;
          department?: string | null;
          description: string;
          quantity?: number | null;
          estimated_cost?: number | null;
          currency?: string;
          business_reason: string;
          urgency?: PurchaseUrgency;
          preferred_supplier_id?: string | null;
          status?: PurchaseRequestStatus;
          decided_by?: string | null;
          decided_at?: string | null;
          decision_note?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          department?: string | null;
          description?: string;
          quantity?: number | null;
          estimated_cost?: number | null;
          currency?: string;
          business_reason?: string;
          urgency?: PurchaseUrgency;
          preferred_supplier_id?: string | null;
          status?: PurchaseRequestStatus;
          decided_by?: string | null;
          decided_at?: string | null;
          decision_note?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      supplier_bills: {
        Row: {
          id: string;
          supplier_id: string;
          bill_reference: string;
          purchase_request_id: string | null;
          category: string | null;
          amount: number;
          currency: string;
          issue_date: string;
          due_date: string;
          amount_paid: number;
          status: SupplierBillStatus;
          notes: string | null;
          approved_by: string | null;
          approved_at: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          supplier_id: string;
          bill_reference: string;
          purchase_request_id?: string | null;
          category?: string | null;
          amount: number;
          currency?: string;
          issue_date: string;
          due_date: string;
          amount_paid?: number;
          status?: SupplierBillStatus;
          notes?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          supplier_id?: string;
          bill_reference?: string;
          purchase_request_id?: string | null;
          category?: string | null;
          amount?: number;
          currency?: string;
          issue_date?: string;
          due_date?: string;
          amount_paid?: number;
          status?: SupplierBillStatus;
          notes?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      supplier_payments: {
        Row: {
          id: string;
          supplier_id: string;
          bill_id: string | null;
          amount: number;
          currency: string;
          paid_on: string;
          method: SupplierPaymentMethod;
          reference: string | null;
          notes: string | null;
          recorded_by: string;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          supplier_id: string;
          bill_id?: string | null;
          amount: number;
          currency?: string;
          paid_on: string;
          method: SupplierPaymentMethod;
          reference?: string | null;
          notes?: string | null;
          recorded_by: string;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          supplier_id?: string;
          bill_id?: string | null;
          amount?: number;
          currency?: string;
          paid_on?: string;
          method?: SupplierPaymentMethod;
          reference?: string | null;
          notes?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      finance_budgets: {
        Row: {
          id: string;
          name: string;
          budget_year: number;
          budget_month: number | null;
          expense_category_id: string | null;
          amount: number;
          currency: string;
          status: FinanceBudgetStatus;
          notes: string | null;
          approved_by: string | null;
          approved_at: string | null;
          created_by: string;
          updated_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          budget_year: number;
          budget_month?: number | null;
          expense_category_id?: string | null;
          amount: number;
          currency?: string;
          status?: FinanceBudgetStatus;
          notes?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          created_by: string;
          updated_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          budget_year?: number;
          budget_month?: number | null;
          expense_category_id?: string | null;
          amount?: number;
          currency?: string;
          status?: FinanceBudgetStatus;
          notes?: string | null;
          approved_by?: string | null;
          approved_at?: string | null;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      approval_rules: {
        Row: {
          id: string;
          name: string;
          entity_type: string;
          min_amount: number | null;
          max_amount: number | null;
          approver_role: string;
          priority: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          entity_type: string;
          min_amount?: number | null;
          max_amount?: number | null;
          approver_role?: string;
          priority?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          entity_type?: string;
          min_amount?: number | null;
          max_amount?: number | null;
          approver_role?: string;
          priority?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      approval_requests: {
        Row: {
          id: string;
          entity_type: string;
          entity_id: string;
          title: string;
          amount: number | null;
          currency: string;
          requested_by: string;
          status: ApprovalRequestStatus;
          decided_by: string | null;
          decided_at: string | null;
          decision_note: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          entity_type: string;
          entity_id: string;
          title: string;
          amount?: number | null;
          currency?: string;
          requested_by: string;
          status?: ApprovalRequestStatus;
          decided_by?: string | null;
          decided_at?: string | null;
          decision_note?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          amount?: number | null;
          currency?: string;
          status?: ApprovalRequestStatus;
          decided_by?: string | null;
          decided_at?: string | null;
          decision_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      mobile_auth_sessions: {
        Row: {
          session_id: string;
          profile_id: string;
          authenticated_at: string;
          pin_bypass_available: boolean;
        };
        Insert: {
          session_id: string;
          profile_id: string;
          authenticated_at?: string;
          pin_bypass_available?: boolean;
        };
        Update: {
          session_id?: string;
          profile_id?: string;
          authenticated_at?: string;
          pin_bypass_available?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "mobile_auth_sessions_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          phone: string | null;
          avatar_url: string | null;
          bio: string | null;
          avatar_path: string | null;
          client_email_visible: boolean;
          client_phone_visible: boolean;
          role: AppRole;
          status: ProfileStatus;
          job_title: string | null;
          timezone: string;
          last_seen_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          client_email_visible?: boolean;
          client_phone_visible?: boolean;
          role: AppRole;
          status?: ProfileStatus;
          job_title?: string | null;
          timezone?: string;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          avatar_path?: string | null;
          client_email_visible?: boolean;
          client_phone_visible?: boolean;
          role?: AppRole;
          status?: ProfileStatus;
          job_title?: string | null;
          timezone?: string;
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_staff_details_account_manager_id_fkey";
            columns: ["id"];
            isOneToOne: false;
            referencedRelation: "client_staff_details";
            referencedColumns: ["account_manager_id"];
          },
          {
            foreignKeyName: "client_users_user_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "client_users";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "staff_assignments_assigned_by_fkey";
            columns: ["id"];
            isOneToOne: false;
            referencedRelation: "staff_assignments";
            referencedColumns: ["assigned_by"];
          },
          {
            foreignKeyName: "staff_assignments_employee_id_fkey";
            columns: ["id"];
            isOneToOne: false;
            referencedRelation: "staff_assignments";
            referencedColumns: ["employee_id"];
          },
        ];
      };
      clients: {
        Row: {
          id: string;
          company_name: string;
          legal_name: string | null;
          billing_email: string | null;
          billing_address: string | null;
          country: string | null;
          industry: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_name: string;
          legal_name?: string | null;
          billing_email?: string | null;
          billing_address?: string | null;
          country?: string | null;
          industry?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_name?: string;
          legal_name?: string | null;
          billing_email?: string | null;
          billing_address?: string | null;
          country?: string | null;
          industry?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_staff_details_client_id_fkey";
            columns: ["id"];
            isOneToOne: true;
            referencedRelation: "client_staff_details";
            referencedColumns: ["client_id"];
          },
          {
            foreignKeyName: "client_users_client_id_fkey";
            columns: ["id"];
            isOneToOne: false;
            referencedRelation: "client_users";
            referencedColumns: ["client_id"];
          },
          {
            foreignKeyName: "staff_assignments_client_id_fkey";
            columns: ["id"];
            isOneToOne: false;
            referencedRelation: "staff_assignments";
            referencedColumns: ["client_id"];
          },
        ];
      };
      client_staff_details: {
        Row: {
          client_id: string;
          status: ClientCompanyStatus;
          account_manager_id: string | null;
          internal_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          client_id: string;
          status?: ClientCompanyStatus;
          account_manager_id?: string | null;
          internal_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          client_id?: string;
          status?: ClientCompanyStatus;
          account_manager_id?: string | null;
          internal_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_staff_details_account_manager_id_fkey";
            columns: ["account_manager_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_staff_details_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: true;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      client_users: {
        Row: {
          id: string;
          client_id: string;
          user_id: string;
          is_primary_contact: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          user_id: string;
          is_primary_contact?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          user_id?: string;
          is_primary_contact?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_users_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_users_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_assignments: {
        Row: {
          id: string;
          employee_id: string;
          client_id: string;
          assignment_role: "manager" | "employee";
          assigned_by: string;
          assigned_at: string;
          revoked_at: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          client_id: string;
          assignment_role: "manager" | "employee";
          assigned_by: string;
          assigned_at?: string;
          revoked_at?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          client_id?: string;
          assignment_role?: "manager" | "employee";
          assigned_by?: string;
          assigned_at?: string;
          revoked_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_assignments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_assignments_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          id: string;
          name: string;
          category: ServiceCategory;
          description: string;
          hourly_rate_usd: number;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          category: ServiceCategory;
          description?: string;
          hourly_rate_usd?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          category?: ServiceCategory;
          description?: string;
          hourly_rate_usd?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      client_subscriptions: {
        Row: {
          id: string;
          client_id: string;
          service_id: string;
          hours_per_month: number;
          billing_cycle: "monthly" | "one_time";
          activation_invoice_id: string | null;
          assigned_agent_id: string | null;
          hourly_rate_usd: number;
          start_date: string;
          end_date: string | null;
          status: SubscriptionStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          service_id: string;
          hours_per_month: number;
          billing_cycle?: "monthly" | "one_time";
          activation_invoice_id?: string | null;
          assigned_agent_id?: string | null;
          hourly_rate_usd: number;
          start_date: string;
          end_date?: string | null;
          status?: SubscriptionStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          service_id?: string;
          hours_per_month?: number;
          billing_cycle?: "monthly" | "one_time";
          activation_invoice_id?: string | null;
          assigned_agent_id?: string | null;
          hourly_rate_usd?: number;
          start_date?: string;
          end_date?: string | null;
          status?: SubscriptionStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_subscriptions_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_subscriptions_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_subscriptions_activation_invoice_id_fkey";
            columns: ["activation_invoice_id"];
            isOneToOne: true;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "client_subscriptions_assigned_agent_id_fkey";
            columns: ["assigned_agent_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          id: string;
          client_id: string;
          name: string;
          description: string;
          status: ProjectStatus;
          manager_id: string | null;
          start_date: string | null;
          due_date: string | null;
          client_visible: boolean;
          progress_percent: number;
          project_code: string | null;
          budget_total: number | null;
          revenue_expected: number | null;
          cost_incurred: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          name: string;
          description?: string;
          status?: ProjectStatus;
          manager_id?: string | null;
          start_date?: string | null;
          due_date?: string | null;
          client_visible?: boolean;
          progress_percent?: number;
          project_code?: string | null;
          budget_total?: number | null;
          revenue_expected?: number | null;
          cost_incurred?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          name?: string;
          description?: string;
          status?: ProjectStatus;
          manager_id?: string | null;
          start_date?: string | null;
          due_date?: string | null;
          client_visible?: boolean;
          progress_percent?: number;
          project_code?: string | null;
          budget_total?: number | null;
          revenue_expected?: number | null;
          cost_incurred?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_manager_id_fkey";
            columns: ["manager_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      project_space_details: {
        Row: {
          project_id: string;
          enabled: boolean;
          scope_included: string;
          scope_excluded: string;
          preview_path: string | null;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          project_id: string;
          enabled?: boolean;
          scope_included?: string;
          scope_excluded?: string;
          preview_path?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          enabled?: boolean;
          scope_included?: string;
          scope_excluded?: string;
          preview_path?: string | null;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_space_sessions: {
        Row: {
          id: string;
          project_id: string;
          code_id: string;
          token_hash: string;
          expires_at: string;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          code_id: string;
          token_hash: string;
          expires_at: string;
          revoked_at?: string | null;
          created_at?: string;
        };
        Update: {
          expires_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      project_space_codes: {
        Row: {
          id: string;
          project_id: string;
          code_hash: string;
          created_by: string;
          created_at: string;
          expires_at: string;
          revoked_at: string | null;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          code_hash: string;
          created_by: string;
          created_at?: string;
          expires_at: string;
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Update: {
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Relationships: [];
      };
      project_space_rate_limits: {
        Row: {
          key_hash: string;
          attempts: number;
          window_started_at: string;
          window_ends_at: string;
        };
        Insert: {
          key_hash: string;
          attempts: number;
          window_started_at: string;
          window_ends_at: string;
        };
        Update: {
          attempts?: number;
          window_started_at?: string;
          window_ends_at?: string;
        };
        Relationships: [];
      };
      project_space_stages: {
        Row: {
          id: string;
          project_id: string;
          stage_key: ProjectSpaceStageKey;
          status: ProjectSpaceStageStatus;
          sort_order: number;
          summary: string;
          updated_by: string | null;
          updated_at: string;
          approved_at: string | null;
          approved_by_session_id: string | null;
          approved_by_name: string | null;
        };
        Insert: {
          id?: string;
          project_id: string;
          stage_key: ProjectSpaceStageKey;
          status?: ProjectSpaceStageStatus;
          sort_order: number;
          summary?: string;
          updated_by?: string | null;
          updated_at?: string;
          approved_at?: string | null;
          approved_by_session_id?: string | null;
          approved_by_name?: string | null;
        };
        Update: {
          status?: ProjectSpaceStageStatus;
          summary?: string;
          updated_by?: string | null;
          updated_at?: string;
          approved_at?: string | null;
          approved_by_session_id?: string | null;
          approved_by_name?: string | null;
        };
        Relationships: [];
      };
      project_space_threads: {
        Row: {
          id: string;
          project_id: string;
          thread_type: ProjectSpaceThreadType;
          title: string;
          status: ProjectSpaceThreadStatus;
          created_by_session_id: string | null;
          created_by_staff_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          thread_type: ProjectSpaceThreadType;
          title: string;
          status?: ProjectSpaceThreadStatus;
          created_by_session_id?: string | null;
          created_by_staff_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: ProjectSpaceThreadStatus;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_space_messages: {
        Row: {
          id: string;
          thread_id: string;
          body: string;
          is_internal: boolean;
          created_by_session_id: string | null;
          created_by_staff_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          thread_id: string;
          body: string;
          is_internal?: boolean;
          created_by_session_id?: string | null;
          created_by_staff_id?: string | null;
          created_at?: string;
        };
        Update: {
          body?: string;
          is_internal?: boolean;
        };
        Relationships: [];
      };
      project_space_files: {
        Row: {
          id: string;
          project_id: string;
          storage_path: string;
          original_filename: string;
          content_type: string;
          size_bytes: number;
          uploaded_by_session_id: string | null;
          uploaded_by_staff_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          storage_path: string;
          original_filename: string;
          content_type: string;
          size_bytes: number;
          uploaded_by_session_id?: string | null;
          uploaded_by_staff_id?: string | null;
          created_at?: string;
        };
        Update: {
          original_filename?: string;
        };
        Relationships: [];
      };
      project_space_audit_events: {
        Row: {
          id: string;
          project_id: string;
          actor_staff_id: string | null;
          actor_session_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          actor_staff_id?: string | null;
          actor_session_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          created_at?: string;
        };
        Update: {
          old_data?: Json | null;
          new_data?: Json | null;
        };
        Relationships: [];
      };
      project_members: {
        Row: {
          id: string;
          project_id: string;
          user_id: string;
          ended_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          user_id: string;
          ended_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          user_id?: string;
          ended_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tasks: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          description: string;
          status: TaskStatus;
          priority: WorkPriority;
          assignee_id: string | null;
          due_date: string | null;
          client_visible: boolean;
          recurrence_rule: "daily" | "weekly" | "monthly" | null;
          recurrence_end_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          description?: string;
          status?: TaskStatus;
          priority?: WorkPriority;
          assignee_id?: string | null;
          due_date?: string | null;
          client_visible?: boolean;
          recurrence_rule?: "daily" | "weekly" | "monthly" | null;
          recurrence_end_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          description?: string;
          status?: TaskStatus;
          priority?: WorkPriority;
          assignee_id?: string | null;
          due_date?: string | null;
          client_visible?: boolean;
          recurrence_rule?: "daily" | "weekly" | "monthly" | null;
          recurrence_end_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_assignee_id_fkey";
            columns: ["assignee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      project_milestones: {
        Row: {
          id: string; project_id: string; name: string; description: string;
          due_date: string | null; status: "pending" | "achieved" | "cancelled";
          created_by: string; created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; project_id: string; name: string; description?: string;
          due_date?: string | null; status?: "pending" | "achieved" | "cancelled";
          created_by: string; created_at?: string; updated_at?: string;
        };
        Update: {
          name?: string; description?: string; due_date?: string | null;
          status?: "pending" | "achieved" | "cancelled"; updated_at?: string;
        };
        Relationships: [];
      };
      task_checklist_items: {
        Row: {
          id: string; task_id: string; title: string; completed: boolean;
          sort_order: number; completed_by: string | null;
          completed_at: string | null; created_at: string;
        };
        Insert: {
          id?: string; task_id: string; title: string; completed?: boolean;
          sort_order?: number; completed_by?: string | null;
          completed_at?: string | null; created_at?: string;
        };
        Update: {
          title?: string; completed?: boolean; sort_order?: number;
          completed_by?: string | null; completed_at?: string | null;
        };
        Relationships: [];
      };
      task_dependencies: {
        Row: {
          id: string; task_id: string; depends_on_task_id: string;
          created_by: string; created_at: string;
        };
        Insert: {
          id?: string; task_id: string; depends_on_task_id: string;
          created_by: string; created_at?: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      connect_rate_limit_windows: {
        Row: {
          bucket_key: string;
          window_started_at: string;
          request_count: number;
          updated_at: string;
        };
        Insert: {
          bucket_key: string;
          window_started_at?: string;
          request_count: number;
          updated_at?: string;
        };
        Update: {
          window_started_at?: string;
          request_count?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      task_comments: {
        Row: {
          id: string; task_id: string; author_id: string; body: string;
          client_visible: boolean; created_at: string;
        };
        Insert: {
          id?: string; task_id: string; author_id: string; body: string;
          client_visible?: boolean; created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      time_entries: {
        Row: {
          id: string;
          employee_id: string;
          client_id: string;
          subscription_id: string;
          project_id: string | null;
          task_id: string | null;
          work_date: string;
          hours: number;
          description: string;
          billable: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          client_id: string;
          subscription_id: string;
          project_id?: string | null;
          task_id?: string | null;
          work_date: string;
          hours: number;
          description?: string;
          billable?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          client_id?: string;
          subscription_id?: string;
          project_id?: string | null;
          task_id?: string | null;
          work_date?: string;
          hours?: number;
          description?: string;
          billable?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "time_entries_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_entries_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "time_entries_subscription_id_client_id_fkey";
            columns: ["subscription_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "client_subscriptions";
            referencedColumns: ["id", "client_id"];
          },
          {
            foreignKeyName: "time_entries_project_id_client_id_fkey";
            columns: ["project_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "client_id"];
          },
          {
            foreignKeyName: "time_entries_task_id_project_id_fkey";
            columns: ["task_id", "project_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "project_id"];
          },
        ];
      };
      staff_attendance_sessions: {
        Row: {
          id: string;
          employee_id: string;
          clocked_in_at: string;
          clocked_out_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          clocked_in_at?: string;
          clocked_out_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          clocked_in_at?: string;
          clocked_out_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_attendance_sessions_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_work_timers: {
        Row: {
          id: string;
          employee_id: string;
          subscription_id: string;
          client_id: string;
          project_id: string | null;
          task_id: string | null;
          description: string;
          started_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          subscription_id: string;
          client_id: string;
          project_id?: string | null;
          task_id?: string | null;
          description?: string;
          started_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          subscription_id?: string;
          client_id?: string;
          project_id?: string | null;
          task_id?: string | null;
          description?: string;
          started_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_work_timers_employee_id_fkey";
            columns: ["employee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_work_timers_subscription_id_client_id_fkey";
            columns: ["subscription_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "client_subscriptions";
            referencedColumns: ["id", "client_id"];
          },
          {
            foreignKeyName: "staff_work_timers_project_id_client_id_fkey";
            columns: ["project_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "client_id"];
          },
          {
            foreignKeyName: "staff_work_timers_task_id_project_id_fkey";
            columns: ["task_id", "project_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "project_id"];
          },
        ];
      };
      work_requests: {
        Row: {
          id: string;
          client_id: string;
          submitted_by: string;
          title: string;
          description: string;
          service_id: string | null;
          priority: WorkPriority;
          status: WorkRequestStatus;
          converted_project_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          submitted_by: string;
          title: string;
          description: string;
          service_id?: string | null;
          priority?: WorkPriority;
          status?: WorkRequestStatus;
          converted_project_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          submitted_by?: string;
          title?: string;
          description?: string;
          service_id?: string | null;
          priority?: WorkPriority;
          status?: WorkRequestStatus;
          converted_project_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_requests_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_requests_converted_project_id_client_id_fkey";
            columns: ["converted_project_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "client_id"];
          },
          {
            foreignKeyName: "work_requests_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_requests_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tickets: {
        Row: {
          id: string;
          client_id: string;
          created_by: string;
          subject: string;
          description: string;
          category: TicketCategory;
          priority: TicketPriority;
          status: TicketStatus;
          assigned_to: string | null;
          due_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          created_by: string;
          subject: string;
          description: string;
          category: TicketCategory;
          priority?: TicketPriority;
          status?: TicketStatus;
          assigned_to?: string | null;
          due_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          created_by?: string;
          subject?: string;
          description?: string;
          category?: TicketCategory;
          priority?: TicketPriority;
          status?: TicketStatus;
          assigned_to?: string | null;
          due_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ticket_comments: {
        Row: {
          id: string;
          ticket_id: string;
          author_id: string;
          body: string;
          is_internal: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          author_id: string;
          body: string;
          is_internal?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          ticket_id?: string;
          author_id?: string;
          body?: string;
          is_internal?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      ticket_attachments: {
        Row: {
          id: string;
          ticket_id: string;
          uploaded_by: string;
          storage_path: string;
          original_filename: string;
          content_type: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes: number;
          is_internal: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          uploaded_by: string;
          storage_path: string;
          original_filename: string;
          content_type: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes: number;
          is_internal?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          ticket_id?: string;
          uploaded_by?: string;
          storage_path?: string;
          original_filename?: string;
          content_type?: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes?: number;
          is_internal?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      ticket_status_history: {
        Row: {
          id: string;
          ticket_id: string;
          changed_by: string | null;
          old_status: TicketStatus | null;
          new_status: TicketStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          ticket_id: string;
          changed_by?: string | null;
          old_status?: TicketStatus | null;
          new_status: TicketStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          ticket_id?: string;
          changed_by?: string | null;
          old_status?: TicketStatus | null;
          new_status?: TicketStatus;
          created_at?: string;
        };
        Relationships: [];
      };
      payments_received: {
        Row: {
          id: string;
          received_on: string;
          client_id: string;
          amount: number;
          currency: string;
          method: "bank_transfer" | "card" | "mobile_money" | "cash" | "other";
          reference: string | null;
          note: string | null;
          invoice_reference: string | null;
          status: "active" | "void";
          void_reason: string | null;
          voided_by: string | null;
          voided_at: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          deletion_reason: string | null;
          deleted_status: "active" | "void" | null;
          created_by: string;
          created_at: string;
          updated_by: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          received_on: string;
          client_id: string;
          amount: number;
          currency?: string;
          method: "bank_transfer" | "card" | "mobile_money" | "cash" | "other";
          reference?: string | null;
          note?: string | null;
          invoice_reference?: string | null;
          status?: "active" | "void";
          void_reason?: string | null;
          voided_by?: string | null;
          voided_at?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deletion_reason?: string | null;
          deleted_status?: "active" | "void" | null;
          created_by?: string;
          created_at?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          received_on?: string;
          client_id?: string;
          amount?: number;
          currency?: string;
          method?: "bank_transfer" | "card" | "mobile_money" | "cash" | "other";
          reference?: string | null;
          note?: string | null;
          invoice_reference?: string | null;
          status?: "active" | "void";
          void_reason?: string | null;
          voided_by?: string | null;
          voided_at?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deletion_reason?: string | null;
          deleted_status?: "active" | "void" | null;
          created_by?: string;
          created_at?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: {
          id: string;
          name: string;
          is_active: boolean;
          created_by: string;
          created_at: string;
          updated_by: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          is_active?: boolean;
          created_by?: string;
          created_at?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          is_active?: boolean;
          created_by?: string;
          created_at?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          expense_date: string;
          amount: number;
          currency: string;
          category_id: string;
          payee: string;
          paid_by: string;
          note: string | null;
          client_id: string | null;
          status: "active" | "void";
          void_reason: string | null;
          voided_by: string | null;
          voided_at: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          deletion_reason: string | null;
          deleted_status: "active" | "void" | null;
          created_by: string;
          created_at: string;
          updated_by: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          expense_date: string;
          amount: number;
          currency?: string;
          category_id: string;
          payee: string;
          paid_by: string;
          note?: string | null;
          client_id?: string | null;
          status?: "active" | "void";
          void_reason?: string | null;
          voided_by?: string | null;
          voided_at?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deletion_reason?: string | null;
          deleted_status?: "active" | "void" | null;
          created_by?: string;
          created_at?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          expense_date?: string;
          amount?: number;
          currency?: string;
          category_id?: string;
          payee?: string;
          paid_by?: string;
          note?: string | null;
          client_id?: string | null;
          status?: "active" | "void";
          void_reason?: string | null;
          voided_by?: string | null;
          voided_at?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deletion_reason?: string | null;
          deleted_status?: "active" | "void" | null;
          created_by?: string;
          created_at?: string;
          updated_by?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      finance_receipts: {
        Row: {
          id: string;
          expense_id: string;
          storage_path: string;
          content_type: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes: number;
          original_filename: string;
          upload_status: "pending" | "ready" | "failed";
          is_current: boolean;
          created_by: string;
          created_at: string;
          uploaded_by: string | null;
          uploaded_at: string | null;
          updated_by: string;
          updated_at: string;
          replaced_by_receipt_id: string | null;
          replaced_by: string | null;
          replaced_at: string | null;
        };
        Insert: {
          id?: string;
          expense_id: string;
          storage_path: string;
          content_type: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes: number;
          original_filename: string;
          upload_status?: "pending" | "ready" | "failed";
          is_current?: boolean;
          created_by?: string;
          created_at?: string;
          uploaded_by?: string | null;
          uploaded_at?: string | null;
          updated_by?: string;
          updated_at?: string;
          replaced_by_receipt_id?: string | null;
          replaced_by?: string | null;
          replaced_at?: string | null;
        };
        Update: {
          id?: string;
          expense_id?: string;
          storage_path?: string;
          content_type?: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes?: number;
          original_filename?: string;
          upload_status?: "pending" | "ready" | "failed";
          is_current?: boolean;
          created_by?: string;
          created_at?: string;
          uploaded_by?: string | null;
          uploaded_at?: string | null;
          updated_by?: string;
          updated_at?: string;
          replaced_by_receipt_id?: string | null;
          replaced_by?: string | null;
          replaced_at?: string | null;
        };
        Relationships: [];
      };
      profile_photo_cleanup: {
        Row: {
          id: string;
          profile_id: string;
          storage_path: string;
          queued_at: string;
          cleaned_at: string | null;
          last_error: string | null;
        };
        Insert: {
          id?: string;
          profile_id: string;
          storage_path: string;
          queued_at?: string;
          cleaned_at?: string | null;
          last_error?: string | null;
        };
        Update: {
          id?: string;
          profile_id?: string;
          storage_path?: string;
          queued_at?: string;
          cleaned_at?: string | null;
          last_error?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          old_data: Json | null;
          new_data: Json | null;
          ip_address: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      workspace_settings: {
        Row: {
          key: string;
          value: Json;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      quotations: {
        Row: {
          id: string; quotation_number: string; client_id: string;
          status: QuotationStatus; issue_date: string; expiry_date: string;
          currency: string; subtotal: number; tax_total: number; total: number;
          notes: string | null; created_by: string; updated_by: string;
          created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; quotation_number: string; client_id: string;
          status?: QuotationStatus; issue_date: string; expiry_date: string;
          currency?: string; subtotal?: number; tax_total?: number; total?: number;
          notes?: string | null; created_by: string; updated_by: string;
          created_at?: string; updated_at?: string;
        };
        Update: {
          quotation_number?: string; client_id?: string; status?: QuotationStatus;
          issue_date?: string; expiry_date?: string; currency?: string;
          subtotal?: number; tax_total?: number; total?: number;
          notes?: string | null; updated_by?: string; updated_at?: string;
        };
        Relationships: [];
      };
      quotation_items: {
        Row: { id: string; quotation_id: string; description: string; quantity: number; unit_price: number; line_total: number; sort_order: number; created_at: string };
        Insert: { id?: string; quotation_id: string; description: string; quantity: number; unit_price: number; line_total: number; sort_order?: number; created_at?: string };
        Update: { description?: string; quantity?: number; unit_price?: number; line_total?: number; sort_order?: number };
        Relationships: [];
      };
      invoices: {
        Row: {
          id: string; invoice_number: string; quotation_id: string | null; client_id: string;
          status: InvoiceStatus; issue_date: string; due_date: string; currency: string;
          subtotal: number; tax_total: number; total: number; amount_paid: number;
          balance_due: number; notes: string | null; created_by: string;
          updated_by: string; created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; invoice_number: string; quotation_id?: string | null; client_id: string;
          status?: InvoiceStatus; issue_date: string; due_date: string; currency?: string;
          subtotal?: number; tax_total?: number; total?: number; amount_paid?: number;
          balance_due?: number; notes?: string | null; created_by: string;
          updated_by: string; created_at?: string; updated_at?: string;
        };
        Update: {
          quotation_id?: string | null; client_id?: string; status?: InvoiceStatus;
          issue_date?: string; due_date?: string; currency?: string;
          subtotal?: number; tax_total?: number; total?: number;
          amount_paid?: number; balance_due?: number; notes?: string | null;
          updated_by?: string; updated_at?: string;
        };
        Relationships: [];
      };
      invoice_items: {
        Row: { id: string; invoice_id: string; description: string; quantity: number; unit_price: number; line_total: number; sort_order: number; created_at: string };
        Insert: { id?: string; invoice_id: string; description: string; quantity: number; unit_price: number; line_total: number; sort_order?: number; created_at?: string };
        Update: { description?: string; quantity?: number; unit_price?: number; line_total?: number; sort_order?: number };
        Relationships: [];
      };
      invoice_payment_claims: {
        Row: {
          id: string; invoice_id: string; client_id: string; submitted_by: string;
          amount: number; currency: string; payment_method: "bank_transfer" | "card" | "mobile_money" | "cash" | "other";
          transaction_reference: string; note: string | null; status: "pending" | "approved" | "rejected";
          reviewed_by: string | null; reviewed_at: string | null; review_note: string | null;
          created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; invoice_id: string; client_id: string; submitted_by: string;
          amount: number; currency?: string; payment_method: "bank_transfer" | "card" | "mobile_money" | "cash" | "other";
          transaction_reference: string; note?: string | null; status?: "pending" | "approved" | "rejected";
          reviewed_by?: string | null; reviewed_at?: string | null; review_note?: string | null;
          created_at?: string; updated_at?: string;
        };
        Update: {
          amount?: number; currency?: string; payment_method?: "bank_transfer" | "card" | "mobile_money" | "cash" | "other";
          transaction_reference?: string; note?: string | null; status?: "pending" | "approved" | "rejected";
          reviewed_by?: string | null; reviewed_at?: string | null; review_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoice_payment_claim_attachments: {
        Row: {
          id: string;
          claim_id: string;
          uploaded_by: string;
          storage_path: string;
          original_filename: string;
          content_type: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes: number;
          upload_status: "ready" | "failed";
          created_at: string;
        };
        Insert: {
          id?: string;
          claim_id: string;
          uploaded_by: string;
          storage_path: string;
          original_filename: string;
          content_type: "application/pdf" | "image/jpeg" | "image/png";
          size_bytes: number;
          upload_status?: "ready" | "failed";
          created_at?: string;
        };
        Update: {
          upload_status?: "ready" | "failed";
        };
        Relationships: [];
      };
      finance_document_sequences: {
        Row: { document_type: "quotation" | "invoice"; prefix: string; current_number: number };
        Insert: { document_type: "quotation" | "invoice"; prefix: string; current_number?: number };
        Update: { prefix?: string; current_number?: number };
        Relationships: [];
      };
      client_documents: {
        Row: {
          id: string; client_id: string; project_id: string | null;
          title: string; category: "contract" | "proposal" | "report" | "deliverable" | "evidence" | "other";
          visibility: "internal" | "client_visible"; uploaded_by: string;
          created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; client_id: string; project_id?: string | null;
          title: string; category: "contract" | "proposal" | "report" | "deliverable" | "evidence" | "other";
          visibility?: "internal" | "client_visible"; uploaded_by: string;
          created_at?: string; updated_at?: string;
        };
        Update: {
          client_id?: string; project_id?: string | null; title?: string;
          category?: "contract" | "proposal" | "report" | "deliverable" | "evidence" | "other";
          visibility?: "internal" | "client_visible"; updated_at?: string;
        };
        Relationships: [];
      };
      client_document_versions: {
        Row: {
          id: string; document_id: string; version_number: number;
          storage_path: string; original_filename: string;
          content_type: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "image/jpeg" | "image/png";
          size_bytes: number; uploaded_by: string; created_at: string;
        };
        Insert: {
          id?: string; document_id: string; version_number: number;
          storage_path: string; original_filename: string;
          content_type: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "image/jpeg" | "image/png";
          size_bytes: number; uploaded_by: string; created_at?: string;
        };
        Update: {
          version_number?: number; original_filename?: string;
          content_type?: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "image/jpeg" | "image/png";
          size_bytes?: number;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          type: NotificationType;
          title: string;
          body: string;
          entity_type: string | null;
          entity_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          type: NotificationType;
          title: string;
          body: string;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          recipient_id?: string;
          type?: NotificationType;
          title?: string;
          body?: string;
          entity_type?: string | null;
          entity_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          recipient_id: string;
          in_app_enabled: boolean;
          email_enabled: boolean;
          ticket_updates: boolean;
          work_request_updates: boolean;
          chat_messages: boolean;
          billing_updates: boolean;
          document_updates: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          recipient_id: string;
          in_app_enabled?: boolean;
          email_enabled?: boolean;
          ticket_updates?: boolean;
          work_request_updates?: boolean;
          chat_messages?: boolean;
          billing_updates?: boolean;
          document_updates?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          recipient_id?: string;
          in_app_enabled?: boolean;
          email_enabled?: boolean;
          ticket_updates?: boolean;
          work_request_updates?: boolean;
          chat_messages?: boolean;
          billing_updates?: boolean;
          document_updates?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      email_attempts: {
        Row: {
          id: string;
          recipient_email: string;
          sender_profile_id: string | null;
          template_type: EmailAttemptTemplateType;
          subject: string;
          status: EmailAttemptStatus;
          provider: string;
          attempt_count: number;
          error_code: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          recipient_email: string;
          sender_profile_id?: string | null;
          template_type: EmailAttemptTemplateType;
          subject: string;
          status: EmailAttemptStatus;
          provider?: string;
          attempt_count?: number;
          error_code?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          recipient_email?: string;
          sender_profile_id?: string | null;
          template_type?: EmailAttemptTemplateType;
          subject?: string;
          status?: EmailAttemptStatus;
          provider?: string;
          attempt_count?: number;
          error_code?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_attempts_sender_profile_id_fkey";
            columns: ["sender_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_email_mailboxes: {
        Row: {
          profile_id: string;
          smtp_host: string;
          smtp_port: number;
          smtp_username: string;
          sender_email: string;
          password_ciphertext: string;
          password_nonce: string;
          password_auth_tag: string;
          configured_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          profile_id: string;
          smtp_host: string;
          smtp_port: number;
          smtp_username: string;
          sender_email: string;
          password_ciphertext: string;
          password_nonce: string;
          password_auth_tag: string;
          configured_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          profile_id?: string;
          smtp_host?: string;
          smtp_port?: number;
          smtp_username?: string;
          sender_email?: string;
          password_ciphertext?: string;
          password_nonce?: string;
          password_auth_tag?: string;
          configured_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_email_mailboxes_configured_by_fkey";
            columns: ["configured_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_email_mailboxes_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      connect_can_access_workspace: {
        Args: { target_workspace_id: string };
        Returns: boolean;
      };
      connect_enforce_rate_limit: {
        Args: {
          target_bucket_key: string;
          target_limit: number;
          target_window_seconds: number;
        };
        Returns: boolean;
      };
      connect_can_manage_workspace: {
        Args: { target_workspace_id: string };
        Returns: boolean;
      };
      connect_send_agent_message: {
        Args: {
          target_conversation_id: string;
          target_content: string;
        };
        Returns: string;
      };
      connect_assign_conversation_to_self: {
        Args: { target_conversation_id: string };
        Returns: boolean;
      };
      connect_set_conversation_status: {
        Args: {
          target_conversation_id: string;
          target_status: string;
        };
        Returns: boolean;
      };
      consume_mobile_pin_login_bypass: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_mobile_auth_session_valid: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      register_mobile_auth_session: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      finance_ar_aging: {
        Args: { as_of_date?: string };
        Returns: {
          invoice_id: string;
          invoice_number: string;
          client_id: string;
          client_name: string;
          currency: string;
          issue_date: string;
          due_date: string;
          total: number;
          amount_paid: number;
          balance_due: number;
          days_overdue: number;
          bucket: string;
        }[];
      };
      hr_leave_usage: {
        Args: { target_employee_id?: string; target_year?: number };
        Returns: {
          leave_type_id: string;
          leave_type_name: string;
          is_paid: boolean;
          entitled_days: number;
          used_days: number;
          remaining_days: number;
        }[];
      };
      hr_start_onboarding: {
        Args: { target_employee_id: string };
        Returns: number;
      };
      find_approval_rule: {
        Args: { target_entity_type: string; target_amount?: number | null };
        Returns: {
          rule_id: string;
          approver_role: string;
          rule_name: string;
        }[];
      };
      ledger_trial_balance: {
        Args: { target_date?: string };
        Returns: {
          ledger_account_id: string;
          account_code: string;
          account_name: string;
          account_type: string;
          debit_total: number;
          credit_total: number;
          balance: number;
        }[];
      };
      project_space_exchange_code: {
        Args: {
          target_code_hash: string;
          target_rate_key_hash: string;
          target_session_hash: string;
          target_session_seconds: number;
        };
        Returns: {
          project_id: string;
          session_expires_at: string;
        }[];
      };
      project_space_session_project: {
        Args: { target_session_hash: string };
        Returns: { project_id: string; session_id: string }[];
      };
      project_space_revoke_session: {
        Args: { target_session_hash: string };
        Returns: boolean;
      };
      project_space_approve_stage: {
        Args: {
          target_session_hash: string;
          target_stage_id: string;
          target_approver_name: string;
        };
        Returns: boolean;
      };
      project_space_create_thread: {
        Args: {
          target_session_hash: string;
          target_thread_type: string;
          target_title: string;
          target_body: string;
        };
        Returns: string;
      };
      project_space_reply_to_thread: {
        Args: {
          target_session_hash: string;
          target_thread_id: string;
          target_body: string;
        };
        Returns: string;
      };
      project_space_admin_save_details: {
        Args: {
          target_staff_id: string;
          target_project_id: string;
          target_enabled: boolean;
          target_scope_included: string;
          target_scope_excluded: string;
          target_preview_path: string | null;
        };
        Returns: boolean;
      };
      project_space_admin_issue_code: {
        Args: {
          target_staff_id: string;
          target_project_id: string;
          target_code_hash: string;
          target_expires_at: string;
        };
        Returns: string;
      };
      project_space_admin_revoke_code: {
        Args: {
          target_staff_id: string;
          target_project_id: string;
          target_code_id: string;
        };
        Returns: boolean;
      };
      project_space_admin_update_stage: {
        Args: {
          target_staff_id: string;
          target_stage_id: string;
          target_status: string;
          target_summary: string;
        };
        Returns: boolean;
      };
      project_space_admin_update_thread: {
        Args: {
          target_staff_id: string;
          target_project_id: string;
          target_thread_id: string;
          target_status: string | null;
          target_body: string;
          target_internal: boolean;
        };
        Returns: boolean;
      };
      create_starter_departments: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      next_contract_number: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      next_purchase_request_number: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      review_invoice_payment_claim: {
        Args: {
          target_claim_id: string;
          target_decision: string;
          target_review_note: string | null;
        };
        Returns: string;
      };
      consume_auth_action_rate_limit: {
        Args: {
          target_action: string;
          target_key_hash: string;
          target_limit: number;
          target_window_seconds: number;
        };
        Returns: boolean;
      };
      offboard_staff_member: {
        Args: { target_profile_id: string };
        Returns: number;
      };
      next_finance_document_number: {
        Args: { target_document_type: string; target_prefix?: string | null };
        Returns: string;
      };
      read_my_profile: {
        Args: Record<PropertyKey, never>;
        Returns: {
          profile_id: string;
          email: string;
          full_name: string | null;
          position: string | null;
          avatar_path: string | null;
          bio: string | null;
          phone: string | null;
          timezone: string;
          client_email_visible: boolean;
          client_phone_visible: boolean;
        }[];
      };
      update_my_profile: {
        Args: {
          new_full_name: string | null;
          new_phone: string | null;
          new_bio: string | null;
          new_timezone: string;
        };
        Returns: undefined;
      };
      set_profile_position: {
        Args: { target_profile_id: string; new_position: string | null };
        Returns: undefined;
      };
      set_profile_avatar_path_by_server: {
        Args: {
          target_profile_id: string;
          actor_profile_id: string;
          new_avatar_path: string | null;
        };
        Returns: string | null;
      };
      list_assigned_client_user_profiles: {
        Args: { target_client_id: string };
        Returns: {
          client_id: string;
          profile_id: string;
          full_name: string | null;
          email: string;
          avatar_path: string | null;
          position: string | null;
          bio: string | null;
          phone: string | null;
          timezone: string;
        }[];
      };
      list_client_assigned_staff: {
        Args: Record<PropertyKey, never>;
        Returns: {
          client_id: string;
          profile_id: string;
          full_name: string | null;
          avatar_path: string | null;
          position: string | null;
        }[];
      };
      list_client_assigned_staff_contact: {
        Args: Record<PropertyKey, never>;
        Returns: {
          client_id: string;
          profile_id: string;
          email: string | null;
          phone: string | null;
        }[];
      };
      can_view_profile_avatar: {
        Args: { target_profile_id: string };
        Returns: boolean;
      };
      change_staff_role: {
        Args: { target_role: AppRole; target_user_id: string };
        Returns: undefined;
      };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: AppRole | null;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_staff: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_assigned_to_client: {
        Args: { target_client_id: string };
        Returns: boolean;
      };
      user_client_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      is_assigned_manager_to_client: {
        Args: { target_client_id: string };
        Returns: boolean;
      };
      is_project_member: {
        Args: { target_project_id: string };
        Returns: boolean;
      };
      is_assigned_to_project_client: {
        Args: { target_project_id: string };
        Returns: boolean;
      };
      is_project_client: {
        Args: { target_project_id: string };
        Returns: boolean;
      };
      can_manage_project: {
        Args: { target_project_id: string };
        Returns: boolean;
      };
      is_subscribed_to_service: {
        Args: { target_service_id: string };
        Returns: boolean;
      };
      client_monthly_service_usage: {
        Args: { target_month: string };
        Returns: {
          subscription_id: string;
          service_id: string;
          service_name: string;
          hours_per_month: number;
          billing_cycle: "monthly" | "one_time";
          hours_used: number;
          hours_remaining: number;
          has_active_timer: boolean;
        }[];
      };
      start_staff_attendance: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      end_staff_attendance: {
        Args: { target_session_id: string };
        Returns: string;
      };
      start_staff_work_timer: {
        Args: {
          target_subscription_id: string;
          target_project_id?: string | null;
          target_task_id?: string | null;
          target_description?: string;
        };
        Returns: string;
      };
      stop_staff_work_timer: {
        Args: { target_timer_id: string };
        Returns: number;
      };
      create_client_service_package_invoice: {
        Args: {
          target_client_id: string;
          target_service_id: string;
          target_hours: number;
          target_billing_cycle: "monthly" | "one_time";
          target_start_date: string;
          target_end_date: string | null;
          target_due_date: string;
          target_agent_id: string;
          target_number_prefix?: string | null;
        };
        Returns: {
          subscription_id: string;
          invoice_id: string;
          invoice_number: string;
        }[];
      };
      admin_service_rate_cards: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          name: string;
          hourly_rate_usd: number;
          active: boolean;
        }[];
      };
      admin_subscription_rate_cards: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          client_id: string;
          service_id: string;
          hours_per_month: number;
          hourly_rate_usd: number;
          monthly_cost_usd: number;
          start_date: string;
          end_date: string | null;
          status: SubscriptionStatus;
        }[];
      };
      list_project_staff: {
        Args: { target_client_id: string };
        Returns: {
          id: string;
          full_name: string | null;
          role: Extract<AppRole, "manager" | "employee">;
          job_title: string | null;
        }[];
      };
      convert_work_request_to_project: {
        Args: { target_request_id: string };
        Returns: string;
      };
      has_finance_access: {
        Args: { required_level: string };
        Returns: boolean;
      };
      list_finance_clients: {
        Args: Record<PropertyKey, never>;
        Returns: { client_id: string; company_name: string }[];
      };
      log_finance_export: {
        Args:
          | {
              export_kind: string;
              export_from: string;
              export_through: string;
              include_voided: boolean;
              include_deleted: boolean;
            }
          | {
              export_kind: string;
              export_from: string;
              export_through: string;
              include_voided: boolean;
            };
        Returns: string;
      };
      soft_delete_finance_payment: {
        Args: { target_payment_id: string; reason: string };
        Returns: undefined;
      };
      restore_finance_payment: {
        Args: { target_payment_id: string };
        Returns: undefined;
      };
      soft_delete_finance_expense: {
        Args: { target_expense_id: string; reason: string };
        Returns: undefined;
      };
      restore_finance_expense: {
        Args: { target_expense_id: string };
        Returns: undefined;
      };
      log_finance_receipt_download: {
        Args: { receipt_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      app_role: AppRole;
      profile_status: ProfileStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

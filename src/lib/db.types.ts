
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "accounts": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"id": string,"is_default": boolean,"name": string,"opening_balance": number,"type": Database["public"]['Enums']["account_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"name": string,"opening_balance"?: number,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"name"?: string,"opening_balance"?: number,"type"?: Database["public"]['Enums']["account_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"api_tokens": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"last_used_at": string | null,"revoked_at": string | null,"token_hash": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label": string,"last_used_at"?: string | null,"revoked_at"?: string | null,"token_hash": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"token_hash"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": Database["public"]['Enums']["audit_action"],"after": Json | null,"before": Json | null,"created_at": string,"id": number,"row_id": string,"table_name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["audit_action"],"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: never,"row_id": string,"table_name": string,"user_id": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["audit_action"],"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"id"?: never,"row_id"?: string,"table_name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"budget_lines": {
                  Row: {
                    "assigned_amount": number,"budget_month_id": string,"created_at": string,"envelope_id": string,"is_override": boolean,"note": string | null,"pct": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_amount"?: number,"budget_month_id": string,"created_at"?: string,"envelope_id": string,"is_override"?: boolean,"note"?: string | null,"pct"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "assigned_amount"?: number,"budget_month_id"?: string,"created_at"?: string,"envelope_id"?: string,"is_override"?: boolean,"note"?: string | null,"pct"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_budget_lines_budget_month"
      columns: ["user_id","budget_month_id"]
isOneToOne: false
      referencedRelation: "budget_months"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_budget_lines_envelope"
      columns: ["user_id","envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"budget_months": {
                  Row: {
                    "bhxh_salary": number | null,"carried_in": number,"closed_at": string | null,"closed_net": number | null,"closed_unassigned": number | null,"closed_uncovered": number | null,"created_at": string,"id": string,"income_gross": number | null,"income_planned": number,"month": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bhxh_salary"?: number | null,"carried_in"?: number,"closed_at"?: string | null,"closed_net"?: number | null,"closed_unassigned"?: number | null,"closed_uncovered"?: number | null,"created_at"?: string,"id"?: string,"income_gross"?: number | null,"income_planned"?: number,"month": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "bhxh_salary"?: number | null,"carried_in"?: number,"closed_at"?: string | null,"closed_net"?: number | null,"closed_unassigned"?: number | null,"closed_uncovered"?: number | null,"created_at"?: string,"id"?: string,"income_gross"?: number | null,"income_planned"?: number,"month"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"envelope_aliases": {
                  Row: {
                    "alias": string,"created_at": string,"envelope_id": string,"id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"created_at"?: string,"envelope_id": string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "alias"?: string,"created_at"?: string,"envelope_id"?: string,"id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_envelope_aliases_envelope"
      columns: ["user_id","envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"envelope_groups": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"sort_order": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"envelope_movements": {
                  Row: {
                    "amount": number,"created_at": string,"from_envelope_id": string | null,"id": string,"month": string,"note": string | null,"reason": Database["public"]['Enums']["movement_reason"],"repayment_id": string | null,"to_envelope_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"from_envelope_id"?: string | null,"id"?: string,"month": string,"note"?: string | null,"reason": Database["public"]['Enums']["movement_reason"],"repayment_id"?: string | null,"to_envelope_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"from_envelope_id"?: string | null,"id"?: string,"month"?: string,"note"?: string | null,"reason"?: Database["public"]['Enums']["movement_reason"],"repayment_id"?: string | null,"to_envelope_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_envelope_movements_from_envelope"
      columns: ["user_id","from_envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_envelope_movements_repayment"
      columns: ["user_id","repayment_id"]
isOneToOne: false
      referencedRelation: "repayments"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_envelope_movements_to_envelope"
      columns: ["user_id","to_envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"envelopes": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"description": string | null,"group_id": string,"icon": string | null,"id": string,"name": string,"pour_pct": number,"rollover": boolean,"sort_order": number,"target_amount": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"group_id": string,"icon"?: string | null,"id"?: string,"name": string,"pour_pct"?: number,"rollover"?: boolean,"sort_order"?: number,"target_amount"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string | null,"group_id"?: string,"icon"?: string | null,"id"?: string,"name"?: string,"pour_pct"?: number,"rollover"?: boolean,"sort_order"?: number,"target_amount"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_envelopes_group"
      columns: ["user_id","group_id"]
isOneToOne: false
      referencedRelation: "envelope_groups"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"quick_templates": {
                  Row: {
                    "account_id": string,"amount": number | null,"created_at": string,"envelope_id": string,"id": string,"label": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount"?: number | null,"created_at"?: string,"envelope_id": string,"id"?: string,"label": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number | null,"created_at"?: string,"envelope_id"?: string,"id"?: string,"label"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_quick_templates_account"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_quick_templates_account"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "v_account_balance"
      referencedColumns: ["user_id","account_id"]
    },{
      foreignKeyName: "fk_quick_templates_envelope"
      columns: ["user_id","envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"recurring_bills": {
                  Row: {
                    "account_id": string,"archived_at": string | null,"created_at": string,"due_day": number,"envelope_id": string | null,"expected_amount": number | null,"first_month": string,"id": string,"last_month": string | null,"name": string,"to_account_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"archived_at"?: string | null,"created_at"?: string,"due_day": number,"envelope_id"?: string | null,"expected_amount"?: number | null,"first_month": string,"id"?: string,"last_month"?: string | null,"name": string,"to_account_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string,"archived_at"?: string | null,"created_at"?: string,"due_day"?: number,"envelope_id"?: string | null,"expected_amount"?: number | null,"first_month"?: string,"id"?: string,"last_month"?: string | null,"name"?: string,"to_account_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_recurring_bills_account"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_recurring_bills_account"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "v_account_balance"
      referencedColumns: ["user_id","account_id"]
    },{
      foreignKeyName: "fk_recurring_bills_envelope"
      columns: ["user_id","envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_recurring_bills_to_account"
      columns: ["user_id","to_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_recurring_bills_to_account"
      columns: ["user_id","to_account_id"]
isOneToOne: false
      referencedRelation: "v_account_balance"
      referencedColumns: ["user_id","account_id"]
    }
                  ]
                },"repayments": {
                  Row: {
                    "closed_month": string | null,"covered_envelope_id": string | null,"created_at": string,"first_month": string,"fund_id": string,"id": string,"monthly": number,"payer_envelope_id": string,"stopped_at": string | null,"total": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_month"?: string | null,"covered_envelope_id"?: string | null,"created_at"?: string,"first_month": string,"fund_id": string,"id"?: string,"monthly": number,"payer_envelope_id": string,"stopped_at"?: string | null,"total": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "closed_month"?: string | null,"covered_envelope_id"?: string | null,"created_at"?: string,"first_month"?: string,"fund_id"?: string,"id"?: string,"monthly"?: number,"payer_envelope_id"?: string,"stopped_at"?: string | null,"total"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_repayments_covered_envelope"
      columns: ["user_id","covered_envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_repayments_fund"
      columns: ["user_id","fund_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_repayments_payer_envelope"
      columns: ["user_id","payer_envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "close_overspend": Database["public"]['Enums']["overspend_option"] | null,"close_overspend_fund_id": string | null,"close_shortfall": Database["public"]['Enums']["shortfall_option"],"close_surplus": Database["public"]['Enums']["surplus_option"],"created_at": string,"default_account_id": string | null,"emergency_envelope_id": string | null,"emergency_target_months": number,"overspend_alert_pct": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "close_overspend"?: Database["public"]['Enums']["overspend_option"] | null,"close_overspend_fund_id"?: string | null,"close_shortfall"?: Database["public"]['Enums']["shortfall_option"],"close_surplus"?: Database["public"]['Enums']["surplus_option"],"created_at"?: string,"default_account_id"?: string | null,"emergency_envelope_id"?: string | null,"emergency_target_months"?: number,"overspend_alert_pct"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "close_overspend"?: Database["public"]['Enums']["overspend_option"] | null,"close_overspend_fund_id"?: string | null,"close_shortfall"?: Database["public"]['Enums']["shortfall_option"],"close_surplus"?: Database["public"]['Enums']["surplus_option"],"created_at"?: string,"default_account_id"?: string | null,"emergency_envelope_id"?: string | null,"emergency_target_months"?: number,"overspend_alert_pct"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_settings_close_overspend_fund"
      columns: ["user_id","close_overspend_fund_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_settings_default_account"
      columns: ["user_id","default_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_settings_default_account"
      columns: ["user_id","default_account_id"]
isOneToOne: false
      referencedRelation: "v_account_balance"
      referencedColumns: ["user_id","account_id"]
    },{
      foreignKeyName: "fk_settings_emergency_envelope"
      columns: ["user_id","emergency_envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "account_id": string,"amount": number,"bill_id": string | null,"bill_month": string | null,"client_id": string | null,"created_at": string,"deleted_at": string | null,"envelope_id": string | null,"id": string,"merchant": string | null,"note": string | null,"occurred_at": string,"source": Database["public"]['Enums']["txn_source"],"split_id": string | null,"status": Database["public"]['Enums']["txn_status"],"tags": (string)[],"to_account_id": string | null,"type": Database["public"]['Enums']["txn_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"bill_id"?: string | null,"bill_month"?: string | null,"client_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"envelope_id"?: string | null,"id"?: string,"merchant"?: string | null,"note"?: string | null,"occurred_at"?: string,"source"?: Database["public"]['Enums']["txn_source"],"split_id"?: string | null,"status"?: Database["public"]['Enums']["txn_status"],"tags"?: (string)[],"to_account_id"?: string | null,"type": Database["public"]['Enums']["txn_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"bill_id"?: string | null,"bill_month"?: string | null,"client_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"envelope_id"?: string | null,"id"?: string,"merchant"?: string | null,"note"?: string | null,"occurred_at"?: string,"source"?: Database["public"]['Enums']["txn_source"],"split_id"?: string | null,"status"?: Database["public"]['Enums']["txn_status"],"tags"?: (string)[],"to_account_id"?: string | null,"type"?: Database["public"]['Enums']["txn_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_transactions_account"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_transactions_account"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "v_account_balance"
      referencedColumns: ["user_id","account_id"]
    },{
      foreignKeyName: "fk_transactions_bill"
      columns: ["user_id","bill_id"]
isOneToOne: false
      referencedRelation: "recurring_bills"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_transactions_envelope"
      columns: ["user_id","envelope_id"]
isOneToOne: false
      referencedRelation: "envelopes"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_transactions_to_account"
      columns: ["user_id","to_account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "fk_transactions_to_account"
      columns: ["user_id","to_account_id"]
isOneToOne: false
      referencedRelation: "v_account_balance"
      referencedColumns: ["user_id","account_id"]
    }
                  ]
                }
          }
          Views: {
            "v_account_balance": {
                  Row: {
                    "account_id": string,"balance": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_envelope_month": {
                  Row: {
                    "assigned": number | null,"envelope_id": string | null,"month": string | null,"moved": number | null,"spent": number | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_month_summary": {
                  Row: {
                    "assigned": number,"carried_in": number,"closed_at": string | null,"income_planned": number,"month": string,"spent": number,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "fn_assert_month_open":
{ Args: { "p_month": string,"p_user_id": string }; Returns: undefined
                           },
"fn_close_month":
{ Args: { "p_carried_out": number,"p_changes": Json,"p_expected_net": number,"p_month": string,"p_overspend": Database["public"]['Enums']["overspend_option"],"p_overspend_fund_id": string,"p_shortfall"?: Database["public"]['Enums']["shortfall_option"],"p_surplus": Database["public"]['Enums']["surplus_option"],"p_unassigned": number,"p_uncovered": number }; Returns: undefined
                           },
"fn_close_month_with_parts":
{ Args: { "p_carried_out": number,"p_changes": Json,"p_cuts": Json,"p_expected_net": number,"p_loans": Json,"p_month": string,"p_overspend": Database["public"]['Enums']["overspend_option"],"p_overspend_fund_id": string,"p_surplus": Database["public"]['Enums']["surplus_option"] }; Returns: undefined
                           },
"fn_cover_envelope":
{ Args: { "p_envelope_id": string,"p_month": string,"p_short": number,"p_sources": Json }; Returns: undefined
                           },
"fn_create_month":
{ Args: { "p_month": string }; Returns: undefined
                           },
"fn_fund_available":
{ Args: { "p_month": string }; Returns: {
              "available": number,"envelope_id": string
            }[]
                           },
"fn_fund_balances":
{ Args: { "p_month": string }; Returns: {
              "assigned": number,"balance": number,"envelope_id": string,"moved": number,"opening": number,"spent": number
            }[]
                           },
"fn_ingest_expense":
{ Args: { "p_account"?: string,"p_amount": number,"p_client_id": string,"p_envelope"?: string,"p_note"?: string,"p_occurred_at"?: string,"p_token": string }; Returns: {
              "account": string,"amount": number,"envelope": string
            }[]
                           },
"fn_ingest_options":
{ Args: { "p_token": string }; Returns: Json
                           },
"fn_initialize_user":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"fn_month_net":
{ Args: { "p_month": string }; Returns: number
                           },
"fn_open_debt":
{ Args: { "p_covered_envelope_id": string,"p_fund_id": string,"p_month": string,"p_owed": number }; Returns: number
                           },
"fn_pay_installments":
{ Args: { "p_month": string }; Returns: undefined
                           },
"fn_reopen_month":
{ Args: { "p_month": string }; Returns: undefined
                           },
"fn_repayments":
{ Args: { "p_month": string }; Returns: {
              "closed_month": string,"covered_envelope_id": string,"first_month": string,"fund_id": string,"id": string,"monthly": number,"paid": number,"paid_later": number,"payer_envelope_id": string,"stopped_at": string,"total": number
            }[]
                           },
"fn_save_budget":
{ Args: { "p_income": number,"p_lines": Json,"p_month": string }; Returns: undefined
                           },
"fn_start_over":
{ Args: { "p_accounts": Json,"p_expected_net": number,"p_funds": Json,"p_income": number,"p_lines": Json,"p_month": string }; Returns: undefined
                           },
"fn_start_repayment":
{ Args: { "p_covered_envelope_id": string,"p_fund_id": string,"p_id": string,"p_month": string,"p_monthly": number,"p_payer_envelope_id": string,"p_total": number }; Returns: undefined
                           },
"fn_stop_repayment":
{ Args: { "p_id": string,"p_month": string }; Returns: undefined
                           },
"fn_take_back_installments":
{ Args: { "p_id": string,"p_month": string }; Returns: undefined
                           },
"fn_token_user":
{ Args: { "p_token": string }; Returns: string
                           },
"fn_undo_cover":
{ Args: { "p_amount": number,"p_from_envelope_id": string,"p_month": string,"p_to_envelope_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_type": "asset"|"liability","audit_action": "insert"|"update"|"delete","movement_reason": "month_close"|"manual"|"budget_cut","overspend_option": "leave"|"one_fund"|"split_funds"|"next_month"|"combined","shortfall_option": "by_percentage"|"refill_first","surplus_option": "keep_pouring"|"redistribute","txn_source": "quickadd"|"manual"|"shortcut"|"import"|"system","txn_status": "confirmed"|"pending","txn_type": "expense"|"income"|"transfer"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_type": ["asset", "liability"],"audit_action": ["insert", "update", "delete"],"movement_reason": ["month_close", "manual", "budget_cut"],"overspend_option": ["leave", "one_fund", "split_funds", "next_month", "combined"],"shortfall_option": ["by_percentage", "refill_first"],"surplus_option": ["keep_pouring", "redistribute"],"txn_source": ["quickadd", "manual", "shortcut", "import", "system"],"txn_status": ["confirmed", "pending"],"txn_type": ["expense", "income", "transfer"]
          }
        }
} as const

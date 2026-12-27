export type ChargeStatus = 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'REFUNDED';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role?: 'operator' | 'admin';
  agencia?: string;
  avatar?: string;
  created: string;
  updated: string;
}

export interface ChargeRecord {
  id: string;
  correlation_id: string;
  woovi_identifier?: string;
  status: ChargeStatus;
  value: number; // integer in centavos
  phone: string;
  comment?: string;
  expires_in: number; // seconds
  woovi_created_at?: string;
  expires_at?: string;
  paid_at?: string;
  refunded_at?: string;
  refunded_value?: number;
  created_by: string;
  created_by_name?: string;
  agencia?: string;
  br_code?: string;
  qr_code_image?: string;
  payment_link_url?: string;
  payer_name?: string;
  payer_tax_id?: string;
  transaction_id?: string;
  created: string;
  updated: string;
  expand?: {
    created_by?: UserRecord;
  };
}

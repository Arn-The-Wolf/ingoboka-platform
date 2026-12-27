import { apiClient } from './client';

export interface PaymentResponse {
  id: string;
  policyId: string;
  completedAt?: string;
  paymentReference: string;
  providerReference?: string;
  status: string;
  amount: number;
  currency: string;
  instructions?: string;
}

export function mapPayment(raw: Record<string, unknown>): PaymentResponse {
  const ref = String(raw.providerReference ?? raw.paymentReference ?? raw.id ?? '');
  return {
    policyId: String(raw.policyId ?? ''),
    completedAt: raw.completedAt ? String(raw.completedAt) : undefined,
    id: String(raw.id ?? ''),
    paymentReference: ref,
    providerReference: ref,
    status: String(raw.status ?? 'PENDING'),
    amount: Number(raw.amount ?? 0),
    currency: String(raw.currency ?? 'RWF'),
    instructions: raw.paymentInstructions ? String(raw.paymentInstructions) : undefined,
  };
}

export const paymentApi = {
  async initiate(payload: { policyId?: string; applicationId?: string }) {
    const { data } = await apiClient.post<Record<string, unknown>>('/payments/initiate', payload);
    return mapPayment(data);
  },

  async history(policyId: string) {
    const { data } = await apiClient.get<{content: Record<string, unknown>[]}>(`/payments/policy/${policyId}`);
    return data.content.map(mapPayment);
  },

  async getStatus(id: string) {
    const { data } = await apiClient.get<Record<string, unknown>>(`/payments/${id}/status`);
    return {
      id: String(data.id ?? id),
      status: String(data.status ?? ''),
      paymentReference: String(data.paymentReference ?? data.providerReference ?? ''),
    };
  },

  /** Poll until payment reaches a terminal state. */
  async pollUntilSettled(
    paymentId: string,
    options?: { intervalMs?: number; maxAttempts?: number }
  ): Promise<string> {
    const intervalMs = options?.intervalMs ?? 3000;
    const maxAttempts = options?.maxAttempts ?? 20;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { status } = await this.getStatus(paymentId);
      const normalized = status.toUpperCase();
      if (['SUCCESS', 'COMPLETED', 'PAID', 'SUCCESSFUL'].includes(normalized)) {
        return status;
      }
      if (['FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(normalized)) {
        throw new Error('Payment failed');
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw new Error('Awaiting confirmation. Check status before paying again.');
  },

  async confirmSandboxPayment(providerReference: string, status: 'SUCCESS' | 'FAILED' = 'SUCCESS') {
    const { data } = await apiClient.post<Record<string, unknown>>('/payments/sandbox/callback', {
      providerReference,
      status,
    });
    return mapPayment(data);
  },
};

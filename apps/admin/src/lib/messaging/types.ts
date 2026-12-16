/** Channel-agnostic chat message model used by the WhatsApp bot. */

export type BotButton = { id: string; title: string };
export type BotListRow = { id: string; title: string; description?: string };

export type BotMessage =
  | { kind: 'text'; text: string; link?: { url: string; label: string } }
  | { kind: 'buttons'; text: string; buttons: BotButton[]; header?: string }
  | { kind: 'list'; text: string; button: string; rows: BotListRow[]; header?: string }
  | { kind: 'image'; url: string; caption?: string }
  | { kind: 'video'; url: string; poster?: string; caption?: string }
  | { kind: 'document'; url: string; filename: string; caption?: string; pages?: number; sizeKb?: number }
  | { kind: 'location'; lat: number; lng: number; name: string; address: string };

export type InboundMessage = {
  from: string;
  text?: string;
  /** Interactive reply id (button / list row) */
  replyId?: string;
  /** Display title of the interactive reply */
  replyTitle?: string;
  /** Location share */
  location?: { lat: number; lng: number };
};

export type BotStage = 'idle' | 'otp' | 'pick-vehicle' | 'await-confirm' | 'pick-duration' | 'sos-active';

export type BotSession = {
  phone: string;
  name: string;
  stage: BotStage;
  driverId?: string;
  otp?: string;
  otpTries?: number;
  vehicleId?: string;
  confirmToken?: string;
  lastReport?: { vehicleId: string; url: string; filename: string };
  pendingAlertId?: string;
  /** Active SOS raised from WhatsApp */
  sos?: { type: 'panic' | 'medical' | 'fire'; ref: string; at: number };
  updatedAt: number;
};

export type BotContext = {
  /** Absolute public base URL (https://…) used for links and media. */
  baseUrl: string;
  now: Date;
  /** Email address to send report copies to. */
  email?: string;
  /**
   * Demo/simulator only: echo the OTP in chat. Live deployments deliver the
   * code out-of-band (WhatsApp authentication template or SMS) via `onOtp`.
   */
  revealOtp?: boolean;
  onOtp?: (phone: string, code: string) => void;
  /** Called when a user confirms an SOS from WhatsApp (wire to the panic pipeline). */
  onEmergency?: (e: { phone: string; type: 'panic' | 'medical' | 'fire'; location?: { lat: number; lng: number } }) => void;
};

export interface MessagingProvider {
  readonly id: 'whatsapp-cloud' | 'demo';
  send(to: string, message: BotMessage): Promise<{ ok: boolean; id?: string; error?: string }>;
  /** Deliver a one-time code out-of-band (authentication template). */
  sendOtp?(to: string, code: string): Promise<{ ok: boolean; id?: string; error?: string }>;
}

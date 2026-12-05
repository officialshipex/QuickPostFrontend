import { apiClient } from '../apiClient';

export interface TicketMessage {
  sender: 'user' | 'admin';
  senderName: string;
  message: string;
  sentAt: string;
}

export interface Ticket {
  _id: string;
  ticketNumber: string;
  category: string;
  subcategory: string;
  awbType?: string;
  awbNumbers: string[];
  message: string;
  attachments: string[];
  fullname: string;
  phoneNumber: string;
  userId: string;
  email: string;
  /** email the seller gave for replies (absent = their registered email) */
  replyEmail?: string;
  isAdmin: boolean;
  company: string;
  status: 'new' | 'open' | 'awaiting_response' | 'closed' | 'active' | 'resolved' | 'deleted';
  messages: TicketMessage[];
  createdAt: string;
  lastRepliedAt?: string;
  /** Queue the ticket is in (absent on tickets made before teams existed = support) */
  team?: SupportTeam;
  /** Staff-only notes (transfers between teams, notes) — the server never sends them to the seller */
  internalNotes?: TicketInternalNote[];
  /** Raised by a sales person for this seller (Sales panel → Create ticket); staff also get the employee code */
  raisedBy?: { kind?: 'sales'; name?: string; employeeId?: string };
  /** The sales person who took it from the sales team's queue (staff only) */
  salesAssignee?: { name?: string; employeeId?: string; at?: string };
}

/** sales: Support gave it to the sales team — the first sales person to open it takes it (salesAssignee) */
export type SupportTeam = 'support' | 'tech' | 'sales';
export const TEAM_LABEL: Record<SupportTeam, string> = { support: 'Support', tech: 'Tech', sales: 'Sales' };
export const teamOf = (t: Pick<Ticket, 'team'>): SupportTeam => (t.team === 'tech' ? 'tech' : t.team === 'sales' ? 'sales' : 'support');
/** The sales person a ticket belongs to (raised it on a call, or took it from the sales team's queue) */
export const salesOwnerName = (t: Pick<Ticket, 'raisedBy' | 'salesAssignee'>): string | null =>
  (t.raisedBy?.kind === 'sales' ? t.raisedBy.name || 'Sales person' : null) || t.salesAssignee?.name || null;

export interface TicketInternalNote {
  /** handback: Support sent a sales-raised ticket back to the sales person; sales: the sales person's note */
  kind: 'transfer' | 'note' | 'handback' | 'sales' | 'claim';
  fromTeam?: SupportTeam;
  toTeam?: SupportTeam;
  note: string;
  byName?: string;
  at: string;
}

export const getAllTickets = async (): Promise<Ticket[]> => {
  const { data } = await apiClient.get('/support');
  return Array.isArray(data) ? data : [];
};

/** Tickets in one team's queue (Sales panel). The server may already filter by `team`; we filter again to be safe. */
export const getTeamTickets = async (team: SupportTeam): Promise<Ticket[]> => {
  const { data } = await apiClient.get(`/support?team=${team}`);
  const list: Ticket[] = Array.isArray(data) ? data : [];
  return list.filter(t => teamOf(t) === team);
};

export const getUserTickets = async (): Promise<Ticket[]> => {
  const { data } = await apiClient.get('/support/user');
  return Array.isArray(data) ? data : [];
};

export const viewTicket = async (id: string): Promise<Ticket> => {
  const { data } = await apiClient.put(`/support/${id}/view`);
  return data.ticket;
};

export const replyToTicket = async (
  id: string,
  message: string,
  senderRole: 'admin' | 'user',
  senderName: string
): Promise<Ticket> => {
  const { data } = await apiClient.post(`/support/${id}/reply`, {
    message,
    senderRole,
    senderName,
  });
  return data.ticket;
};

/** Staff: move a ticket to the other team's queue, with a note for that team */
export const transferTicket = async (id: string, team: SupportTeam, note: string): Promise<Ticket> => {
  const { data } = await apiClient.put(`/support/${id}/transfer`, { team, note });
  return data.ticket;
};

/** Staff: a note only the support and tech teams see */
export const addInternalNote = async (id: string, note: string): Promise<Ticket> => {
  const { data } = await apiClient.post(`/support/${id}/notes`, { note });
  return data.ticket;
};

/** Staff: send a ticket a sales person raised back to them (they call the seller again), optionally closing it */
export const handbackTicket = async (id: string, note: string, close: boolean): Promise<Ticket> => {
  const { data } = await apiClient.put(`/support/${id}/handback`, { note, close });
  return data.ticket;
};

/** Photos a seller can attach to a new ticket (the server checks the same and re-saves them as JPEG) */
export const TICKET_IMAGE_LIMIT = 3;
export const TICKET_IMAGE_MAX_MB = 10;
export const TICKET_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Message lengths: a seller's ticket / reply, and a staff reply (backend services/TicketController.js) */
export const TICKET_MESSAGE_MAX = 2000;
export const STAFF_REPLY_MAX = 5000;

const IMAGE_PATH_RE = /\.(jpe?g|png|webp|gif)$/i;
export const isImagePath = (p: string) => IMAGE_PATH_RE.test(p || '');

/** One of a ticket's attachments, fetched with the login (the file is not public) */
export const fetchTicketAttachment = async (id: string, index: number): Promise<Blob> => {
  const { data } = await apiClient.get(`/support/${id}/attachments/${index}`, { responseType: 'blob' });
  return data;
};

export const closeTicket = async (id: string): Promise<Ticket> => {
  const { data } = await apiClient.put(`/support/${id}/close`);
  return data.ticket;
};

export const createTicket = async (fields: {
  category: string;
  subcategory: string;
  awbNumbers?: string;
  message: string;
  fullname: string;
  phoneNumber: string;
  email: string;
  company: string;
  /** optional: where staff replies are emailed (empty = the registered email) */
  replyEmail?: string;
}, images: File[] = []): Promise<Ticket> => {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => { if (v) form.append(k, v); });
  images.forEach(file => form.append('attachments', file));
  const { data } = await apiClient.post('/support', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.ticket;
};

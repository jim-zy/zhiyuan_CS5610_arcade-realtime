import { verify } from "hono/jwt";

export interface TicketPayload {
    userId: string;
    username: string;
    roomId: string;
}

const TICKET_SECRET = process.env.TICKET_SECRET ?? '';

export async function verifyTicket(raw: string): Promise<TicketPayload | null> {
    try {
        const payload = await verify(raw, TICKET_SECRET, 'HS256');
        if (typeof payload.userId === 'string' 
            && typeof payload.username === 'string' 
            && typeof payload.roomId === 'string') {
            return {
                userId: payload.userId,
                username: payload.username,
                roomId: payload.roomId
            };
        }
        return null;
    } catch (error) {
        console.error("Error verifying ticket:", error);
        return null;
    }
}
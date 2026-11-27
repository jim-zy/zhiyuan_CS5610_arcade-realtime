import type { Room } from "./rooms.js";
import type { WSContext, WSMessageReceive } from "hono/ws";
import type { ClientMessage } from "@peacestay/arcade-core";
import { verifyTicket } from "./tickets.js";
import { getOrCreateRoom, broadcastToRoom, rooms, send, DISCONNECT_TIMEOUT_MS, closeRoomIfFinished } from "./rooms.js";
import { handleGameMessage, handleTimeout } from "./game.js";
import { parseClientMessage, setConnected } from "@peacestay/arcade-core";

export interface Connection {
    userId: string | null;
    room: Room | null;
}

export async function handleMessage(conn: Connection, data: WSMessageReceive, ws: WSContext): Promise<void> {
    const msg = readMessage(data, ws);
    if (!msg) {
        console.error("Failed to read message");
        return;
    }

    if (conn.userId === null) {
        await handleAuth(conn, msg, ws);
        return;
    }
    if (conn.room === null) return;
    
    try {
        handleGameMessage(conn.room, conn.userId, msg);
        broadcastToRoom(conn.room);
        closeRoomIfFinished(conn.room);
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Error handling message';
        send(ws, { type: "error", payload: { message: message } });
    }
}

function readMessage(data: WSMessageReceive, ws: WSContext): ClientMessage | null {
    if (typeof data !== "string") {
        send(ws, { type: "error", payload: { message: "Message must be a string" } });
        return null;
    }
    try {
        const msg = parseClientMessage(JSON.parse(data));
        return msg;
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid message';
        send(ws, { type: "error", payload: { message: message } });
        return null;
    }
}

async function handleAuth(conn: Connection, msg: ClientMessage, ws: WSContext): Promise<void> {
    if (msg.type !== "auth") {
        send(ws, { type: "error", payload: { message: "Send auth first" } });
        return;
    }
    const ticket = await verifyTicket(msg.payload.ticket);
    if (!ticket) {
        send(ws, { type: "error", payload: { message: "Invalid ticket" } });
        ws.close(1008, "Invalid ticket");
        return;
    }
    const room = getOrCreateRoom(ticket.roomId);
    const existing = room.members.get(ticket.userId);
    if (room.state === null) {
        room.members.set(ticket.userId, { username: ticket.username, ws, timer: null });
    } else if (existing) {
        if (existing.timer) {
            clearTimeout(existing.timer);
            existing.timer = null;
        }
        existing.ws = ws;
        room.state = setConnected(room.state, ticket.userId, true);
    } else {
        send(ws, { type: "error", payload: { message: "Game already started" } });
        ws.close(1008, "Game already started");
        return;
    }
    conn.room = room;
    conn.userId = ticket.userId;
    broadcastToRoom(room);
}

export function handleClose(conn: Connection, ws: WSContext): void {
    const room = conn.room;
    const userId = conn.userId;
    if (!room || !userId) return;
    const member = room.members.get(userId);
    if (member?.ws !== ws) return;
    if (room.state === null) {
        room.members.delete(userId);
        if (room.members.size === 0) rooms.delete(room.id);
    } else {
        member.ws = null;
        room.state = setConnected(room.state, userId, false);
        if (room.state.status === 'playing') {
            member.timer = setTimeout(() => handleTimeout(room, userId), DISCONNECT_TIMEOUT_MS);
        }
    }
    broadcastToRoom(room);
}
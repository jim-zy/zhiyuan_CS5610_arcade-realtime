import type { WSContext } from "hono/ws";
import type { GameState, ServerMessage } from "@peacestay/arcade-core";
import { viewFor } from "@peacestay/arcade-core";

export const DISCONNECT_TIMEOUT_MS = Number(process.env.DISCONNECT_TIMEOUT_MS) || 60000; // 60 seconds

export interface Member {
    username: string;
    ws: WSContext | null;
    timer: NodeJS.Timeout | null;
}

export interface Room {
    id: string;
    state: GameState | null;
    members: Map<string, Member>;
}

export const rooms = new Map<string, Room>();

export function getOrCreateRoom(id: string): Room {
    let room = rooms.get(id);
    if (!room) {
        room = {
            id,
            state: null,
            members: new Map<string, Member>()
        };
        rooms.set(id, room);
    }
    return room;
}

export function send(ws: WSContext, message: ServerMessage): void {
    try {
        ws.send(JSON.stringify(message));
    } catch (error) {
        console.error("Error sending message:", error);
    }
}


export function broadcastToRoom(room: Room): void {
    if (!room.state) {
        const players = [...room.members].map(([id, m]) => (
            { id, username: m.username, connected: m.ws !== null }
        ));
        const message: ServerMessage = { type: 'lobby', 
            payload: { roomId: room.id, players: players } };

        for (const [_, member] of room.members) {
            if (member.ws) {
                send(member.ws, message);
            }
        }
    } else {
        for (const [userId, member] of room.members) {
            const message: ServerMessage = { type: 'state', payload: viewFor(room.state, userId) };
            if (member.ws) {
                send(member.ws, message);
            }
        }
    }
}

export function closeRoomIfFinished(room: Room): void {
    if (room.state?.status !== 'finished') return;
    for ( const member of room.members.values()) {
        if (member.timer) {
            clearTimeout(member.timer);
            member.timer = null;
        }
    }
    rooms.delete(room.id);
}

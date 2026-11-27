import type { Room } from './rooms.js';
import { notifyStart, notifyResult } from './api.js';
import { broadcastToRoom, closeRoomIfFinished } from './rooms.js';
import type { ClientMessage, Player } from '@peacestay/arcade-core';
import { startGame, applyBid, applyChallenge, removePlayer } from '@peacestay/arcade-core';


export function handleGameMessage(room: Room, userId: string, msg: ClientMessage): void {
    switch (msg.type) {
        case 'auth':
            throw new Error('Already authenticated');

        case 'start': {
            if (room.state !== null) throw new Error('Game already started');
            const players: Player[] = Array.from(room.members.entries()).map(([id, member]) => ({
                id,
                username: member.username,
                dice: [],
                connected: true
            }));
            room.state = startGame(players, Math.random);
            notifyStart(room);
            return;
        }

        case 'bid':
            if (room.state === null) throw new Error('Game not started');
            room.state = applyBid(room.state, userId, msg.payload);
            return;
        
        case 'challenge':
            if (room.state === null) throw new Error('Game not started');
            room.state = applyChallenge(room.state, userId, Math.random);
            if (room.state.winnerId) notifyResult(room);
            return;
        
        default: {
            const unreachable: never = msg;
            throw new Error(`Unhandled message type: ${JSON.stringify(unreachable)}`);
        }
    }
}

export function handleTimeout(room: Room, userId: string): void {
    const member = room.members.get(userId);
    if (!member) return;
    member.timer = null;
    // check states 60s ago
    if (member.ws !== null 
        || !room.state 
        || room.state.status !== 'playing'
    ) return;

    try {
        room.state = removePlayer(room.state, userId, Math.random);
        broadcastToRoom(room);
        if (room.state.winnerId) notifyResult(room);
        closeRoomIfFinished(room);
    } catch (error) {
        console.error('Error handling timeout:', error);
    }
}
    